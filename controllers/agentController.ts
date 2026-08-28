import { supabase } from "@/lib/supabase";
import type { TrainingModule, AgentProgress, ModuleWithProgress } from "@/types";

const VIDEO_COMPLETE_THRESHOLD = 90; // persen minimal tonton video dianggap selesai

// ------------------------------------------------------------
// 1. Ambil semua modul pelatihan (untuk dashboard agent)
// ------------------------------------------------------------
export async function fetchModules(): Promise<TrainingModule[]> {
  const { data, error } = await supabase
    .from("training_modules")
    .select("*")
    .order("order_index", { ascending: true });

  if (error) {
    console.error("Gagal mengambil modul:", error.message);
    return [];
  }
  return (data || []) as TrainingModule[];
}

// ------------------------------------------------------------
// 2. Ambil satu modul spesifik by id
// ------------------------------------------------------------
export async function fetchModuleById(moduleId: string): Promise<TrainingModule | null> {
  const { data, error } = await supabase
    .from("training_modules")
    .select("*")
    .eq("id", moduleId)
    .single();

  if (error) {
    console.error("Gagal mengambil modul:", error.message);
    return null;
  }
  return data as TrainingModule;
}

// ------------------------------------------------------------
// 3. Ambil progress milik agent yang sedang login untuk satu modul
// ------------------------------------------------------------
export async function fetchProgressForModule(
  moduleId: string
): Promise<Record<number, AgentProgress>> {
  const { data: userData } = await supabase.auth.getUser();
  const agentId = userData.user?.id;
  if (!agentId) return {};

  const { data, error } = await supabase
    .from("agent_progress")
    .select("*")
    .eq("agent_id", agentId)
    .eq("module_id", moduleId);

  if (error) {
    console.error("Gagal mengambil progress:", error.message);
    return {};
  }

  const map: Record<number, AgentProgress> = {};
  (data || []).forEach((row: AgentProgress) => {
    map[row.chapter_id] = row;
  });
  return map;
}

// ------------------------------------------------------------
// 4. Gabungkan modul + progress sekaligus, dipakai di halaman reader
// ------------------------------------------------------------
export async function fetchModuleWithProgress(
  moduleId: string
): Promise<ModuleWithProgress | null> {
  const [moduleData, progressMap] = await Promise.all([
    fetchModuleById(moduleId),
    fetchProgressForModule(moduleId),
  ]);

  if (!moduleData) return null;

  return {
    ...moduleData,
    chapterProgress: progressMap,
  };
}

// ------------------------------------------------------------
// 5. Update progress baca PDF (dipanggil tiap kali agent pindah/scroll halaman)
// ------------------------------------------------------------
export async function updatePdfProgress(
  moduleId: string,
  chapterId: number,
  currentPage: number,
  totalPages: number
): Promise<{ success: boolean; isCompleted: boolean }> {
  const { data: userData } = await supabase.auth.getUser();
  const agentId = userData.user?.id;
  if (!agentId) return { success: false, isCompleted: false };

  // Ambil progress lama supaya last_page_read tidak pernah mundur
  // (misal agent scroll balik ke halaman awal untuk review)
  const { data: existing } = await supabase
    .from("agent_progress")
    .select("last_page_read, total_pages")
    .eq("agent_id", agentId)
    .eq("module_id", moduleId)
    .eq("chapter_id", chapterId)
    .maybeSingle();

  // Kalau jumlah halaman dokumen berubah (admin mengganti file chapter dengan
  // PDF yang lebih pendek), progress lama bisa melebihi dokumen baru.
  // Reset ke halaman saat ini supaya data tidak menyimpan halaman yang tidak ada.
  const documentChanged =
    existing?.total_pages != null && existing.total_pages !== totalPages;

  const previousPage = documentChanged ? 0 : existing?.last_page_read || 0;

  // Clamp ke jumlah halaman dokumen yang berlaku sekarang
  const highestPageReached = Math.min(
    Math.max(previousPage, currentPage),
    totalPages
  );
  const isCompleted = highestPageReached >= totalPages;

  const { error } = await supabase.from("agent_progress").upsert(
    {
      agent_id: agentId,
      module_id: moduleId,
      chapter_id: chapterId,
      last_page_read: highestPageReached,
      total_pages: totalPages,
      // Bersihkan field khusus video (kasus chapter video diganti jadi PDF)
      watch_percentage: 0,
      is_completed: isCompleted,
      completed_at: isCompleted ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "agent_id,module_id,chapter_id" }
  );

  if (error) {
    console.error("Gagal menyimpan progress PDF:", error.message);
    return { success: false, isCompleted: false };
  }

  return { success: true, isCompleted };
}

// ------------------------------------------------------------
// 6. Update progress tonton video (dipanggil berkala saat video diputar)
// ------------------------------------------------------------
export async function updateVideoProgress(
  moduleId: string,
  chapterId: number,
  currentWatchPercentage: number
): Promise<{ success: boolean; isCompleted: boolean }> {
  const { data: userData } = await supabase.auth.getUser();
  const agentId = userData.user?.id;
  if (!agentId) return { success: false, isCompleted: false };

  const { data: existing } = await supabase
    .from("agent_progress")
    .select("watch_percentage, total_pages, last_page_read")
    .eq("agent_id", agentId)
    .eq("module_id", moduleId)
    .eq("chapter_id", chapterId)
    .maybeSingle();

  // Kalau chapter ini sebelumnya berupa PDF (punya data halaman) lalu diganti
  // menjadi video, progress lama tidak relevan — mulai dari nol.
  const wasPdfChapter = (existing?.total_pages ?? 0) > 0 || (existing?.last_page_read ?? 0) > 0;
  const previousWatched = wasPdfChapter ? 0 : existing?.watch_percentage || 0;

  const highestWatched = Math.min(Math.max(previousWatched, currentWatchPercentage), 100);
  const isCompleted = highestWatched >= VIDEO_COMPLETE_THRESHOLD;

  const { error } = await supabase.from("agent_progress").upsert(
    {
      agent_id: agentId,
      module_id: moduleId,
      chapter_id: chapterId,
      watch_percentage: highestWatched,
      // Bersihkan field khusus PDF supaya baris ini tidak menyimpan data campuran
      // kalau chapter sebelumnya bertipe PDF lalu diganti menjadi video.
      last_page_read: 0,
      total_pages: null,
      is_completed: isCompleted,
      completed_at: isCompleted ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "agent_id,module_id,chapter_id" }
  );

  if (error) {
    console.error("Gagal menyimpan progress video:", error.message);
    return { success: false, isCompleted: false };
  }

  return { success: true, isCompleted };
}