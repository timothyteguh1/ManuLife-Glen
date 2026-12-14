# Database (Supabase Postgres)

Project dev: `ov-mdla-portal-dev`. Migrasi di `sql/` dijalankan manual lewat
Supabase SQL Editor; semuanya aman dijalankan ulang (idempotent).

## Tabel

| Tabel | Isi | Siapa yang menulis |
|---|---|---|
| `profiles` | Satu baris per user: `role` (admin/agent), `is_active`, nama, tim, telepon, avatar | Trigger saat user dibuat; agent hanya boleh ubah `full_name, agency_team, phone_number, avatar_url` miliknya |
| `training_modules` | Materi (judul, bab dalam `media_urls` JSONB, `category`, urutan) | Admin (service role) |
| `agent_progress` | Progres baca/tonton per agent per bab | Agent pemilik |
| `insurance_products` | Produk kalkulator + skema form + `formula_type` | Admin |
| `coi_rates` | Tarif COI per produk/plan/usia/jenis kelamin | Admin |
| `discount_bands` | Band diskon premi | Admin |
| `calculation_history` | Riwayat hitung premi agent | Agent pemilik |
| `prospects` | Prospek / aktivitas agent | Agent pemilik (lewat RPC) |
| `prospect_status_history` | Riwayat perubahan status prospek | Agent pemilik (lewat RPC) |
| `pdf_templates`, `pdf_template_pages` | Template proposal & halamannya (elemen dalam JSONB) | Admin |

Storage bucket: `lms-materials` (materi), `pdf-assets` (gambar template),
`avatars` (foto profil).

## Urutan migrasi

1. `migration_prospects.sql`
2. `migration_prospects_rpc_and_rls_lock.sql` — RPC `create_prospect_with_history`,
   `update_prospect_status_with_history` (SECURITY INVOKER, tunduk RLS)
3. `migration_appointment_reminders_cron.sql`
4. `migration_pdf_templates.sql`
5. `migration_profiles_rls.sql` — cabut UPDATE se-tabel dari `authenticated`, beri
   UPDATE per kolom yang aman saja. (Catatan: REVOKE per kolom **tidak berlaku**
   selama hak UPDATE se-tabel masih ada.)
6. `migration_training_categories.sql` — kolom `category` + CHECK

## Hasil uji isolasi antar-agent (14 Des 2026)

Dengan akun agent kedua (dibuat sementara), memakai anon key + token agent tsb:

| Uji | Hasil |
|---|---|
| Baca `prospects`, `prospect_status_history`, `calculation_history`, `agent_progress` milik agent lain | 0 baris ✅ |
| Baca profil agent lain | kosong ✅ |
| Agent mengubah `role` dirinya jadi admin | 403 ✅ (diuji 14 Des, setelah fix profiles) |
