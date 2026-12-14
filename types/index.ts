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
  // Sub-bagian tempat materi muncul (content_categories.key).
  category: string;
  // false = Draft: hanya terlihat admin (dijaga RLS).
  is_published: boolean;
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
  premiNetto: number | null | "N/A"; // "N/A": premiBruto < 5 juta, atau tarif untuk masa setor ini tidak tersedia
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

// ============================================================
// Tipe untuk fitur Template PDF (editor ala Canva oleh admin)
// ============================================================
// Admin menyusun template sekali, semua agent memakainya. Koordinat
// & ukuran elemen memakai satuan piksel CSS pada ruang A4 @96dpi
// (794 x 1123 px — lihat PAGE_WIDTH/PAGE_HEIGHT di lib/pdfTemplate.ts).
// Dipilih supaya @page { size: A4; margin: 0 } mencetak 1:1 tanpa
// konversi satuan sama sekali.

export type PdfElementType = "text" | "image" | "shape" | "table";

// Properti yang dimiliki SEMUA jenis elemen.
interface PdfElementBase {
  id: string;
  x: number; // jarak dari kiri halaman (px)
  y: number; // jarak dari atas halaman (px)
  width: number;
  height: number;
  // Opsional supaya template lama (sebelum fitur ini) tetap valid tanpa
  // migrasi: tidak ada = 1 (tidak transparan).
  opacity?: number;
}

// Kunci font, bukan nama CSS — dipetakan ke font yang dimuat aplikasi di
// lib/pdfTemplate.ts (PDF_FONTS). Tidak ada = Plus Jakarta Sans.
export type PdfFontFamily = "jakarta" | "montserrat" | "playfair" | "lora";

export type PdfTextAlign = "left" | "center" | "right";

export interface PdfTextElement extends PdfElementBase {
  type: "text";
  // Boleh mengandung placeholder seperti {{clientName}} — diganti nilai
  // asli saat agent export. Lihat resolvePlaceholders() di lib/pdfTemplate.ts.
  content: string;
  fontFamily?: PdfFontFamily;
  fontSize: number;
  fontWeight: "normal" | "bold";
  fontStyle: "normal" | "italic";
  color: string; // hex, mis. "#0F172A" — sengaja BUKAN token oklch
  align: PdfTextAlign;
  lineHeight: number; // pengali, mis. 1.4
}

export interface PdfImageElement extends PdfElementBase {
  type: "image";
  url: string; // public URL dari bucket 'pdf-assets'
  objectFit: "cover" | "contain";
  radius: number;
}

export type PdfShapeKind = "rect" | "circle" | "line";

export interface PdfShapeElement extends PdfElementBase {
  type: "shape";
  shape: PdfShapeKind;
  fill: string;
  radius: number; // hanya dipakai shape 'rect'
  borderColor: string;
  borderWidth: number;
}

// "manual"      = isi tabel diketik admin, tampil apa adanya.
// "calculation" = isi tabel DIGANTI hasil kalkulasi agent saat export.
//                 Di editor tetap menampilkan `rows` sebagai contoh.
export type PdfTableDataSource = "manual" | "calculation";

export interface PdfTableElement extends PdfElementBase {
  type: "table";
  dataSource: PdfTableDataSource;
  rows: string[][];
  headerRow: boolean;
  fontSize: number;
  color: string;
  headerFill: string;
  headerColor: string;
  borderColor: string;
}

export type PdfElement =
  | PdfTextElement
  | PdfImageElement
  | PdfShapeElement
  | PdfTableElement;

// 'calculation_result' hanya penanda/badge halaman. Yang benar-benar
// mengikat data hasil kalkulasi adalah elemen tabel dengan
// dataSource: "calculation", supaya admin bebas menaruh & mengatur
// ukurannya — bukan slot tetap.
export type PdfPageType = "design" | "calculation_result";

export interface PdfTemplatePage {
  id: string;
  template_id: string;
  page_order: number;
  page_type: PdfPageType;
  background_color: string;
  elements: PdfElement[]; // JSONB di Supabase
  created_at: string;
}

export interface PdfTemplate {
  id: string;
  name: string;
  description: string | null;
  product_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PdfTemplateWithPages extends PdfTemplate {
  pages: PdfTemplatePage[];
}

// Data milik agent yang dipakai mengisi placeholder & tabel kalkulasi
// saat export. Dibentuk di sisi agent, bukan disimpan di database.
export interface PdfExportContext {
  values: DynamicFormValues; // input form agent (clientName, clientAge, dst)
  result: PremiCalculatorResult | null;
  agentName: string;
  // Template yang dituju saat export. Dicocokkan di halaman cetak supaya
  // data kalkulasi tidak tertempel ke template lain (mis. URL cetak lama
  // dari history dibuka setelah agent menghitung untuk nasabah berbeda).
  templateId?: string;
}

// ============================================================
// Tipe untuk fitur Plan / Aktivitas (pipeline prospek per agent)
// ============================================================

export type ProspectStatus =
  | "buat_janji_temu"
  | "reschedule_janji_temu"
  | "berhasil_presentasi"
  | "perlu_follow_up"
  | "berhasil_closing"
  | "batal";

export const PROSPECT_STATUS_LABELS: Record<ProspectStatus, string> = {
  buat_janji_temu: "Buat Janji Temu",
  reschedule_janji_temu: "Reschedule Janji Temu",
  berhasil_presentasi: "Berhasil Presentasi",
  perlu_follow_up: "Perlu Follow Up",
  berhasil_closing: "Berhasil Closing",
  batal: "Batal",
};

export const PROSPECT_STATUS_ORDER: ProspectStatus[] = [
  "buat_janji_temu",
  "reschedule_janji_temu",
  "berhasil_presentasi",
  "perlu_follow_up",
  "berhasil_closing",
  "batal",
];

export interface Prospect {
  id: string;
  agent_id: string;
  client_name: string;
  client_contact: string | null;
  product_id: string | null;
  status: ProspectStatus;
  appointment_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProspectStatusHistoryRow {
  id: string;
  prospect_id: string;
  status: ProspectStatus;
  appointment_date: string | null;
  note: string | null;
  created_at: string;
}

// Dipakai halaman Plan agent: prospek + nama produk yang diminati (join)
export interface ProspectWithProduct extends Prospect {
  productName: string | null;
}

// Dipakai Tab Plan admin: gabungan prospek + nama agent pemiliknya + produk
export interface ProspectWithAgent extends Prospect {
  agentName: string;
  productName: string | null;
}