-- ============================================================
-- UJI RLS antar-agent — AMAN: semua dijalankan dalam transaksi yang
-- DIBATALKAN di akhir: blok DO sengaja diakhiri RAISE EXCEPTION berisi
-- hasil uji, yang membatalkan seluruh transaksi — tidak ada data yang
-- berubah walau ada celah. Hasil uji tampil sebagai pesan error.
-- Penyerang = akun agent nyata (ganti UUID di set_config bila perlu).
-- Korban = akun agent SEMENTARA yang dibuat di dalam transaksi ini
-- (ikut dibatalkan), lengkap dengan prospek & riwayat kalkulasinya.
-- Jalankan di SQL Editor. Lulus = semua "0 baris" / "DITOLAK", dan
-- kontrol "pemilik melihat datanya" = 1 baris.
-- ============================================================
BEGIN;
CREATE TEMP TABLE _hasil (uji text, hasil text) ON COMMIT DROP;
GRANT ALL ON _hasil TO authenticated;

-- Korban sementara (trigger otomatis membuat profil agent-nya).
INSERT INTO auth.users (id, instance_id, aud, role, email)
VALUES ('00000000-0000-4000-8000-00000000beef', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'korban-uji@example.invalid');
INSERT INTO public.profiles (id, full_name, role) VALUES ('00000000-0000-4000-8000-00000000beef', 'Korban Uji', 'agent') ON CONFLICT (id) DO NOTHING;
INSERT INTO prospects (id, agent_id, client_name, status) VALUES ('00000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-00000000beef', 'Prospek Korban', 'buat_janji_temu');
INSERT INTO calculation_history (agent_id, client_name, client_age, plan_chosen, target_up, premi_bruto, premi_netto) VALUES ('00000000-0000-4000-8000-00000000beef', 'Kalkulasi Korban', 30, 'A', 1000000000, 10000000, 9000000);

SET LOCAL role authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"d7daa880-f4ed-40ea-8a5c-fddcfbdf30cf","role":"authenticated"}', true);

DO $$
DECLARE
  korban uuid := '00000000-0000-4000-8000-00000000beef';  -- agent korban sementara
  prospek uuid := '00000000-0000-4000-8000-0000000000aa';  -- prospek milik korban
  n int;
BEGIN
  -- Baca milik agent lain: harus 0 baris
  SELECT count(*) INTO n FROM prospects WHERE agent_id = korban;            INSERT INTO _hasil VALUES ('lihat prospek A', n || ' baris');
  SELECT count(*) INTO n FROM calculation_history WHERE agent_id = korban;  INSERT INTO _hasil VALUES ('lihat kalkulasi A', n || ' baris');

  -- Ubah / hapus milik agent lain: harus 0 baris (RLS menyaring diam-diam)
  UPDATE prospects SET notes = 'diretas' WHERE id = prospek;            GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('ubah prospek A', n || ' baris');
  DELETE FROM prospects WHERE id = prospek;                             GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('hapus prospek A', n || ' baris');
  DELETE FROM calculation_history WHERE agent_id = korban;              GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('hapus kalkulasi A', n || ' baris');
  UPDATE agent_progress SET is_completed = true WHERE agent_id = korban; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('ubah progres A', n || ' baris');
  BEGIN UPDATE profiles SET full_name = 'diretas' WHERE id = korban; GET DIAGNOSTICS n = ROW_COUNT; INSERT INTO _hasil VALUES ('ubah profil A', n || ' baris');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('ubah profil A', 'DITOLAK: ' || SQLERRM); END;

  -- Menyamar jadi agent A saat insert: harus DITOLAK
  BEGIN INSERT INTO prospects (agent_id, client_name, status) VALUES (korban, 'palsu', 'buat_janji_temu'); INSERT INTO _hasil VALUES ('insert prospek atas nama A', 'LOLOS ❌');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('insert prospek atas nama A', 'DITOLAK: ' || SQLERRM); END;
  BEGIN INSERT INTO calculation_history (agent_id, client_name, client_age, plan_chosen, target_up, premi_bruto, premi_netto) VALUES (korban, 'palsu', 30, 'A', 1, 1, 1); INSERT INTO _hasil VALUES ('insert kalkulasi atas nama A', 'LOLOS ❌');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('insert kalkulasi atas nama A', 'DITOLAK: ' || SQLERRM); END;
  BEGIN PERFORM public.update_prospect_status_with_history(prospek, 'berhasil_closing', NULL::date, 'diretas'); INSERT INTO _hasil VALUES ('RPC ubah status prospek A', 'tidak error (cek baris)');
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('RPC ubah status prospek A', 'DITOLAK: ' || SQLERRM); END;

  BEGIN INSERT INTO prospect_status_history (prospect_id, status, note) VALUES (prospek, 'berhasil_closing', 'palsu'); INSERT INTO _hasil VALUES ('tambah riwayat ke prospek A', 'LOLOS ❌');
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
  BEGIN UPDATE profiles SET role = 'admin' WHERE id = (SELECT auth.uid()); GET DIAGNOSTICS n = ROW_COUNT;
    INSERT INTO _hasil VALUES ('naik jadi admin', CASE WHEN n = 0 THEN '0 baris' ELSE 'LOLOS ❌' END);
  EXCEPTION WHEN OTHERS THEN INSERT INTO _hasil VALUES ('naik jadi admin', 'DITOLAK: ' || SQLERRM); END;

  -- Kontrol: sebagai pemilik, datanya harus TERLIHAT (1 baris) — bukti
  -- aturan RLS tidak sekadar menolak semua orang.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', korban, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO n FROM prospects WHERE id = prospek;                 INSERT INTO _hasil VALUES ('KONTROL pemilik lihat prospeknya', n || ' baris');
  SELECT count(*) INTO n FROM calculation_history WHERE agent_id = korban;  INSERT INTO _hasil VALUES ('KONTROL pemilik lihat kalkulasinya', n || ' baris');

  -- Batalkan SEMUA perubahan & tampilkan hasil.
  RAISE EXCEPTION E'HASIL UJI (semua perubahan dibatalkan):\n%',
    (SELECT string_agg(uji || ' => ' || hasil, E'\n') FROM _hasil);
END $$;

ROLLBACK;
