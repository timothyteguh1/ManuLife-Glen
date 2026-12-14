-- ============================================================
-- MIGRASI: Jadwal reminder email H-1 janji temu (Tab Plan)
-- ============================================================
-- Supabase sendiri yang "mengingatkan" tiap hari: pg_cron menjadwalkan,
-- pg_net memanggil Edge Function lewat HTTP (SQL murni nggak bisa kirim
-- email sendiri, makanya kirim emailnya ada di Edge Function terpisah —
-- lihat supabase/functions/send-appointment-reminders/index.ts).
--
-- STATUS: Edge Function "send-appointment-reminders" sudah di-deploy dan
-- 4 secret SMTP sudah diisi (dikonfirmasi lewat `supabase functions deploy`
-- + `supabase secrets list` + 1x invoke manual sukses, 2026-09-04). Project
-- ref & anon key di bawah sudah diisi nilai project MDLA Portal beneran
-- (zwgyriypbckseavflfjs) -- bukan placeholder lagi, file ini siap dijalankan
-- langsung di SQL Editor.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Idempotent: hapus jadwal lama dulu (kalau ada) sebelum bikin baru,
-- supaya file ini aman dijalankan ulang tanpa duplikat jadwal.
DO $$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id FROM cron.job WHERE jobname = 'appointment-reminders-daily';
  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;
END $$;

-- Jalan tiap hari jam 00:00 UTC = 07:00 WIB
SELECT cron.schedule(
  'appointment-reminders-daily',
  '0 0 * * *',
  $$
  SELECT net.http_post(
    url := 'https://zwgyriypbckseavflfjs.supabase.co/functions/v1/send-appointment-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp3Z3lyaXlwYmNrc2VhdmZsZmpzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc0NDkyMjQsImV4cCI6MjEwMzAyNTIyNH0.PUG07LOjYO8TaVT68yG61JTlLH8OsE1guntc-LT_rN8'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Verifikasi jadwal terdaftar:
-- SELECT * FROM cron.job WHERE jobname = 'appointment-reminders-daily';
