import { supabase } from "@/lib/supabase";
import { ALLOWED_IMAGE_LABEL, ALLOWED_IMAGE_TYPES } from "@/lib/pdfTemplate";
import type { PdfTemplate, PdfTemplatePage, PdfTemplateWithPages } from "@/types";

// ============================================================
// Controller Template PDF
// ============================================================
// Memakai klien browser biasa (bukan service role seperti
// lmsAdminController) karena RLS di migration_pdf_templates.sql sudah
// membatasi tulis hanya untuk admin — admin selalu dalam keadaan login
// saat memakai editor ini.

// Ambil pesan error tanpa `catch (error: any)`. Pola `any` dipakai di
// controller lama, tapi file baru tidak perlu ikut menambah utangnya.
const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

// ============================================================
// TEMPLATE
// ============================================================

export async function fetchTemplates(): Promise<PdfTemplate[]> {
  const { data, error } = await supabase
    .from("pdf_templates")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Gagal mengambil template PDF:", error.message);
    return [];
  }
  return (data || []) as PdfTemplate[];
}

// Template + seluruh halamannya, sudah urut sesuai page_order.
export async function fetchTemplateWithPages(
  id: string
): Promise<PdfTemplateWithPages | null> {
  const { data: template, error: templateError } = await supabase
    .from("pdf_templates")
    .select("*")
    .eq("id", id)
    .single();

  if (templateError || !template) {
    console.error("Gagal mengambil template PDF:", templateError?.message);
    return null;
  }

  const { data: pages, error: pagesError } = await supabase
    .from("pdf_template_pages")
    .select("*")
    .eq("template_id", id)
    .order("page_order", { ascending: true });

  if (pagesError) {
    console.error("Gagal mengambil halaman template:", pagesError.message);
    return null;
  }

  return {
    ...(template as PdfTemplate),
    // elements disimpan sebagai JSONB — pastikan selalu array walaupun
    // datanya null/rusak, supaya renderer tidak perlu defensive check.
    pages: (pages || []).map((page) => ({
      ...page,
      elements: Array.isArray(page.elements) ? page.elements : [],
    })) as PdfTemplatePage[],
  };
}

export async function createTemplate(
  name: string,
  description: string,
  productId: string | null
) {
  try {
    const { data, error } = await supabase
      .from("pdf_templates")
      .insert({
        name: name.trim(),
        description: description.trim() || null,
        product_id: productId,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);

    // Template baru selalu langsung punya satu halaman kosong — supaya
    // editor tidak pernah dibuka dalam keadaan tanpa halaman sama sekali.
    const { error: pageError } = await supabase.from("pdf_template_pages").insert({
      template_id: data.id,
      page_order: 0,
      page_type: "design",
      background_color: "#FFFFFF",
      elements: [],
    });

    if (pageError) throw new Error(pageError.message);

    return { success: true, message: "Template berhasil dibuat.", id: data.id as string };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal membuat template.") };
  }
}

export async function updateTemplate(
  id: string,
  data: {
    name?: string;
    description?: string | null;
    product_id?: string | null;
    is_active?: boolean;
  }
) {
  try {
    const { error } = await supabase
      .from("pdf_templates")
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) throw new Error(error.message);
    return { success: true, message: "Template berhasil diperbarui." };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal memperbarui template.") };
  }
}

// Halaman ikut terhapus otomatis lewat ON DELETE CASCADE.
export async function deleteTemplate(id: string) {
  try {
    const { error } = await supabase.from("pdf_templates").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return { success: true, message: "Template berhasil dihapus." };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal menghapus template.") };
  }
}

// ============================================================
// HALAMAN
// ============================================================

// Simpan seluruh halaman sekaligus (pola "replace all"): halaman yang
// dibuang di editor ikut terhapus di database. Dipanggil sekali saat
// admin menekan Simpan, bukan tiap kali elemen digeser.
//
// Halaman baru yang dibuat di editor memakai id sementara dari sisi
// klien (bukan UUID), jadi id-nya sengaja TIDAK dikirim — biarkan
// Postgres yang membuat UUID asli lewat DEFAULT gen_random_uuid().
export async function saveTemplatePages(templateId: string, pages: PdfTemplatePage[]) {
  try {
    // Hapus semua halaman lama lalu tulis ulang. Aman karena halaman
    // tidak direferensikan tabel lain — dan menghindari sinkronisasi
    // insert/update/delete satu per satu yang rawan salah.
    const { error: deleteError } = await supabase
      .from("pdf_template_pages")
      .delete()
      .eq("template_id", templateId);

    if (deleteError) throw new Error(deleteError.message);

    if (pages.length > 0) {
      const rows = pages.map((page, index) => ({
        template_id: templateId,
        page_order: index, // urutan diambil dari posisi array, bukan field lama
        page_type: page.page_type,
        background_color: page.background_color,
        elements: page.elements,
      }));

      const { error: insertError } = await supabase
        .from("pdf_template_pages")
        .insert(rows);

      if (insertError) throw new Error(insertError.message);
    }

    // Tandai kapan template terakhir diubah.
    await supabase
      .from("pdf_templates")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", templateId);

    return { success: true, message: "Template berhasil disimpan." };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal menyimpan halaman template.") };
  }
}

// ============================================================
// ASET GAMBAR
// ============================================================

const ASSET_BUCKET = "pdf-assets";
const MAX_ASSET_SIZE = 10 * 1024 * 1024; // samakan dengan file_size_limit bucket

export async function uploadPdfAsset(file: File) {
  try {
    if (file.size > MAX_ASSET_SIZE) {
      throw new Error("Ukuran gambar maksimal 10MB.");
    }
    // Dicocokkan ke allowed_mime_types bucket, bukan cuma "image/*" —
    // foto HEIC dari iPhone/Mac lolos cek "image/*" tapi ditolak
    // storage, dan sebelumnya kegagalan itu nyaris tak kelihatan di UI.
    if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
      throw new Error(
        `Format gambar tidak didukung (${file.type || "tidak dikenali"}). Pakai format ${ALLOWED_IMAGE_LABEL}.`
      );
    }

    // Nama file diacak supaya dua gambar dengan nama sama tidak saling
    // menimpa — aset dipakai banyak template dan tidak boleh tertukar.
    const fileExt = file.name.split(".").pop()?.toLowerCase() || "png";
    const filePath = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from(ASSET_BUCKET)
      .upload(filePath, file);

    if (uploadError) throw new Error(uploadError.message);

    const { data: publicUrlData } = supabase.storage
      .from(ASSET_BUCKET)
      .getPublicUrl(filePath);

    return { success: true, url: publicUrlData.publicUrl };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal mengunggah gambar.") };
  }
}

// Hapus aset berdasarkan public URL-nya (bentuk URL:
// .../storage/v1/object/public/pdf-assets/<path>).
export async function deletePdfAsset(url: string) {
  try {
    const marker = `/${ASSET_BUCKET}/`;
    const index = url.indexOf(marker);
    if (index === -1) throw new Error("URL aset tidak dikenali.");

    const filePath = url.slice(index + marker.length).split("?")[0];

    const { error } = await supabase.storage.from(ASSET_BUCKET).remove([filePath]);
    if (error) throw new Error(error.message);

    return { success: true, message: "Gambar berhasil dihapus." };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal menghapus gambar.") };
  }
}
