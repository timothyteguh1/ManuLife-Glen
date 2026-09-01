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

// ============================================================
// Tipe untuk fitur Kalkulator Premi
// ============================================================

export type Plan = "A" | "B" | "C";
export type Gender = "P" | "W";
export type MasaSetor = "5" | "10" | "15" | "20" | "RP";

export interface PremiCalculatorInput {
  clientName: string;
  clientAge: number; // 1-70
  clientGender: Gender;
  uangPertanggungan: number; // minimal 100.000.000
  masaSetor: MasaSetor;
}

// Satu baris hasil: satu kombinasi plan + masa pertanggungan
export interface PremiResultRow {
  plan: Plan;
  masaPertanggungan: number;
  coiValue: number | null; // null kalau rate tidak ditemukan di tabel
  premiBruto: number | null;
  premiNetto: number | null | "N/A"; // "N/A" kalau premiBruto < 5 juta
}

export interface PremiCalculatorResult {
  input: DynamicFormValues; // nilai form generik, field-nya tergantung produk
  plans: {
    plan: Plan;
    rows: PremiResultRow[];
  }[];
}

// ============================================================
// Tipe untuk multi-produk kalkulator
// ============================================================

export type FormulaType = "coi_up_ratio";

// ============================================================
// Skema input dinamis: tiap produk mendefinisikan field input
// yang dibutuhkan formula-nya sendiri. Form agent dirender otomatis
// dari daftar ini, bukan hardcode per produk.
// ============================================================

export type InputFieldType = "text" | "number" | "select";

export interface InputFieldOption {
  value: string;
  label: string;
}

export interface InputFieldSchema {
  key: string; // harus cocok dengan key yang dibaca fungsi formula terkait
  label: string;
  type: InputFieldType;
  required: boolean;
  placeholder?: string;
  min?: number;
  max?: number;
  options?: InputFieldOption[]; // wajib diisi kalau type === "select"
}

// Nilai form yang sudah diisi agent — generik, key sesuai InputFieldSchema.key
export type DynamicFormValues = Record<string, string | number>;

export interface InsuranceProduct {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  formula_type: FormulaType;
  input_schema: InputFieldSchema[];
  created_at: string;
}

export interface CoiRateRow {
  id: number;
  product_id: string;
  plan: string;
  gender: string;
  usia: number;
  masa_setor: string;
  masa_pertanggungan: number;
  coi_value: number;
}

export interface DiscountBandRow {
  id: number;
  product_id: string;
  plan: string;
  discount_percentage: number | null;
  min_premi_bruto: number;
  max_premi_bruto: number | null;
  fixed_netto: number | null;
}