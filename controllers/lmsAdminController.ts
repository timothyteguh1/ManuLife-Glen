"use server";

import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/requireAdmin";
import type { Chapter, ChapterType } from "@/types";
import { isTrainingCategory } from "@/lib/trainingCategories";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

const BUCKET_NAME = "lms-materials";

interface ChapterInput {
  title: string;
  type: ChapterType;
  file: File;
}

// ------------------------------------------------------------
// Buat modul training baru dengan multi-chapter (pdf/video campur)
// ------------------------------------------------------------
export async function createTrainingModule(
  title: string,
  moduleType: "slide" | "video",
  chaptersInput: ChapterInput[],
  orderIndex: number = 0,
  category: string = "produk"
) {
  try {
    await requireAdmin();
    if (!isTrainingCategory(category)) throw new Error("Kategori materi tidak dikenal.");
    const processedChapters: Chapter[] = [];

    for (let i = 0; i < chaptersInput.length; i++) {
      const item = chaptersInput[i];
      const fileExt = item.file.name.split(".").pop();
      const fileName = `${Date.now()}-chap-${i + 1}.${fileExt}`;
      const filePath = `modules/${fileName}`;

      const { error: uploadError } = await supabaseAdmin.storage
        .from(BUCKET_NAME)
        .upload(filePath, item.file);

      if (uploadError) {
        throw new Error(`Gagal upload chapter ${i + 1}: ${uploadError.message}`);
      }

      const { data: publicUrlData } = supabaseAdmin.storage
        .from(BUCKET_NAME)
        .getPublicUrl(filePath);

      processedChapters.push({
        chapter_id: i + 1,
        title: item.title,
        type: item.type,
        url: publicUrlData.publicUrl,
        total_pages: null,
      });
    }

    const { error: dbError } = await supabaseAdmin.from("training_modules").insert([
      {
        title,
        module_type: moduleType,
        media_urls: processedChapters,
        order_index: orderIndex,
        category,
      },
    ]);

    if (dbError) {
      throw new Error(`Gagal menyimpan ke database: ${dbError.message}`);
    }

    return { success: true, message: "Modul pelatihan berhasil diunggah." };
  } catch (error: any) {
    return { success: false, message: error.message || "Terjadi kesalahan saat membuat modul." };
  }
}

// ------------------------------------------------------------
// Update modul training yang sudah ada: judul + daftar chapter.
// Setiap chapter dikirim dengan file baru (opsional) — kalau file
// tidak diisi, chapter memakai URL yang sudah ada (existingUrl).
// Chapter lama yang sudah tidak ada di chaptersInput akan dihapus
// filenya dari storage.
// ------------------------------------------------------------
interface ChapterUpdateInput {
  chapter_id: number;
  title: string;
  type: ChapterType;
  file: File | null; // null = tidak ganti file, pakai existingUrl
  existingUrl: string | null; // URL lama, dipakai kalau file null
  existingTotalPages?: number | null;
}

export async function updateTrainingModule(
  moduleId: string,
  title: string,
  moduleType: "slide" | "video",
  chaptersInput: ChapterUpdateInput[],
  previousChapters: Chapter[],
  category: string = "produk"
) {
  try {
    await requireAdmin();
    if (!isTrainingCategory(category)) throw new Error("Kategori materi tidak dikenal.");
    const processedChapters: Chapter[] = [];
    // chapter_id yang materinya berubah (file diganti) -> progress agent
    // untuk chapter tsb harus di-reset karena materinya sudah tidak sama.
    const chapterIdsToResetProgress: number[] = [];

    for (let i = 0; i < chaptersInput.length; i++) {
      const item = chaptersInput[i];

      if (item.file) {
        // Ganti file: upload baru
        const fileExt = item.file.name.split(".").pop();
        const fileName = `${Date.now()}-chap-${i + 1}.${fileExt}`;
        const filePath = `modules/${fileName}`;

        const { error: uploadError } = await supabaseAdmin.storage
          .from(BUCKET_NAME)
          .upload(filePath, item.file);

        if (uploadError) {
          throw new Error(`Gagal upload chapter ${i + 1}: ${uploadError.message}`);
        }

        const { data: publicUrlData } = supabaseAdmin.storage
          .from(BUCKET_NAME)
          .getPublicUrl(filePath);

        processedChapters.push({
          chapter_id: i + 1,
          title: item.title,
          type: item.type,
          url: publicUrlData.publicUrl,
          total_pages: null, // file baru, total_pages dihitung ulang saat dibuka
        });

        chapterIdsToResetProgress.push(i + 1);
      } else {
        // Tidak ganti file: pertahankan URL & total_pages lama
        processedChapters.push({
          chapter_id: i + 1,
          title: item.title,
          type: item.type,
          url: item.existingUrl || "",
          total_pages: item.existingTotalPages ?? null,
        });
      }
    }

    // Hapus file lama yang sudah tidak dipakai lagi (chapter dihapus dari form,
    // atau file-nya diganti dengan yang baru)
    const newUrls = new Set(processedChapters.map((c) => c.url));
    const urlsToDelete = previousChapters
      .filter((c) => !newUrls.has(c.url))
      .map((c) => {
        const idx = c.url.indexOf(`${BUCKET_NAME}/`);
        return idx >= 0 ? c.url.slice(idx + BUCKET_NAME.length + 1) : null;
      })
      .filter((p): p is string => !!p);

    if (urlsToDelete.length > 0) {
      await supabaseAdmin.storage.from(BUCKET_NAME).remove(urlsToDelete);
    }

    const { error: dbError } = await supabaseAdmin
      .from("training_modules")
      .update({
        title,
        module_type: moduleType,
        media_urls: processedChapters,
        category,
      })
      .eq("id", moduleId);

    if (dbError) {
      throw new Error(`Gagal memperbarui modul: ${dbError.message}`);
    }

    // --- Sinkronkan progress agent dengan struktur modul yang baru ---

    // 1. Hapus progress untuk chapter yang sudah tidak ada lagi
    //    (mis. modul dulu 5 chapter, sekarang tinggal 3).
    //    Kalau dibiarkan, baris yatim ini membuat hitungan progress salah.
    const validChapterIds = processedChapters.map((c) => c.chapter_id);
    const { error: orphanError } = await supabaseAdmin
      .from("agent_progress")
      .delete()
      .eq("module_id", moduleId)
      .not("chapter_id", "in", `(${validChapterIds.join(",")})`);

    if (orphanError) {
      console.error("Gagal membersihkan progress chapter lama:", orphanError.message);
    }

    // 2. Reset progress chapter yang file materinya diganti — agent harus
    //    membaca ulang materi baru, dan data halaman lama (mis. hal. 7 pada
    //    dokumen yang kini hanya 6 halaman) tidak boleh ikut terbawa.
    if (chapterIdsToResetProgress.length > 0) {
      const { error: resetError } = await supabaseAdmin
        .from("agent_progress")
        .delete()
        .eq("module_id", moduleId)
        .in("chapter_id", chapterIdsToResetProgress);

      if (resetError) {
        console.error("Gagal mereset progress chapter:", resetError.message);
      }
    }

    return { success: true, message: "Modul pelatihan berhasil diperbarui." };
  } catch (error: any) {
    return { success: false, message: error.message || "Terjadi kesalahan saat memperbarui modul." };
  }
}

// ------------------------------------------------------------
// Hapus modul (dan opsional file-nya di storage)
// ------------------------------------------------------------
export async function deleteTrainingModule(moduleId: string, chapters: Chapter[]) {
  try {
    await requireAdmin();
    // Hapus file di storage dulu
    const paths = chapters
      .map((c) => {
        const idx = c.url.indexOf(`${BUCKET_NAME}/`);
        return idx >= 0 ? c.url.slice(idx + BUCKET_NAME.length + 1) : null;
      })
      .filter((p): p is string => !!p);

    if (paths.length > 0) {
      await supabaseAdmin.storage.from(BUCKET_NAME).remove(paths);
    }

    const { error } = await supabaseAdmin.from("training_modules").delete().eq("id", moduleId);
    if (error) throw error;

    return { success: true };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menghapus modul." };
  }
}