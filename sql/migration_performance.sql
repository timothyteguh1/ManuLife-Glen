-- ============================================================
-- Migrasi performa (Des 2026) — aman dijalankan ulang.
-- ------------------------------------------------------------
-- 1. Index untuk query yang sering dipakai & foreign key tanpa index
--    (temuan Performance Advisor Supabase).
-- 2. Aturan RLS: auth.uid() / auth.role() / is_admin() dibungkus (select ...) supaya
--    Postgres menghitungnya SEKALI per query, bukan sekali per baris
--    (lint "auth_rls_initplan"). Logika akses TIDAK berubah — hanya
--    cara evaluasinya. Setelah menjalankan ini, jalankan ulang
--    sql/test_rls_cross_agent.sql untuk memastikan semua tetap LULUS.
-- Semua dalam satu transaksi: gagal satu, batal semua.
-- ============================================================

BEGIN;

-- ---------- 1. Index ----------
-- Kalkulator: cari tarif per produk + usia + gender (semua masa setor).
CREATE INDEX IF NOT EXISTS idx_coi_rates_lookup
  ON public.coi_rates (product_id, usia, gender);

-- Riwayat kalkulasi per agent, terbaru dulu (RLS memfilter agent_id).
CREATE INDEX IF NOT EXISTS idx_calculation_history_agent_created
  ON public.calculation_history (agent_id, created_at DESC);

-- Foreign key tanpa index.
CREATE INDEX IF NOT EXISTS idx_calculation_history_product
  ON public.calculation_history (product_id);
CREATE INDEX IF NOT EXISTS idx_pdf_templates_product
  ON public.pdf_templates (product_id);
CREATE INDEX IF NOT EXISTS idx_prospects_product
  ON public.prospects (product_id);

-- Pengingat janji temu (cron harian mencari janji temu besok).
CREATE INDEX IF NOT EXISTS idx_prospects_appointment
  ON public.prospects (appointment_date)
  WHERE appointment_date IS NOT NULL;

-- ---------- 2. RLS: evaluasi sekali per query ----------
DO $$
DECLARE
  p record;
  new_qual text;
  new_check text;
  changed int := 0;
BEGIN
  FOR p IN
    SELECT tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    -- (?<!SELECT ) = lewati yang sudah dibungkus, supaya aman diulang.
    new_qual := regexp_replace(p.qual, '(?<!SELECT )auth\.uid\(\)', '(SELECT auth.uid())', 'g');
    new_qual := regexp_replace(new_qual, '(?<![.\w]|SELECT )is_admin\(\)', '(SELECT public.is_admin())', 'g');
    new_qual := regexp_replace(new_qual, '(?<!SELECT )auth\.role\(\)', '(SELECT auth.role())', 'g');
    new_check := regexp_replace(p.with_check, '(?<!SELECT )auth\.uid\(\)', '(SELECT auth.uid())', 'g');
    new_check := regexp_replace(new_check, '(?<![.\w]|SELECT )is_admin\(\)', '(SELECT public.is_admin())', 'g');
    new_check := regexp_replace(new_check, '(?<!SELECT )auth\.role\(\)', '(SELECT auth.role())', 'g');

    IF new_qual IS DISTINCT FROM p.qual THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', p.policyname, p.tablename, new_qual);
      changed := changed + 1;
    END IF;
    IF new_check IS DISTINCT FROM p.with_check THEN
      EXECUTE format('ALTER POLICY %I ON public.%I WITH CHECK (%s)', p.policyname, p.tablename, new_check);
      changed := changed + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'Ekspresi RLS diperbarui: %', changed;
END $$;

COMMIT;

-- Cek cepat (harus 0 baris): aturan yang masih memanggil auth.uid() polos.
-- SELECT tablename, policyname FROM pg_policies
-- WHERE schemaname = 'public'
--   AND (coalesce(qual,'') ~ '(?<!SELECT )auth\.uid\(\)' OR coalesce(with_check,'') ~ '(?<!SELECT )auth\.uid\(\)');
