-- ============================================================
-- MIGRASI: Atomicity (RPC) + kunci riwayat prospek jadi append-only
-- ============================================================
-- Latar belakang (temuan QA): createProspect()/updateProspectStatus() di
-- planController.ts sebelumnya melakukan 2 query terpisah (tulis baris
-- utama, lalu tulis baris riwayat) -- kalau query kedua gagal di tengah
-- jalan, status prospek berubah tapi riwayatnya bolong. Dipindah ke
-- function Postgres supaya keduanya jadi 1 operasi atomik (gagal salah
-- satu = gagal semua, Postgres yang jamin, bukan kode JS).
--
-- Function ini SECURITY INVOKER (default, bukan SECURITY DEFINER) --
-- RLS pemanggil (agent yang login) TETAP berlaku persis seperti sebelumnya,
-- cuma dibungkus jadi 1 transaksi. Sengaja dihindari SECURITY DEFINER
-- (Security Advisor sudah menandai 2 function lain di project ini yang
-- pakai itu sebagai celah -- jangan tambah yang ketiga tanpa perlu).

CREATE OR REPLACE FUNCTION public.create_prospect_with_history(
  p_agent_id uuid,
  p_client_name text,
  p_client_contact text,
  p_product_id uuid,
  p_appointment_date date,
  p_notes text
) RETURNS public.prospects
LANGUAGE plpgsql
AS $$
DECLARE
  v_prospect public.prospects;
BEGIN
  INSERT INTO public.prospects (agent_id, client_name, client_contact, product_id, status, appointment_date, notes)
  VALUES (p_agent_id, p_client_name, p_client_contact, p_product_id, 'buat_janji_temu', p_appointment_date, p_notes)
  RETURNING * INTO v_prospect;

  INSERT INTO public.prospect_status_history (prospect_id, status, appointment_date, note)
  VALUES (v_prospect.id, 'buat_janji_temu', p_appointment_date, p_notes);

  RETURN v_prospect;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_prospect_status_with_history(
  p_prospect_id uuid,
  p_status text,
  p_appointment_date date,
  p_note text
) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.prospects
  SET
    status = p_status,
    -- Cuma timpa appointment_date kalau memang dikirim -- status yang
    -- nggak relevan sama tanggal (presentasi/follow up/closing/batal)
    -- TIDAK BOLEH menghapus tanggal janji yang sudah tersimpan.
    appointment_date = COALESCE(p_appointment_date, appointment_date),
    updated_at = now()
  WHERE id = p_prospect_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Prospek tidak ditemukan atau bukan milik Anda.';
  END IF;

  INSERT INTO public.prospect_status_history (prospect_id, status, appointment_date, note)
  VALUES (p_prospect_id, p_status, p_appointment_date, p_note);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_prospect_with_history TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_prospect_status_with_history TO authenticated;

-- ------------------------------------------------------------
-- Kunci riwayat jadi append-only: agent cuma boleh LIHAT & TAMBAH,
-- tidak boleh UBAH/HAPUS baris riwayat (sebelumnya "FOR ALL" -- kebuka
-- semua operasi). Aplikasi memang tidak pernah update/delete riwayat,
-- jadi ini tidak mengubah perilaku apapun di UI, cuma menutup celah
-- akses langsung API.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Agent can manage own prospect history" ON public.prospect_status_history;

CREATE POLICY "Agent can view own prospect history"
  ON public.prospect_status_history FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.prospects WHERE prospects.id = prospect_id AND prospects.agent_id = auth.uid()));

CREATE POLICY "Agent can insert own prospect history"
  ON public.prospect_status_history FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.prospects WHERE prospects.id = prospect_id AND prospects.agent_id = auth.uid()));
