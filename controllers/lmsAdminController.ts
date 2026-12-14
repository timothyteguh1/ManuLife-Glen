"use server";

import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/requireAdmin";
import type { Chapter, ChapterType } from "@/types";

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

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function storagePath(url: string): string | null {
  const idx = url.indexOf(`${BUCKET_NAME}/`);
  return idx >= 0 ? url.slice(idx + BUCKET_NAME.length + 1) : null;
}

async function removeFiles(urls: string[]) {
  const paths = urls.map(storagePath).filter((p): p is string => !!p);
  if (paths.length > 0) await supabaseAdmin.storage.from(BUCKET_NAME).remove(paths);
}

async function uploadChapterFile(file: File, label: string): Promise<string> {
  const fileExt = file.name.split(".").pop();
  const filePath = `modules/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
  const { error } = await supabaseAdmin.storage.from(BUCKET_NAME).upload(filePath, file);
  if (error) throw new Error(`Gagal upload ${label}: ${error.message}`);
  return supabaseAdmin.storage.from(BUCKET_NAME).getPublicUrl(filePath).data.publicUrl;
}

// Kategori harus ada di content_categories (dijaga juga oleh FK).
async function assertCategory(category: string) {
  const { data } = await supabaseAdmin
    .from("content_categories")
    .select("key")
    .eq("key", category)
    .maybeSingle();
  if (!data) throw new Error("Kategori materi tidak dikenal.");
}

// Materi baru / materi yang pindah kategori ditaruh paling bawah.
async function nextOrderIndex(category: string) {
  const { data } = await supabaseAdmin
    .from("training_modules")
    .select("order_index")
    .eq("category", category)
    .order("order_index", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.order_index ?? 0) + 1;
}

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
  category: string,
  isPublished: boolean
) {
  const uploadedUrls: string[] = [];
  try {
    await requireAdmin();
    await assertCategory(category);
    const processedChapters: Chapter[] = [];

    for (let i = 0; i < chaptersInput.length; i++) {
      const item = chaptersInput[i];
      const url = await uploadChapterFile(item.file, `bab ${i + 1}`);
      uploadedUrls.push(url);
      processedChapters.push({
        chapter_id: i + 1,
        title: item.title,
        type: item.type,
        url,
        total_pages: null,
      });
    }

    const { error: dbError } = await supabaseAdmin.from("training_modules").insert([
      {
        title,
        module_type: moduleType,
        media_urls: processedChapters,
        order_index: await nextOrderIndex(category),
        category,
        is_published: isPublished === true,
      },
    ]);

    if (dbError) {
      throw new Error(`Gagal menyimpan ke database: ${dbError.message}`);
    }

    return {
      success: true,
      message: isPublished ? "Materi berhasil diterbitkan." : "Materi disimpan sebagai draft.",
    };
  } catch (error) {
    // Jangan tinggalkan file yatim kalau penyimpanan gagal di tengah jalan.
    await removeFiles(uploadedUrls);
    return { success: false, message: errorMessage(error, "Terjadi kesalahan saat membuat modul.") };
  }
}

// ------------------------------------------------------------
// Update modul training yang sudah ada: judul, kategori, status, dan
// daftar bab (boleh diurutkan ulang, ditambah, dihapus, diganti file).
//
// chapter_id sebuah bab TIDAK berubah walau urutannya digeser — progres
// agent tersimpan per chapter_id, jadi progresnya ikut pindah bersama
// babnya. Bab baru mendapat chapter_id baru (tidak pernah dipakai ulang).
// ------------------------------------------------------------
interface ChapterUpdateInput {
  chapter_id: number; // 0 = bab baru
  title: string;
  type: ChapterType;
  file: File | null; // null = tidak ganti file, pakai existingUrl
  existingUrl: string | null;
  existingTotalPages?: number | null;
}

export async function updateTrainingModule(
  moduleId: string,
  title: string,
  moduleType: "slide" | "video",
  chaptersInput: ChapterUpdateInput[],
  category: string,
  isPublished: boolean
) {
  const uploadedUrls: string[] = [];
  try {
    await requireAdmin();
    await assertCategory(category);

    // Data lama diambil dari database, bukan dari browser.
    const { data: current, error: currentError } = await supabaseAdmin
      .from("training_modules")
      .select("media_urls, category")
      .eq("id", moduleId)
      .single();
    if (currentError) throw new Error("Materi tidak ditemukan.");
    const previousChapters = (current.media_urls ?? []) as Chapter[];
    const previousById = new Map(previousChapters.map((c) => [c.chapter_id, c]));

    let nextId = Math.max(0, ...previousChapters.map((c) => c.chapter_id)) + 1;
    const processedChapters: Chapter[] = [];
    // Bab yang file-nya diganti -> progres agent di bab itu di-reset.
    const chapterIdsToResetProgress: number[] = [];

    for (let i = 0; i < chaptersInput.length; i++) {
      const item = chaptersInput[i];
      const previous = previousById.get(item.chapter_id);
      const chapterId = previous ? previous.chapter_id : nextId++;

      if (item.file) {
        const url = await uploadChapterFile(item.file, `bab ${i + 1}`);
        uploadedUrls.push(url);
        processedChapters.push({ chapter_id: chapterId, title: item.title, type: item.type, url, total_pages: null });
        if (previous) chapterIdsToResetProgress.push(chapterId);
      } else {
        if (!previous) throw new Error(`Bab ${i + 1} belum punya file.`);
        processedChapters.push({
          chapter_id: chapterId,
          title: item.title,
          type: item.type,
          url: previous.url,
          total_pages: previous.total_pages ?? null,
        });
      }
    }

    const update: Record<string, unknown> = {
      title,
      module_type: moduleType,
      media_urls: processedChapters,
      category,
      is_published: isPublished === true,
    };
    if (current.category !== category) update.order_index = await nextOrderIndex(category);

    const { error: dbError } = await supabaseAdmin.from("training_modules").update(update).eq("id", moduleId);
    if (dbError) {
      throw new Error(`Gagal memperbarui modul: ${dbError.message}`);
    }

    // File lama baru dihapus SETELAH database tersimpan.
    const newUrls = new Set(processedChapters.map((c) => c.url));
    await removeFiles(previousChapters.filter((c) => !newUrls.has(c.url)).map((c) => c.url));

    // Progres bab yang dihapus dari materi.
    const validChapterIds = processedChapters.map((c) => c.chapter_id);
    const { error: orphanError } = await supabaseAdmin
      .from("agent_progress")
      .delete()
      .eq("module_id", moduleId)
      .not("chapter_id", "in", `(${validChapterIds.join(",") || "0"})`);
    if (orphanError) console.error("Gagal membersihkan progress chapter lama:", orphanError.message);

    // Progres bab yang materinya diganti — agent membaca ulang.
    if (chapterIdsToResetProgress.length > 0) {
      const { error: resetError } = await supabaseAdmin
        .from("agent_progress")
        .delete()
        .eq("module_id", moduleId)
        .in("chapter_id", chapterIdsToResetProgress);
      if (resetError) console.error("Gagal mereset progress chapter:", resetError.message);
    }

    return { success: true, message: "Materi berhasil diperbarui." };
  } catch (error) {
    await removeFiles(uploadedUrls);
    return { success: false, message: errorMessage(error, "Terjadi kesalahan saat memperbarui modul.") };
  }
}

// ------------------------------------------------------------
// Draft <-> Terbit tanpa membuka form
// ------------------------------------------------------------
export async function setTrainingModulePublished(moduleId: string, isPublished: boolean) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from("training_modules")
      .update({ is_published: isPublished === true })
      .eq("id", moduleId);
    if (error) throw error;
    return { success: true };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal mengubah status materi.") };
  }
}

// ------------------------------------------------------------
// Geser urutan materi di dalam sub-bagiannya
// ------------------------------------------------------------
export async function moveTrainingModule(moduleId: string, direction: "up" | "down") {
  try {
    await requireAdmin();
    const { data: current, error: currentError } = await supabaseAdmin
      .from("training_modules")
      .select("category")
      .eq("id", moduleId)
      .single();
    if (currentError) throw currentError;

    const { data: siblings, error } = await supabaseAdmin
      .from("training_modules")
      .select("id")
      .eq("category", current.category)
      .order("order_index")
      .order("created_at");
    if (error) throw error;

    const ids = siblings.map((s) => s.id);
    const from = ids.indexOf(moduleId);
    const to = direction === "up" ? from - 1 : from + 1;
    if (from < 0 || to < 0 || to >= ids.length) return { success: true };
    [ids[from], ids[to]] = [ids[to], ids[from]];

    for (let i = 0; i < ids.length; i++) {
      const { error: updateError } = await supabaseAdmin
        .from("training_modules")
        .update({ order_index: i + 1 })
        .eq("id", ids[i]);
      if (updateError) throw updateError;
    }
    return { success: true };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal mengubah urutan.") };
  }
}

// ------------------------------------------------------------
// Hapus modul beserta file-nya
// ------------------------------------------------------------
export async function deleteTrainingModule(moduleId: string) {
  try {
    await requireAdmin();
    const { data: current, error: currentError } = await supabaseAdmin
      .from("training_modules")
      .select("media_urls")
      .eq("id", moduleId)
      .single();
    if (currentError) throw new Error("Materi tidak ditemukan.");

    const { error } = await supabaseAdmin.from("training_modules").delete().eq("id", moduleId);
    if (error) throw error;

    await removeFiles(((current.media_urls ?? []) as Chapter[]).map((c) => c.url));
    return { success: true };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal menghapus modul.") };
  }
}
