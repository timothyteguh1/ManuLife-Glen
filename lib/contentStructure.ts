// ============================================================
// Struktur menu materi — dari database, dikelola admin
// ============================================================
// Tiga menu utama (content_sections) jumlahnya tetap karena masing-masing
// punya halaman & ikon sendiri; judul & penjelasannya diedit admin.
// Sub-bagian (content_categories) sepenuhnya dikelola admin lewat tab
// "Kategori Materi". Lihat sql/migration_content_categories.sql.

import { supabase } from "@/lib/supabase";

export type SectionKey = "pelatihan" | "penjualan" | "perekrutan";

export const SECTION_KEYS: SectionKey[] = ["pelatihan", "penjualan", "perekrutan"];

// Satu-satunya hal yang tetap di kode: alamat halaman tiap menu utama.
export const SECTION_HREF: Record<SectionKey, string> = {
  pelatihan: "/agent/pelatihan",
  penjualan: "/agent/alat-penjualan",
  perekrutan: "/agent/alat-perekrutan",
};

export interface ContentCategory {
  key: string;
  section: SectionKey;
  label: string;
  description: string;
  order_index: number;
  is_hidden: boolean;
}

export interface ContentSection {
  key: SectionKey;
  label: string;
  description: string;
  categories: ContentCategory[];
}

// Gabungkan dua tabel jadi pohon menu → sub-bagian (sudah terurut).
export function buildStructure(
  sections: { key: SectionKey; label: string; description: string }[],
  categories: ContentCategory[]
): ContentSection[] {
  return SECTION_KEYS.map((key) => sections.find((s) => s.key === key))
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map((s) => ({
      ...s,
      categories: categories
        .filter((c) => c.section === s.key)
        .sort((a, b) => a.order_index - b.order_index || a.label.localeCompare(b.label)),
    }));
}

// Dipakai halaman agent & form admin (RLS: semua yang login boleh baca).
export async function fetchContentStructure(): Promise<ContentSection[]> {
  const [sectionsRes, categoriesRes] = await Promise.all([
    supabase.from("content_sections").select("key, label, description"),
    supabase
      .from("content_categories")
      .select("key, section, label, description, order_index, is_hidden"),
  ]);
  if (sectionsRes.error) console.error("Gagal memuat menu materi:", sectionsRes.error.message);
  if (categoriesRes.error) console.error("Gagal memuat kategori materi:", categoriesRes.error.message);
  return buildStructure(sectionsRes.data ?? [], (categoriesRes.data ?? []) as ContentCategory[]);
}

export function findCategory(structure: ContentSection[], key: string | null | undefined) {
  for (const section of structure) {
    const category = section.categories.find((c) => c.key === key);
    if (category) return { section, category };
  }
  return null;
}
