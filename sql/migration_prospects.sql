-- ============================================================
-- MIGRASI: Tab Plan / Aktivitas (pipeline prospek per agent)
-- ============================================================
-- Agent mencatat progress calon nasabah (prospek) lewat 6 status:
-- Buat Janji Temu -> Reschedule Janji Temu -> Berhasil Presentasi
-- -> Perlu Follow Up -> Berhasil Closing, plus "Batal" (status akhir,
-- bisa dipilih dari status manapun).
--
-- Setiap perubahan status prospects.status dicatat sebagai baris baru
-- di prospect_status_history (lewat controller, bukan DB trigger, biar
-- konsisten sama pola "controllers-only" project ini) -- ini yang
-- memungkinkan 1 prospek di-reschedule berkali-kali dan histori
-- lengkapnya tetap kelihatan, bukan cuma status terakhir.
--
-- Dashboard admin (Overview) sebelumnya menghitung "Pertemuan/Meeting"
-- dari baris calculation_history (riwayat kalkulasi premi -- salah
-- kaprah, nggak ada hubungannya sama meeting beneran). Migrasi ini
-- menyediakan sumber data yang benar; controllers/adminController.ts
-- di-update terpisah untuk baca dari sini.

-- 1. Tabel utama: 1 baris = 1 prospek yang ditangani 1 agent
CREATE TABLE IF NOT EXISTS public.prospects (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_name text NOT NULL,
  client_contact text,
  product_id uuid REFERENCES public.insurance_products(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'buat_janji_temu'
    CHECK (status = ANY (ARRAY[
      'buat_janji_temu'::text, 'reschedule_janji_temu'::text, 'berhasil_presentasi'::text,
      'perlu_follow_up'::text, 'berhasil_closing'::text, 'batal'::text
    ])),
  appointment_date date,
  notes text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT prospects_pkey PRIMARY KEY (id)
);

-- 2. Riwayat tiap perubahan status
CREATE TABLE IF NOT EXISTS public.prospect_status_history (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.prospects(id) ON DELETE CASCADE,
  status text NOT NULL,
  appointment_date date,
  note text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT prospect_status_history_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_prospects_agent ON public.prospects(agent_id);
CREATE INDEX IF NOT EXISTS idx_prospect_history_prospect ON public.prospect_status_history(prospect_id, created_at);

-- 3. RLS
ALTER TABLE public.prospects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prospect_status_history ENABLE ROW LEVEL SECURITY;

-- Postgres tidak punya CREATE POLICY IF NOT EXISTS, jadi tiap policy
-- di-drop dulu supaya file ini aman dijalankan berulang kali.
DROP POLICY IF EXISTS "Agent can manage own prospects" ON public.prospects;
DROP POLICY IF EXISTS "Admin can view all prospects" ON public.prospects;
DROP POLICY IF EXISTS "Agent can manage own prospect history" ON public.prospect_status_history;
DROP POLICY IF EXISTS "Admin can view all prospect history" ON public.prospect_status_history;

-- Agent: full CRUD ke prospek milik sendiri
CREATE POLICY "Agent can manage own prospects"
  ON public.prospects FOR ALL
  USING (agent_id = auth.uid())
  WITH CHECK (agent_id = auth.uid());

-- Admin: read-only semua prospek (buat Tab Plan admin & Overview)
CREATE POLICY "Admin can view all prospects"
  ON public.prospects FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

-- History: agent kelola histori buat prospek miliknya sendiri (via subquery)
CREATE POLICY "Agent can manage own prospect history"
  ON public.prospect_status_history FOR ALL
  USING (EXISTS (SELECT 1 FROM public.prospects WHERE prospects.id = prospect_id AND prospects.agent_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.prospects WHERE prospects.id = prospect_id AND prospects.agent_id = auth.uid()));

CREATE POLICY "Admin can view all prospect history"
  ON public.prospect_status_history FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));
