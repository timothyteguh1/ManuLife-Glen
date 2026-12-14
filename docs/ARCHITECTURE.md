# Arsitektur

## Peran & autentikasi

- Akun **tidak bisa mendaftar sendiri**: "Allow new users to sign up" di Supabase
  dimatikan. Akun agent dibuat admin (server action `registerNewAgent`, memakai
  service role). Trigger database membuat baris `profiles` (role `agent`) untuk
  setiap user auth baru — karena itu pendaftaran publik **jangan dinyalakan lagi**.
- Login: email + password, atau Google (opsional, `NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED`).
  Google memakai **whitelist**: `app/auth/callback/route.ts` hanya menerima email
  yang sudah punya profil aktif; akun Google-only yang tidak terdaftar langsung
  dihapus supaya tidak menyisakan user yatim.
- Lupa password: kode OTP 6 digit lewat email (template Supabase hanya berisi
  `{{ .Token }}`, tanpa link — link bisa "terpakai" oleh pemindai email).
- Akun nonaktif (`profiles.is_active = false`) ditolak di tiga tempat: login,
  `proxy.ts` (sesi yang sedang aktif langsung dikeluarkan), dan callback Google.

## Lapisan keamanan

1. **`proxy.ts`** — tamu diarahkan ke `/login`; agent tidak bisa membuka `/admin`
   dan sebaliknya.
2. **Server action** — setiap action admin memanggil `requireAdmin()`
   (`lib/requireAdmin.ts`) di dalamnya. Server action adalah endpoint publik,
   jadi proxy saja tidak cukup.
3. **RLS Postgres** — data milik agent (prospek, riwayat kalkulasi, progres
   belajar) hanya terbaca oleh pemiliknya; tabel master (produk, tarif COI,
   materi, template PDF) hanya bisa ditulis lewat service role. Agent tidak bisa
   mengubah kolom `role`/`is_active` miliknya sendiri. Lihat `docs/DATABASE.md`.

## Menu & materi

Struktur menu mengikuti blueprint klien (`2026 - MDLA Web.xlsx`) dan sepenuhnya
diatur admin, tanpa ubah kode:

- **Tab admin "Kategori Materi"**: judul & penjelasan 3 menu utama (Pelatihan
  Agen, Alat Penjualan, Alat Perekrutan), serta sub-bagian di dalamnya (tambah,
  ganti nama, urutkan, sembunyikan, hapus bila kosong). Data di tabel
  `content_sections` & `content_categories` (`lib/contentStructure.ts`).
- **Tab admin "Materi Pelatihan"**: unggah materi ke salah satu sub-bagian,
  simpan sebagai **Draft** (hanya admin yang melihat, dijaga RLS) atau
  **Terbitkan**, urutkan materi & bab. Mengganti file sebuah bab mereset progres
  agent di bab itu saja; `chapter_id` tidak berubah saat bab diurutkan ulang.

Yang tetap di kode hanya alamat & ikon ketiga menu utama.

## Kalkulator premi

Rumus per produk dipilih lewat `insurance_products.formula_type`; tarif COI ada di
`coi_rates`, diskon premi di `discount_bands`. Saat ini hanya produk MDLA yang
punya data tarif. Produk lain (FLEXI, MIUHC, MPPS, MCCP, MPDS) menunggu data dari
klien.

## Template PDF & cetak proposal

- Koordinat elemen disimpan dalam piksel A4 @96dpi (794×1123), jadi editor dan
  hasil cetak 1:1 tanpa konversi.
- Satu komponen render (`components/pdf/pdf-page-view.tsx`) dipakai editor
  **dan** halaman cetak — apa yang dilihat admin = apa yang dicetak agent.
- Editor (`components/pdf/pdf-editor.tsx`): undo/redo berbasis riwayat snapshot
  (`coalesceKey` menggabungkan satu gesture jadi satu langkah), pilih banyak,
  garis bantu, edit teks di kanvas, font & transparansi. Simpan = tulis ulang
  seluruh halaman sekaligus; file gambar yang tidak dipakai dibersihkan saat simpan.
- Export: kalkulator menaruh hasil hitung di `sessionStorage`, membuka
  `/agent/proposal/print?template=…`; halaman cetak menolak data yang hilang
  atau tidak cocok dengan template (tidak pernah mencetak angka contoh), menunggu
  gambar & font siap, lalu memanggil `window.print()`.

## Pengingat janji temu

`pg_cron` memanggil Edge Function `send-appointment-reminders` setiap hari untuk
mengirim email H-1 janji temu prospek (`sql/migration_appointment_reminders_cron.sql`).
