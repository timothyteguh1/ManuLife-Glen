-- ============================================================
-- Kategori materi dikelola admin + status Draft/Terbit
-- ============================================================
-- Sebelumnya nama menu & sub-bagian (Produk, Rekrut Pebisnis, ...) ditulis
-- di kode (lib/trainingCategories.ts) dan dikunci CHECK constraint. Sekarang:
--
--   content_sections   : 3 menu utama (Pelatihan Agen / Alat Penjualan /
--                        Alat Perekrutan). Jumlahnya tetap; judul &
--                        penjelasannya bisa diedit admin.
--   content_categories : sub-bagian di dalam menu. Admin bisa menambah,
--                        mengganti nama, mengurutkan, menyembunyikan.
--                        `key` tidak pernah berubah — training_modules.category
--                        merujuk ke sini (FK), jadi sub-bagian yang masih
--                        berisi materi TIDAK BISA dihapus (ON DELETE RESTRICT).
--   training_modules.is_published : false = Draft, hanya terlihat admin.
--
-- Menulis ke dua tabel baru hanya lewat service role (server action yang
-- dijaga requireAdmin) — tidak ada policy INSERT/UPDATE/DELETE untuk user.
-- Aman dijalankan ulang.

-- ---------- 1. Menu utama ----------
CREATE TABLE IF NOT EXISTS public.content_sections (
  key text PRIMARY KEY CHECK (key IN ('pelatihan', 'penjualan', 'perekrutan')),
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 40),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 200),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.content_sections (key, label, description) VALUES
  ('pelatihan',  'Pelatihan Agen',  'Pengetahuan produk, dasar, investasi, dan siklus penjualan.'),
  ('penjualan',  'Alat Penjualan',  'Konsep presentasi siap pakai untuk bertemu nasabah.'),
  ('perekrutan', 'Alat Perekrutan', 'Materi merekrut agen baru per segmen calon.')
ON CONFLICT (key) DO NOTHING;

-- ---------- 2. Sub-bagian ----------
CREATE TABLE IF NOT EXISTS public.content_categories (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9_]{2,60}$'),
  section text NOT NULL REFERENCES public.content_sections (key),
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 60),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 200),
  order_index integer NOT NULL DEFAULT 0,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS content_categories_section_idx
  ON public.content_categories (section, order_index);

INSERT INTO public.content_categories (key, section, label, order_index) VALUES
  ('produk',                'pelatihan',  'Produk',                  1),
  ('pengetahuan_dasar',     'pelatihan',  'Pengetahuan Dasar',       2),
  ('pengetahuan_investasi', 'pelatihan',  'Pengetahuan Investasi',   3),
  ('siklus_penjualan',      'pelatihan',  'Siklus Penjualan',        4),
  ('konsep_presentasi',     'penjualan',  'Konsep Presentasi',       1),
  ('rekrut_pebisnis',       'perekrutan', 'Rekrut Pebisnis',         1),
  ('rekrut_irt',            'perekrutan', 'Rekrut Ibu Rumah Tangga', 2),
  ('rekrut_profesional',    'perekrutan', 'Rekrut Profesional',      3),
  ('rekrut_karyawan',       'perekrutan', 'Rekrut Karyawan',         4),
  ('rekrut_milenial',       'perekrutan', 'Rekrut Milenial',         5)
ON CONFLICT (key) DO NOTHING;

-- ---------- 3. training_modules: CHECK tetap -> FK, + Draft ----------
ALTER TABLE public.training_modules
  DROP CONSTRAINT IF EXISTS training_modules_category_check;

ALTER TABLE public.training_modules
  DROP CONSTRAINT IF EXISTS training_modules_category_fkey;

ALTER TABLE public.training_modules
  ADD CONSTRAINT training_modules_category_fkey
  FOREIGN KEY (category) REFERENCES public.content_categories (key)
  ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE public.training_modules
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true;

-- ---------- 4. RLS ----------
ALTER TABLE public.content_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Yang login bisa membaca menu materi" ON public.content_sections;
CREATE POLICY "Yang login bisa membaca menu materi"
  ON public.content_sections FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Yang login bisa membaca kategori materi" ON public.content_categories;
CREATE POLICY "Yang login bisa membaca kategori materi"
  ON public.content_categories FOR SELECT TO authenticated USING (true);

-- Materi Draft tidak boleh terbaca agent. Dua policy SELECT lama
-- (membolehkan semua yang login) diganti satu policy yang memeriksa status.
DROP POLICY IF EXISTS "Semua yang login bisa membaca materi LMS" ON public.training_modules;
DROP POLICY IF EXISTS "Authenticated users can view modules" ON public.training_modules;
DROP POLICY IF EXISTS "Agent membaca materi terbit, admin semua" ON public.training_modules;
CREATE POLICY "Agent membaca materi terbit, admin semua"
  ON public.training_modules FOR SELECT TO authenticated
  USING (is_published OR public.is_admin());
