-- ============================================================
-- MIGRASI: Kunci kolom sensitif di public.profiles (role, is_active)
-- ============================================================
-- Latar belakang (temuan QA 14 Des 2026, terverifikasi langsung ke DB):
-- seorang AGENT yang login bisa menaikkan dirinya sendiri jadi admin
-- hanya dengan satu request biasa dari browser:
--
--     PATCH /rest/v1/profiles?id=eq.<id-dirinya>   { "role": "admin" }
--     -> HTTP 200, role berubah jadi "admin" di database
--
-- Begitu role jadi "admin", middleware mempersilakan orang itu masuk
-- /admin (middleware membaca profiles.role), lalu dapat seluruh dashboard
-- admin termasuk resetAgentPassword() & deleteAgent() yang jalan pakai
-- service role key. Artinya: satu agent bisa mengambil alih seluruh portal.
--
-- ------------------------------------------------------------
-- CATATAN PENTING (kenapa versi pertama migrasi ini GAGAL):
-- Semula file ini hanya menjalankan `REVOKE UPDATE (role) ...` (cabut hak
-- per-kolom). Itu TIDAK berpengaruh, karena di Postgres hak kolom hanya
-- diperiksa kalau peran TIDAK punya hak UPDATE di level TABEL. Supabase
-- memberi `authenticated` hak UPDATE se-tabel secara default, jadi REVOKE
-- per-kolom diam-diam diabaikan dan agent tetap bisa ubah role (terbukti
-- di uji ulang: tetap HTTP 200).
--
-- Perbaikannya: cabut dulu hak UPDATE di level TABEL dari authenticated &
-- anon, BARU berikan kembali HANYA kolom yang memang boleh user ubah
-- sendiri. Dengan tidak ada lagi hak se-tabel, hak per-kolom barulah yang
-- menentukan -- dan kolom role / is_active tidak masuk daftar yang diberi.
-- ------------------------------------------------------------
--
-- Idempoten: aman dijalankan berkali-kali.
-- ============================================================

-- 1. Pastikan RLS menyala.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 2. Cabut hak UPDATE SE-TABEL dari peran yang dipakai PostgREST untuk
--    request dari browser. Ini kuncinya -- selama hak se-tabel masih ada,
--    pembatasan per-kolom di langkah 3 tidak akan berlaku.
--      authenticated : user sudah login (termasuk agent)
--      anon          : pengunjung belum login
--    service_role (dipakai server actions admin) TIDAK tersentuh.
REVOKE UPDATE ON public.profiles FROM authenticated, anon;

-- 3. Berikan kembali hak UPDATE HANYA pada kolom yang memang boleh user
--    ubah sendiri. role & is_active SENGAJA tidak ada di daftar ini, jadi
--    percobaan menulisnya akan ditolak "permission denied for column".
GRANT UPDATE (full_name, agency_team, phone_number, avatar_url)
  ON public.profiles TO authenticated;

-- ============================================================
-- Verifikasi setelah dijalankan (lihat QA-CHECKLIST.md bagian 5b):
-- login sebagai agent, lalu:
--   PATCH role=admin        -> harus GAGAL (permission denied / 403)
--   PATCH is_active=false   -> harus GAGAL
--   PATCH full_name="X"     -> harus BERHASIL (edit profil biasa tetap jalan)
-- dan role di DB tetap "agent".
-- ============================================================
