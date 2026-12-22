-- ============================================================
-- Rapikan aturan RLS dobel (Des 2026) — aman dijalankan ulang.
-- ------------------------------------------------------------
-- Tabel-tabel di bawah punya dua set aturan yang isinya sama (versi
-- Indonesia + versi Inggris, sisa dua kali setup). Postgres harus
-- mengevaluasi SEMUA aturan yang cocok untuk setiap baris, jadi aturan
-- dobel = kerja dobel (lint "multiple_permissive_policies").
--
-- Migrasi ini mengganti semuanya dengan SATU aturan per tabel per aksi.
-- Hak akses TIDAK berubah:
--   * admin = public.is_admin(), yang isinya persis sama dengan cek
--     EXISTS(profiles.role = 'admin') di aturan lama.
--   * TO authenticated: aturan lama "public" juga tidak pernah lolos
--     untuk pengguna anonim (auth.uid() kosong), jadi tidak ada yang
--     hilang. service_role (server action admin) tetap melewati RLS.
-- Hak kolom (mis. agent tidak boleh mengubah kolom role di profiles)
-- diatur lewat GRANT, bukan RLS, dan tidak disentuh di sini.
-- Setelah menjalankan ini, jalankan ulang sql/test_rls_cross_agent.sql.
-- ============================================================

BEGIN;

-- Hapus semua aturan lama di tabel yang dirapikan.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('agent_progress', 'calculation_history', 'coi_rates', 'discount_bands',
                        'profiles', 'prospects', 'prospect_status_history', 'training_modules')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

-- ---------- agent_progress ----------
CREATE POLICY "Baca progres: milik sendiri, admin semua" ON public.agent_progress
  FOR SELECT TO authenticated
  USING (agent_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE POLICY "Agent menambah progres sendiri" ON public.agent_progress
  FOR INSERT TO authenticated
  WITH CHECK (agent_id = (SELECT auth.uid()));
CREATE POLICY "Agent mengubah progres sendiri" ON public.agent_progress
  FOR UPDATE TO authenticated
  USING (agent_id = (SELECT auth.uid()));

-- ---------- calculation_history ----------
CREATE POLICY "Baca riwayat kalkulasi: milik sendiri, admin semua" ON public.calculation_history
  FOR SELECT TO authenticated
  USING (agent_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE POLICY "Agent menambah riwayat kalkulasi sendiri" ON public.calculation_history
  FOR INSERT TO authenticated
  WITH CHECK (agent_id = (SELECT auth.uid()));
CREATE POLICY "Agent mengubah riwayat kalkulasi sendiri" ON public.calculation_history
  FOR UPDATE TO authenticated
  USING (agent_id = (SELECT auth.uid()));
CREATE POLICY "Agent menghapus riwayat kalkulasi sendiri" ON public.calculation_history
  FOR DELETE TO authenticated
  USING (agent_id = (SELECT auth.uid()));

-- ---------- coi_rates ----------
CREATE POLICY "Yang login bisa membaca tarif COI" ON public.coi_rates
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin menambah tarif COI" ON public.coi_rates
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY "Admin mengubah tarif COI" ON public.coi_rates
  FOR UPDATE TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY "Admin menghapus tarif COI" ON public.coi_rates
  FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

-- ---------- discount_bands ----------
CREATE POLICY "Yang login bisa membaca band diskon" ON public.discount_bands
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin menambah band diskon" ON public.discount_bands
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY "Admin mengubah band diskon" ON public.discount_bands
  FOR UPDATE TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY "Admin menghapus band diskon" ON public.discount_bands
  FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

-- ---------- profiles ----------
CREATE POLICY "Baca profil: milik sendiri, admin semua" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE POLICY "Pengguna menambah profil sendiri" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "Pengguna mengubah profil sendiri" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()));
CREATE POLICY "Pengguna menghapus profil sendiri" ON public.profiles
  FOR DELETE TO authenticated
  USING (id = (SELECT auth.uid()));

-- ---------- prospects ----------
CREATE POLICY "Baca prospek: milik sendiri, admin semua" ON public.prospects
  FOR SELECT TO authenticated
  USING (agent_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));
CREATE POLICY "Agent menambah prospek sendiri" ON public.prospects
  FOR INSERT TO authenticated
  WITH CHECK (agent_id = (SELECT auth.uid()));
CREATE POLICY "Agent mengubah prospek sendiri" ON public.prospects
  FOR UPDATE TO authenticated
  USING (agent_id = (SELECT auth.uid()))
  WITH CHECK (agent_id = (SELECT auth.uid()));
CREATE POLICY "Agent menghapus prospek sendiri" ON public.prospects
  FOR DELETE TO authenticated
  USING (agent_id = (SELECT auth.uid()));

-- ---------- prospect_status_history ----------
CREATE POLICY "Baca riwayat status: prospek sendiri, admin semua" ON public.prospect_status_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.prospects pr
            WHERE pr.id = prospect_status_history.prospect_id
              AND pr.agent_id = (SELECT auth.uid()))
    OR (SELECT public.is_admin())
  );
CREATE POLICY "Agent menambah riwayat status prospek sendiri" ON public.prospect_status_history
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.prospects pr
            WHERE pr.id = prospect_status_history.prospect_id
              AND pr.agent_id = (SELECT auth.uid()))
  );

-- ---------- training_modules ----------
CREATE POLICY "Agent membaca materi terbit, admin semua" ON public.training_modules
  FOR SELECT TO authenticated
  USING (is_published OR (SELECT public.is_admin()));
CREATE POLICY "Admin menambah materi" ON public.training_modules
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY "Admin mengubah materi" ON public.training_modules
  FOR UPDATE TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY "Admin menghapus materi" ON public.training_modules
  FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

COMMIT;
