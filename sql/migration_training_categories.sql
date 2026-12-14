-- ============================================================
-- Kategori materi (Fase 4 — struktur menu blueprint "2026 - MDLA Web")
-- ============================================================
-- Satu tabel training_modules menampung SEMUA materi portal; kolom
-- `category` menentukan menu tempat materi itu muncul:
--
--   Pelatihan Agen   : produk | pengetahuan_dasar | pengetahuan_investasi | siklus_penjualan
--   Alat Penjualan   : konsep_presentasi
--   Alat Perekrutan  : rekrut_pebisnis | rekrut_irt | rekrut_profesional | rekrut_karyawan | rekrut_milenial
--
-- Aman dijalankan ulang (IF NOT EXISTS / DROP CONSTRAINT IF EXISTS).
-- Materi lama otomatis masuk 'produk' (default) — admin bisa mengubahnya.

ALTER TABLE public.training_modules
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'produk';

ALTER TABLE public.training_modules
  DROP CONSTRAINT IF EXISTS training_modules_category_check;

ALTER TABLE public.training_modules
  ADD CONSTRAINT training_modules_category_check CHECK (category IN (
    'produk', 'pengetahuan_dasar', 'pengetahuan_investasi', 'siklus_penjualan',
    'konsep_presentasi',
    'rekrut_pebisnis', 'rekrut_irt', 'rekrut_profesional', 'rekrut_karyawan', 'rekrut_milenial'
  ));

CREATE INDEX IF NOT EXISTS training_modules_category_idx
  ON public.training_modules (category, order_index);

-- RLS tidak berubah: policy baca/tulis training_modules yang sudah ada
-- berlaku per baris, kolom baru ikut terlindungi.
