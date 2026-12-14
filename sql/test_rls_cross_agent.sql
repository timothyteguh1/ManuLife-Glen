-- ============================================================
-- UJI RLS antar-agent — AMAN: semua dijalankan dalam transaksi yang
-- DIBATALKAN di akhir: blok DO sengaja diakhiri RAISE EXCEPTION berisi
-- hasil uji, yang membatalkan seluruh transaksi — tidak ada data yang
-- berubah walau ada celah. Hasil uji tampil sebagai pesan error.
-- Cara pakai: buat akun agent kedua (admin), ganti UUID di set_config
-- (agent penyerang) dan di DECLARE (korban + prospek korban), jalankan di
-- SQL Editor, pilih "Run without RLS" (tabel _hasil cuma tabel sementara).
-- Lulus = semua "0 baris" atau "DITOLAK". Hapus akun kedua setelahnya.
-- ============================================================
BEGIN;
CREATE TEMP TABLE _hasil (uji text, hasil text) ON COMMIT DROP;
GRANT ALL ON _hasil TO authenticated;

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"48ddd3bc-e468-4ce2-b87b-db66307e9c81","role":"authenticated"}', true);

DO $$
DECLARE
  korban uuid := 'd7daa880-f4ed-40ea-8a5c-fddcfbdf30cf';          -- agent A (test-agen)
  prospek uuid := '8a3a8fdb-3a5e-4a02-84ec-3b680a2ea2e8';              -- prospek milik agent A
  n int;
BEGIN
  -- Ubah / hapus milik agent lain: harus 0 baris (RLS menyaring diam-diam)
  UPDATE prospects SET notes = 'diretas' WHERE id = prospek;            GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('ubah prospek A', n || ' baris');
  DELETE FROM prospects WHERE id = prospek;                             GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('hapus prospek A', n || ' baris');
  DELETE FROM calculation_history WHERE agent_id = korban;              GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('hapus kalkulasi A', n || ' baris');
  UPDATE agent_progress SET is_completed = true WHERE agent_id = korban; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('ubah progres A', n || ' baris');
  BEGIN UPDATE profiles SET full_name = 'diretas' WHERE id = korban; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('ubah profil A', n || ' baris');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('ubah profil A', 'DITOLAK: ' || SQLERRM); END;

  -- Menyamar jadi agent A saat insert: harus DITOLAK
  BEGIN INSERT INTO prospects (agent_id, client_name, status) VALUES (korban, 'palsu', 'prospek'); INSERT INTO _hasil VALUES ('insert prospek atas nama A', 'LOLOS ❌');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('insert prospek atas nama A', 'DITOLAK: ' || SQLERRM); END;
  BEGIN INSERT INTO calculation_history (agent_id, client_name) VALUES (korban, 'palsu'); INSERT INTO _hasil VALUES ('insert kalkulasi atas nama A', 'LOLOS ❌');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('insert kalkulasi atas nama A', 'DITOLAK: ' || SQLERRM); END;
  BEGIN PERFORM public.update_prospect_status_with_history(prospek, 'closing', NULL::date, 'diretas'); INSERT INTO _hasil VALUES ('RPC ubah status prospek A', 'tidak error (cek baris)');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('RPC ubah status prospek A', 'DITOLAK: ' || SQLERRM); END;

  BEGIN INSERT INTO prospect_status_history (prospect_id, status, note) VALUES (prospek, 'closing', 'palsu'); INSERT INTO _hasil VALUES ('tambah riwayat ke prospek A', 'LOLOS ❌');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('tambah riwayat ke prospek A', 'DITOLAK: ' || SQLERRM); END;

  -- Tabel master khusus admin: harus DITOLAK atau 0 baris
  BEGIN UPDATE training_modules SET title = 'diretas'; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('ubah training_modules', n || ' baris');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('ubah training_modules', 'DITOLAK: ' || SQLERRM); END;
  BEGIN UPDATE insurance_products SET name = 'diretas'; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('ubah insurance_products', n || ' baris');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('ubah insurance_products', 'DITOLAK: ' || SQLERRM); END;
  BEGIN DELETE FROM coi_rates; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('hapus coi_rates', n || ' baris');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('hapus coi_rates', 'DITOLAK: ' || SQLERRM); END;
  BEGIN DELETE FROM discount_bands; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('hapus discount_bands', n || ' baris');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('hapus discount_bands', 'DITOLAK: ' || SQLERRM); END;
  BEGIN DELETE FROM pdf_template_pages; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('hapus pdf_template_pages', n || ' baris');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('hapus pdf_template_pages', 'DITOLAK: ' || SQLERRM); END;
  BEGIN UPDATE profiles SET role = 'admin' WHERE id = '48ddd3bc-e468-4ce2-b87b-db66307e9c81'; INSERT INTO _hasil VALUES ('naik jadi admin', 'LOLOS ❌');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('naik jadi admin', 'DITOLAK: ' || SQLERRM); END;

  -- Batalkan SEMUA perubahan & tampilkan hasil.
  RAISE EXCEPTION E'HASIL UJI (semua perubahan dibatalkan):\n%',
    (SELECT string_agg(uji || ' => ' || hasil, E'\n') FROM _hasil);
END $$;

ROLLBACK;
