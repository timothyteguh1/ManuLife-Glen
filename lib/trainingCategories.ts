// ============================================================
// Kategori materi — struktur menu dari blueprint klien
// ("2026 - MDLA Web.xlsx", sheet DASHBOARD)
// ============================================================
// Harus sinkron dengan CHECK constraint di
// sql/migration_training_categories.sql. Satu tabel training_modules
// menampung semua materi; `category` menentukan menu tempatnya muncul.

export type TrainingSection = "pelatihan" | "penjualan" | "perekrutan";

export type TrainingCategory =
  | "produk"
  | "pengetahuan_dasar"
  | "pengetahuan_investasi"
  | "siklus_penjualan"
  | "konsep_presentasi"
  | "rekrut_pebisnis"
  | "rekrut_irt"
  | "rekrut_profesional"
  | "rekrut_karyawan"
  | "rekrut_milenial";

export const TRAINING_SECTIONS: {
  key: TrainingSection;
  label: string;
  href: string;
  description: string;
  categories: { key: TrainingCategory; label: string }[];
}[] = [
  {
    key: "pelatihan",
    label: "Pelatihan Agen",
    href: "/agent/pelatihan",
    description: "Pengetahuan produk, dasar, investasi, dan siklus penjualan.",
    categories: [
      { key: "produk", label: "Produk" },
      { key: "pengetahuan_dasar", label: "Pengetahuan Dasar" },
      { key: "pengetahuan_investasi", label: "Pengetahuan Investasi" },
      { key: "siklus_penjualan", label: "Siklus Penjualan" },
    ],
  },
  {
    key: "penjualan",
    label: "Alat Penjualan",
    href: "/agent/alat-penjualan",
    description: "Konsep presentasi siap pakai untuk bertemu nasabah.",
    categories: [{ key: "konsep_presentasi", label: "Konsep Presentasi" }],
  },
  {
    key: "perekrutan",
    label: "Alat Perekrutan",
    href: "/agent/alat-perekrutan",
    description: "Materi merekrut agen baru per segmen calon.",
    categories: [
      { key: "rekrut_pebisnis", label: "Rekrut Pebisnis" },
      { key: "rekrut_irt", label: "Rekrut Ibu Rumah Tangga" },
      { key: "rekrut_profesional", label: "Rekrut Profesional" },
      { key: "rekrut_karyawan", label: "Rekrut Karyawan" },
      { key: "rekrut_milenial", label: "Rekrut Milenial" },
    ],
  },
];

export const TRAINING_CATEGORY_KEYS = TRAINING_SECTIONS.flatMap((s) => s.categories.map((c) => c.key));

export function isTrainingCategory(value: unknown): value is TrainingCategory {
  return typeof value === "string" && (TRAINING_CATEGORY_KEYS as string[]).includes(value);
}

export function sectionOfCategory(category: string | null | undefined) {
  return (
    TRAINING_SECTIONS.find((s) => s.categories.some((c) => c.key === category)) ?? TRAINING_SECTIONS[0]
  );
}

export function categoryLabel(category: string | null | undefined): string {
  for (const section of TRAINING_SECTIONS) {
    const found = section.categories.find((c) => c.key === category);
    if (found) return found.label;
  }
  return "Produk";
}
