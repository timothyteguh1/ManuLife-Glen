import type {
  PdfElement,
  PdfElementType,
  PdfExportContext,
  PdfFontFamily,
  PdfTemplate,
  PdfTemplatePage,
  Plan,
  PremiCalculatorResult,
  PremiResultRow,
} from "@/types";

// ============================================================
// Konstanta ukuran halaman
// ============================================================
// A4 = 210 x 297 mm. Pada 96 dpi (1px CSS = 1/96 inci) itu setara
// 794 x 1123 px. Seluruh koordinat elemen disimpan dalam satuan ini
// supaya @page { size: A4; margin: 0 } mencetak persis 1:1 — tidak
// ada konversi pt/mm yang bisa menggeser layout saat print.
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;

// Kelipatan snap saat menggeser/mengubah ukuran elemen di editor.
export const GRID_SIZE = 8;

// ============================================================
// Aset gambar
// ============================================================
// Harus sinkron dengan allowed_mime_types bucket 'pdf-assets' di
// sql/migration_pdf_templates.sql. Divalidasi di sisi klien SEBELUM
// upload supaya agent/admin langsung dapat pesan jelas — file HEIC dari
// iPhone/Mac (format foto default sejak iOS 11) lolos pengecekan
// "file harus gambar" tapi DITOLAK bucket karena bukan tipe yang
// diizinkan, dan sebelumnya gagalnya nyaris tak terlihat di UI.
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/svg+xml",
] as const;

export const ALLOWED_IMAGE_LABEL = "JPG, PNG, WEBP, atau SVG";

// ============================================================
// Format angka
// ============================================================
// Disamakan persis dengan formatRupiah() di halaman kalkulator agent
// supaya angka di PDF identik dengan yang dilihat agent di layar.
export const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const formatTanggal = (date: Date) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);

// ============================================================
// Pembuatan elemen baru
// ============================================================

// ID acak sederhana untuk elemen di dalam JSONB. Tidak memakai
// crypto.randomUUID() karena itu hanya tersedia di secure context
// (HTTPS/localhost) — portal ini juga diakses lewat IP LAN biasa.
// Pola yang sama dipakai di controllers/calculatorController.ts.
export function generateElementId(): string {
  return `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// Elemen baru selalu muncul di posisi yang terlihat (bukan 0,0 yang
// mudah ketutup elemen lain) dengan ukuran default yang masuk akal.
const DEFAULT_X = 80;
const DEFAULT_Y = 80;

export function createElement(type: PdfElementType): PdfElement {
  const id = generateElementId();

  switch (type) {
    case "text":
      return {
        id,
        type: "text",
        x: DEFAULT_X,
        y: DEFAULT_Y,
        width: 400,
        height: 56,
        content: "Teks baru",
        fontSize: 20,
        fontWeight: "normal",
        fontStyle: "normal",
        color: "#0F172A",
        align: "left",
        lineHeight: 1.4,
      };

    case "image":
      return {
        id,
        type: "image",
        x: DEFAULT_X,
        y: DEFAULT_Y,
        width: 320,
        height: 220,
        url: "",
        objectFit: "cover",
        radius: 8,
      };

    case "shape":
      return {
        id,
        type: "shape",
        x: DEFAULT_X,
        y: DEFAULT_Y,
        width: 240,
        height: 160,
        shape: "rect",
        fill: "#4F46E5",
        radius: 8,
        borderColor: "#4F46E5",
        borderWidth: 0,
      };

    case "table":
      return {
        id,
        type: "table",
        x: DEFAULT_X,
        y: DEFAULT_Y,
        width: 480,
        height: 160,
        dataSource: "manual",
        rows: [
          ["Kolom A", "Kolom B"],
          ["Data 1", "Data 2"],
          ["Data 3", "Data 4"],
        ],
        headerRow: true,
        fontSize: 12,
        color: "#0F172A",
        headerFill: "#4F46E5",
        headerColor: "#FFFFFF",
        borderColor: "#E2E8F0",
      };
  }
}

// Halaman baru (belum tersimpan ke database — id sementara di sisi klien).
export function createPage(templateId: string, pageOrder: number): PdfTemplatePage {
  return {
    id: generateElementId(),
    template_id: templateId,
    page_order: pageOrder,
    page_type: "design",
    background_color: "#FFFFFF",
    elements: [],
    created_at: new Date().toISOString(),
  };
}

// ============================================================
// Placeholder pada elemen teks
// ============================================================
// Admin mengetik {{clientName}} di editor, agent melihat nilai aslinya
// saat export. Token yang tidak dikenali DIBIARKAN apa adanya supaya
// salah ketik terlihat jelas, bukan diam-diam jadi string kosong.

export const PLACEHOLDER_TOKENS = [
  "clientName",
  "clientAge",
  "clientGender",
  "uangPertanggungan",
  "masaSetor",
  "agentName",
  "tanggal",
] as const;

export function resolvePlaceholders(text: string, ctx: PdfExportContext | null): string {
  if (!ctx) return text;

  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (original, token: string) => {
    const raw = ctx.values[token];

    switch (token) {
      case "agentName":
        return ctx.agentName || original;

      case "tanggal":
        return formatTanggal(new Date());

      case "clientGender":
        if (raw === undefined) return original;
        return raw === "P" ? "Pria" : raw === "W" ? "Wanita" : String(raw);

      case "masaSetor":
        if (raw === undefined) return original;
        return raw === "RP" ? "RP" : `${raw} tahun`;

      case "uangPertanggungan": {
        if (raw === undefined) return original;
        const num = Number(raw);
        return Number.isFinite(num) ? formatRupiah(num) : String(raw);
      }

      default:
        return raw === undefined ? original : String(raw);
    }
  });
}

// ============================================================
// Tabel hasil kalkulasi
// ============================================================
// Baris = Masa Pertanggungan, kolom = Plan A/B/C (bruto & netto) — sama
// persis dengan tabel "Perbandingan Plan A, B, C" di kalkulator agent
// (app/(agent)/agent/calculator/page.tsx). Sengaja TIDAK diratakan jadi
// string[][] datar seperti sebelumnya — struktur per-Plan dipertahankan
// supaya PdfPageView bisa merender header 2 tingkat berwarna yang persis
// sama, bukan tabel generik satu warna.

const PLANS: Plan[] = ["A", "B", "C"];

export type CalculationCellValue =
  | { kind: "empty" } // kombinasi rate tidak ada — tampil "—"
  | { kind: "na" } // premi < 5 juta — badge kuning "N/A"
  | { kind: "value"; text: string }; // angka rupiah terformat

export interface CalculationTableRow {
  mp: number;
  perPlan: Record<Plan, { bruto: CalculationCellValue; netto: CalculationCellValue }>;
}

function toCellValue(row: PremiResultRow | undefined, key: "premiBruto" | "premiNetto"): CalculationCellValue {
  if (!row) return { kind: "empty" };
  const val = row[key];
  if (val === "N/A") return { kind: "na" };
  if (val === null) return { kind: "empty" };
  return { kind: "value", text: formatRupiah(val) };
}

// Contoh statis (kasus "Mr Andalan" yang sudah tervalidasi terhadap
// Excel asli — lihat AGENTS.md) supaya admin tetap lihat gambaran nyata
// saat mendesain template, sebelum ada hasil kalkulasi agent sungguhan.
//
// Sengaja dibuat LENGKAP 8 baris (MP 20-90, bukan cuma 2 contoh) — kasus
// klien usia muda seperti ini biasanya menghasilkan baris sebanyak ini.
// Kalau contohnya cuma 2 baris, admin bakal ngatur tinggi kotak tabel
// pas-pasan buat 2 baris di editor, padahal hasil kalkulasi asli agent
// bisa 8 baris — versi lengkap ini bikin gambaran di editor representatif
// dari awal, walau tinggi tabel kalkulasi sendiri tetap otomatis
// menyesuaikan (lihat komentar height:"auto" di PdfElementView).
const na: CalculationCellValue = { kind: "empty" };
const SAMPLE_CALCULATION_ROWS: CalculationTableRow[] = [
  {
    mp: 20,
    perPlan: {
      A: { bruto: { kind: "value", text: "Rp9.200.000" }, netto: { kind: "value", text: "Rp9.200.000" } },
      B: { bruto: { kind: "value", text: "Rp20.700.000" }, netto: { kind: "value", text: "Rp18.630.000" } },
      C: { bruto: { kind: "value", text: "Rp345.150.000" }, netto: { kind: "value", text: "Rp258.862.500" } },
    },
  },
  {
    mp: 30,
    perPlan: {
      A: { bruto: { kind: "value", text: "Rp13.900.000" }, netto: { kind: "value", text: "Rp12.510.000" } },
      B: { bruto: { kind: "value", text: "Rp19.450.000" }, netto: { kind: "value", text: "Rp17.505.000" } },
      C: { bruto: { kind: "value", text: "Rp190.400.000" }, netto: { kind: "value", text: "Rp142.800.000" } },
    },
  },
  {
    mp: 40,
    perPlan: {
      A: { bruto: na, netto: na },
      B: { bruto: { kind: "value", text: "Rp19.350.000" }, netto: { kind: "value", text: "Rp17.415.000" } },
      C: { bruto: { kind: "value", text: "Rp96.600.000" }, netto: { kind: "value", text: "Rp75.000.000" } },
    },
  },
  {
    mp: 50,
    perPlan: {
      A: { bruto: na, netto: na },
      B: { bruto: { kind: "value", text: "Rp20.000.000" }, netto: { kind: "value", text: "Rp18.000.000" } },
      C: { bruto: { kind: "value", text: "Rp62.050.000" }, netto: { kind: "value", text: "Rp49.640.000" } },
    },
  },
  {
    mp: 60,
    perPlan: {
      A: { bruto: na, netto: na },
      B: { bruto: { kind: "value", text: "Rp20.900.000" }, netto: { kind: "value", text: "Rp18.810.000" } },
      C: { bruto: { kind: "value", text: "Rp41.050.000" }, netto: { kind: "value", text: "Rp32.840.000" } },
    },
  },
  {
    mp: 70,
    perPlan: {
      A: { bruto: na, netto: na },
      B: { bruto: na, netto: na },
      C: { bruto: { kind: "value", text: "Rp34.250.000" }, netto: { kind: "value", text: "Rp27.400.000" } },
    },
  },
  {
    mp: 80,
    perPlan: {
      A: { bruto: na, netto: na },
      B: { bruto: na, netto: na },
      C: { bruto: { kind: "value", text: "Rp31.900.000" }, netto: { kind: "value", text: "Rp25.520.000" } },
    },
  },
  {
    mp: 90,
    perPlan: {
      A: { bruto: na, netto: na },
      B: { bruto: na, netto: na },
      C: { bruto: { kind: "value", text: "Rp31.250.000" }, netto: { kind: "value", text: "Rp25.000.000" } },
    },
  },
];

// `preview` HARUS diminta eksplisit (hanya editor admin & thumbnail).
// Dulu fungsi ini otomatis mengembalikan contoh setiap kali result kosong —
// akibatnya halaman cetak agent yang dibuka tanpa data (tab baru, history,
// bookmark) mencetak angka premi CONTOH yang tampak asli ke proposal nasabah.
// Sekarang tanpa preview, data kosong = tabel kosong, tidak pernah karangan.
export function buildCalculationTableRows(
  result: PremiCalculatorResult | null,
  options: { preview?: boolean } = {}
): CalculationTableRow[] {
  if (!result) return options.preview ? SAMPLE_CALCULATION_ROWS : [];

  // Susun per-plan jadi map { masaPertanggungan: row } supaya mudah
  // dicocokkan ke baris tabel gabungan — pola sama dengan rowsByPlan
  // di halaman kalkulator agent.
  const rowsByPlan: Record<Plan, Map<number, PremiResultRow>> = {
    A: new Map(),
    B: new Map(),
    C: new Map(),
  };
  result.plans.forEach(({ plan, rows }) => {
    rows.forEach((row) => rowsByPlan[plan].set(row.masaPertanggungan, row));
  });

  const activeMps = Array.from(
    new Set<number>(PLANS.flatMap((plan) => Array.from(rowsByPlan[plan].keys())))
  ).sort((a, b) => a - b);

  return activeMps.map((mp) => ({
    mp,
    perPlan: Object.fromEntries(
      PLANS.map((plan) => {
        const row = rowsByPlan[plan].get(mp);
        return [plan, { bruto: toCellValue(row, "premiBruto"), netto: toCellValue(row, "premiNetto") }];
      })
    ) as CalculationTableRow["perPlan"],
  }));
}

// ============================================================
// Bantuan geometri untuk editor
// ============================================================

// ============================================================
// Font teks PDF
// ============================================================
// Harus sinkron dengan font yang dimuat di app/layout.tsx (next/font).
// Font tambahan tidak di-preload: browser baru mengunduhnya saat ada
// teks yang memakainya (editor maupun halaman cetak).
export const PDF_FONTS: { key: PdfFontFamily; label: string; css: string }[] = [
  { key: "jakarta", label: "Plus Jakarta Sans", css: "var(--font-jakarta-sans), sans-serif" },
  { key: "montserrat", label: "Montserrat", css: "var(--font-montserrat), sans-serif" },
  { key: "playfair", label: "Playfair Display", css: "var(--font-playfair), serif" },
  { key: "lora", label: "Lora", css: "var(--font-lora), serif" },
];

export function pdfFontCss(key: PdfFontFamily | undefined): string {
  return (PDF_FONTS.find((font) => font.key === key) ?? PDF_FONTS[0]).css;
}

export const snap = (value: number) => Math.round(value / GRID_SIZE) * GRID_SIZE;

const MIN_SIZE = GRID_SIZE * 2;

type Box = { x: number; y: number; width: number; height: number };

// Dua fungsi terpisah, BUKAN satu fungsi generik — karena dimensi mana
// yang "boleh mengalah" beda tergantung field mana yang sedang diketik
// admin. Sempat cuma ada satu fungsi gabungan dan itu bug: mengetik
// Lebar bisa diam-diam MENGGESER X yang tidak disentuh sama sekali
// (lihat clampSize di bawah untuk penjelasan lengkap).

// Dipakai saat field X atau Y diedit: ukuran (Lebar/Tinggi) TIDAK
// berubah, hanya posisi yang dibatasi supaya elemen (dengan ukuran
// tetap itu) tidak keluar halaman. Sama persis dengan logika drag-geser
// di pdf-canvas.tsx (clampInsidePage).
export function clampPosition(box: Box): Box {
  const width = Math.max(MIN_SIZE, Math.min(box.width, PAGE_WIDTH));
  const height = Math.max(MIN_SIZE, Math.min(box.height, PAGE_HEIGHT));
  return {
    width,
    height,
    x: Math.max(0, Math.min(box.x, PAGE_WIDTH - width)),
    y: Math.max(0, Math.min(box.y, PAGE_HEIGHT - height)),
  };
}

// Dipakai saat field Lebar atau Tinggi diedit: posisi (X/Y) TIDAK
// berubah, hanya ukuran yang dibatasi supaya tidak melewati sisa ruang
// dari posisi itu. Sama persis dengan logika drag-resize di
// pdf-canvas.tsx (resizeBox) untuk handle timur/selatan.
export function clampSize(box: Box): Box {
  const x = Math.max(0, Math.min(box.x, PAGE_WIDTH - MIN_SIZE));
  const y = Math.max(0, Math.min(box.y, PAGE_HEIGHT - MIN_SIZE));
  return {
    x,
    y,
    width: Math.max(MIN_SIZE, Math.min(box.width, PAGE_WIDTH - x)),
    height: Math.max(MIN_SIZE, Math.min(box.height, PAGE_HEIGHT - y)),
  };
}

// ============================================================
// Aset gambar — bersih-bersih storage
// ============================================================

// Semua URL gambar yang dipakai di seluruh halaman (dedup). Dipakai
// untuk 2 hal: (1) sebelum mengganti/menghapus satu elemen gambar, cek
// dulu apakah URL-nya masih dipakai elemen LAIN (mis. hasil "Duplikat
// Halaman" menyalin URL yang sama ke halaman lain) sebelum betul-betul
// dihapus dari storage; (2) saat template dihapus, kumpulkan semua
// gambar yang perlu ikut dibersihkan.
// ============================================================
// Pemetaan produk → template (tanpa modal pilih)
// ============================================================
// 1 kalkulasi = 1 template: agent tidak pernah disuruh memilih, sistem
// langsung cari template yang cocok. Prioritas: template yang dikaitkan
// eksplisit ke produk ini menang duluan; kalau admin belum bikin
// template khusus produk itu, jatuh ke template "Semua produk"
// (product_id null) sebagai default umum. Cuma template aktif yang
// dipertimbangkan.
export function findTemplateForProduct(
  templates: PdfTemplate[],
  productId: string
): PdfTemplate | null {
  const active = templates.filter((t) => t.is_active);
  return (
    active.find((t) => t.product_id === productId) ??
    active.find((t) => t.product_id === null) ??
    null
  );
}

export function collectImageUrls(pages: PdfTemplatePage[]): string[] {
  const urls = new Set<string>();
  pages.forEach((page) => {
    page.elements.forEach((element) => {
      if (element.type === "image" && element.url) urls.add(element.url);
    });
  });
  return Array.from(urls);
}
