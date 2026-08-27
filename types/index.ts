// ============================================================
// Tipe untuk fitur LMS (Learning Management System) Agent
// ============================================================

export type ChapterType = "pdf" | "video";

export interface Chapter {
  chapter_id: number;
  title: string;
  type: ChapterType;
  url: string;
  // Untuk chapter tipe 'pdf', diisi otomatis saat dokumen pertama kali dibuka.
  total_pages?: number | null;
}

export interface TrainingModule {
  id: string;
  title: string;
  module_type: "slide" | "video";
  media_urls: Chapter[]; // JSONB di Supabase, tapi selalu berbentuk array Chapter[]
  order_index: number;
  created_at: string;
}

export interface AgentProgress {
  agent_id: string;
  module_id: string;
  chapter_id: number;
  last_page_read: number;
  total_pages: number | null;
  watch_percentage: number;
  is_completed: boolean;
  completed_at: string | null;
  updated_at: string;
}

// Gabungan modul + progress agent yang sedang login, dipakai di UI reader
export interface ModuleWithProgress extends TrainingModule {
  chapterProgress: Record<number, AgentProgress | undefined>; // key: chapter_id
}