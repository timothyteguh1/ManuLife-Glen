"use server";

import { createClient } from "@supabase/supabase-js";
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
  orderIndex: number = 0
) {
  try {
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
// Hapus modul (dan opsional file-nya di storage)
// ------------------------------------------------------------
export async function deleteTrainingModule(moduleId: string, chapters: Chapter[]) {
  try {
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