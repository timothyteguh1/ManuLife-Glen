# Database (Supabase Postgres)

Project dev: `ov-mdla-portal-dev`. Migrasi di `sql/` dijalankan manual lewat
Supabase SQL Editor; semuanya aman dijalankan ulang (idempotent).

## Tabel

| Tabel | Isi | Siapa yang menulis |
|---|---|---|
| `profiles` | Satu baris per user: `role` (admin/agent), `is_active`, nama, tim, telepon, avatar | Trigger saat user dibuat; agent hanya boleh ubah `full_name, agency_team, phone_number, avatar_url` miliknya |
| `content_sections` | Judul & penjelasan 3 menu materi | Admin (service role) |
| `content_categories` | Sub-bagian menu (nama, urutan, tersembunyi) | Admin (service role) |
| `training_modules` | Materi (judul, bab dalam `media_urls` JSONB, `category` → `content_categories`, urutan, `is_published`) | Admin (service role); agent hanya membaca yang terbit |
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
6. `migration_training_categories.sql` — kolom `category`
7. `migration_content_categories.sql` — tabel menu & sub-bagian, CHECK diganti FK
   (sub-bagian berisi materi tidak bisa dihapus), kolom `is_published` + RLS draft

## Hasil uji isolasi antar-agent (14 Des 2026)

Agent kedua dibuat sementara lalu dihapus. Uji baca lewat API (anon key + token
agent tsb); uji tulis lewat `sql/test_rls_cross_agent.sql`, yang membatalkan
transaksinya sendiri sehingga tidak ada data berubah (diverifikasi: jumlah baris
semua tabel sama sebelum & sesudah).

| Serangan agent B terhadap data agent A | Hasil |
|---|---|
| Baca prospek, riwayat prospek, riwayat kalkulasi, progres, profil | 0 baris ✅ |
| Ubah/hapus prospek, hapus riwayat kalkulasi, ubah progres, ubah profil | 0 baris ✅ |
| Insert prospek / riwayat kalkulasi / riwayat prospek atas nama A | Ditolak RLS ✅ |
| RPC `update_prospect_status_with_history` pada prospek A | Ditolak ("bukan milik Anda") ✅ |
| Ubah/hapus `training_modules`, `insurance_products`, `coi_rates`, `discount_bands`, `pdf_template_pages` | 0 baris ✅ |
| Mengubah `role` dirinya jadi admin | Ditolak (permission denied) ✅ |
