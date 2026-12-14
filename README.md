# Portal One Vision

Portal internal keagenan One Vision (OV Academy, agensi Manulife): pelatihan agen,
alat penjualan & perekrutan, kalkulator premi dengan proposal PDF, dan pencatatan
aktivitas prospek. Ada dua peran: **admin** (mengelola agen, materi, produk,
template PDF) dan **agent** (belajar, menghitung premi, mencetak proposal).

## Menjalankan di komputer sendiri

1. Node.js 20+.
2. Buat `.env.local` (jangan di-commit):

   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...        # hanya dipakai di server action admin
   NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED=false   # true setelah provider Google disetel
   ```

3. `npm install` lalu `npm run dev` → <http://localhost:3000>.

Perintah lain: `npm run build` (cek build produksi), `npm run lint`.

## Struktur singkat

| Folder | Isi |
|---|---|
| `app/(auth)` | Halaman login & lupa password (kode OTP lewat email) |
| `app/(admin)/admin` | Dashboard admin (satu halaman bertab) |
| `app/(agent)/agent` | Beranda, Pelatihan Agen, Alat Penjualan, Alat Perekrutan, Kalkulator, Aktivitas, pembaca materi, halaman cetak proposal |
| `app/auth/callback` | Penerima login Google (whitelist email terdaftar) |
| `proxy.ts` | Penjaga rute (pengganti `middleware.ts` di Next 16) |
| `controllers/` | Akses data. File `"use server"` = server action, selalu cek peran di dalamnya |
| `components/` | UI per area: `admin/`, `agent/`, `pdf/` (editor template), `calculator/`, `ui/` |
| `lib/` | Logika murni: kalkulasi premi, template PDF, kategori materi, klien Supabase |
| `sql/` | Migrasi database — dijalankan manual di Supabase SQL Editor |
| `supabase/functions/` | Edge Function pengingat janji temu (email H-1) |

Dokumentasi lebih lanjut:

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): alur auth, keamanan, editor PDF, cetak proposal
- [docs/DATABASE.md](docs/DATABASE.md): tabel, kepemilikan data & RLS, urutan migrasi

> Catatan untuk kontributor: ini Next.js 16 — beberapa API berbeda dari versi
> sebelumnya. Baca `node_modules/next/dist/docs/` sebelum mengubah kode (lihat
> `AGENTS.md`).
