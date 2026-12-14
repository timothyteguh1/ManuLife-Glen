"use server";

import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/requireAdmin";
import { SECTION_KEYS, type SectionKey } from "@/lib/contentStructure";

// ============================================================
// Kelola menu & sub-bagian materi (tab admin "Kategori Materi")
// ============================================================
// Tabel content_sections / content_categories tidak punya policy tulis
// untuk user — semua perubahan lewat sini (service role) dan setiap
// action memeriksa admin di dalamnya.

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

type Result = { success: true } | { success: false; message: string };

const fail = (error: unknown, fallback: string): Result => ({
  success: false,
  message: error instanceof Error ? error.message : fallback,
});

function isSectionKey(value: unknown): value is SectionKey {
  return typeof value === "string" && (SECTION_KEYS as string[]).includes(value);
}

function cleanText(value: unknown, field: string, max: number, required: boolean) {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (required && !text) throw new Error(`${field} wajib diisi.`);
  if (text.length > max) throw new Error(`${field} maksimal ${max} karakter.`);
  return text;
}

// ------------------------------------------------------------
// Menu utama: ganti judul & penjelasan
// ------------------------------------------------------------
export async function updateContentSection(key: string, label: string, description: string): Promise<Result> {
  try {
    await requireAdmin();
    if (!isSectionKey(key)) throw new Error("Menu tidak dikenal.");
    const { error } = await supabaseAdmin
      .from("content_sections")
      .update({
        label: cleanText(label, "Judul menu", 40, true),
        description: cleanText(description, "Penjelasan", 200, false),
        updated_at: new Date().toISOString(),
      })
      .eq("key", key);
    if (error) throw error;
    return { success: true };
  } catch (error) {
    return fail(error, "Gagal menyimpan menu.");
  }
}

// ------------------------------------------------------------
// Sub-bagian
// ------------------------------------------------------------

// Key permanen dibuat dari nama awal + akhiran acak, supaya mengganti nama
// nanti tidak pernah memutus hubungan dengan materi.
function makeCategoryKey(label: string) {
  const base = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "kategori";
  return `${base}_${Math.random().toString(36).slice(2, 7)}`;
}

export async function createContentCategory(section: string, label: string, description: string): Promise<Result> {
  try {
    await requireAdmin();
    if (!isSectionKey(section)) throw new Error("Menu tidak dikenal.");
    const cleanLabel = cleanText(label, "Nama sub-bagian", 60, true);

    const { data: last } = await supabaseAdmin
      .from("content_categories")
      .select("order_index")
      .eq("section", section)
      .order("order_index", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { error } = await supabaseAdmin.from("content_categories").insert({
      key: makeCategoryKey(cleanLabel),
      section,
      label: cleanLabel,
      description: cleanText(description, "Penjelasan", 200, false),
      order_index: (last?.order_index ?? 0) + 1,
    });
    if (error) throw error;
    return { success: true };
  } catch (error) {
    return fail(error, "Gagal menambah sub-bagian.");
  }
}

export async function updateContentCategory(
  key: string,
  patch: { label?: string; description?: string; is_hidden?: boolean }
): Promise<Result> {
  try {
    await requireAdmin();
    const update: Record<string, unknown> = {};
    if (patch.label !== undefined) update.label = cleanText(patch.label, "Nama sub-bagian", 60, true);
    if (patch.description !== undefined)
      update.description = cleanText(patch.description, "Penjelasan", 200, false);
    if (patch.is_hidden !== undefined) update.is_hidden = patch.is_hidden === true;
    if (Object.keys(update).length === 0) return { success: true };

    const { error } = await supabaseAdmin.from("content_categories").update(update).eq("key", key);
    if (error) throw error;
    return { success: true };
  } catch (error) {
    return fail(error, "Gagal menyimpan sub-bagian.");
  }
}

// Tukar posisi dengan tetangga di menu yang sama. Urutan dinormalkan dulu
// (1, 2, 3, ...) supaya data lama dengan angka kembar tetap bisa digeser.
export async function moveContentCategory(key: string, direction: "up" | "down"): Promise<Result> {
  try {
    await requireAdmin();
    const { data: current, error: currentError } = await supabaseAdmin
      .from("content_categories")
      .select("section")
      .eq("key", key)
      .single();
    if (currentError) throw currentError;

    const { data: siblings, error } = await supabaseAdmin
      .from("content_categories")
      .select("key")
      .eq("section", current.section)
      .order("order_index")
      .order("label");
    if (error) throw error;

    const keys = siblings.map((s) => s.key);
    const from = keys.indexOf(key);
    const to = direction === "up" ? from - 1 : from + 1;
    if (from < 0 || to < 0 || to >= keys.length) return { success: true };
    [keys[from], keys[to]] = [keys[to], keys[from]];

    for (let i = 0; i < keys.length; i++) {
      const { error: updateError } = await supabaseAdmin
        .from("content_categories")
        .update({ order_index: i + 1 })
        .eq("key", keys[i]);
      if (updateError) throw updateError;
    }
    return { success: true };
  } catch (error) {
    return fail(error, "Gagal mengubah urutan.");
  }
}

// Hanya sub-bagian kosong yang bisa dihapus (dijaga juga oleh FK
// ON DELETE RESTRICT di database).
export async function deleteContentCategory(key: string): Promise<Result> {
  try {
    await requireAdmin();
    const { count, error: countError } = await supabaseAdmin
      .from("training_modules")
      .select("id", { count: "exact", head: true })
      .eq("category", key);
    if (countError) throw countError;
    if ((count ?? 0) > 0) {
      throw new Error(
        `Sub-bagian ini masih berisi ${count} materi. Pindahkan atau hapus materinya dulu di Materi Pelatihan.`
      );
    }

    const { error } = await supabaseAdmin.from("content_categories").delete().eq("key", key);
    if (error) throw error;
    return { success: true };
  } catch (error) {
    return fail(error, "Gagal menghapus sub-bagian.");
  }
}
