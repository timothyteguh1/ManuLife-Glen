import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Kebijakan Privasi — Portal One Vision",
};

// ============================================================
// Halaman publik (tidak dijaga proxy.ts). Dibutuhkan Google untuk
// menerbitkan login Google ("Publish app") dan dirujuk dari halaman login.
// Isinya mengikuti data yang benar-benar disimpan aplikasi — kalau ada
// fitur baru yang menyimpan data pribadi, perbarui halaman ini juga.
// ============================================================

const UPDATED_AT = "14 Desember 2026";

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-10 sm:py-16">
      <article className="mx-auto max-w-2xl rounded-2xl bg-white p-6 sm:p-10 shadow-border space-y-8 text-[15px] leading-relaxed text-slate-700">
        <header className="space-y-2">
          <p className="text-sm font-semibold text-primary">Portal One Vision</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            Kebijakan Privasi
          </h1>
          <p className="text-sm text-slate-500">Terakhir diperbarui {UPDATED_AT}</p>
        </header>

        <p className="text-pretty">
          Portal One Vision adalah portal internal untuk agen One Vision: tempat belajar materi,
          menghitung premi, menyiapkan proposal nasabah, dan mencatat aktivitas. Halaman ini
          menjelaskan data apa yang disimpan portal, untuk apa, dan siapa yang dapat melihatnya.
        </p>

        <Section title="1. Siapa yang memakai portal">
          <p>
            Portal hanya untuk agen dan admin yang akunnya dibuat oleh admin agensi. Tidak ada
            pendaftaran umum. Login Google hanya diterima untuk email yang sudah terdaftar.
          </p>
        </Section>

        <Section title="2. Data yang kami simpan">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Data akun:</strong> nama, email, tim agensi, nomor telepon, dan foto profil
              (jika diisi).
            </li>
            <li>
              <strong>Login Google:</strong> bila Anda masuk dengan Google, kami menerima email,
              nama, dan foto profil Google Anda untuk mencocokkan akun. Kami tidak meminta akses
              ke Gmail, Drive, kontak, atau data Google lainnya.
            </li>
            <li>
              <strong>Data kerja agen:</strong> prospek yang Anda catat (nama calon nasabah, status,
              tanggal janji temu, catatan) dan riwayat perhitungan premi (nama, usia, jenis kelamin,
              uang pertanggungan, dan hasil premi).
            </li>
            <li>
              <strong>Progres pelatihan:</strong> bab materi yang sudah dibaca atau ditonton.
            </li>
          </ul>
        </Section>

        <Section title="3. Untuk apa data dipakai">
          <ul className="list-disc space-y-2 pl-5">
            <li>Masuk ke portal dan menjaga keamanan akun.</li>
            <li>Menampilkan materi pelatihan beserta progres Anda.</li>
            <li>Menghitung premi dan menyusun proposal PDF untuk nasabah.</li>
            <li>Mengirim email pengingat satu hari sebelum janji temu yang Anda catat.</li>
            <li>Membantu admin agensi memantau progres pelatihan dan aktivitas agen.</li>
          </ul>
          <p>Data tidak dijual dan tidak dipakai untuk iklan.</p>
        </Section>

        <Section title="4. Siapa yang dapat melihat data">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Anda sendiri</strong> — prospek, riwayat perhitungan, dan progres Anda tidak
              dapat dilihat oleh agen lain.
            </li>
            <li>
              <strong>Admin agensi</strong> — dapat melihat data akun, progres pelatihan, dan
              aktivitas prospek seluruh agen untuk keperluan pembinaan.
            </li>
            <li>
              <strong>Penyedia layanan teknis</strong> — data disimpan di layanan database
              Supabase, login Google diproses oleh Google, dan portal dijalankan oleh penyedia
              hosting. Mereka memproses data hanya untuk menjalankan portal.
            </li>
          </ul>
        </Section>

        <Section title="5. Cookie">
          <p>
            Portal hanya memakai cookie yang dibutuhkan agar Anda tetap masuk (sesi login). Tidak
            ada cookie pelacak atau iklan.
          </p>
        </Section>

        <Section title="6. Hak Anda">
          <p>
            Anda dapat memperbarui nama, tim, nomor telepon, dan foto profil sendiri di menu profil.
            Untuk meminta perbaikan data lain, penghapusan data, atau penonaktifan akun, hubungi
            admin agensi One Vision.
          </p>
        </Section>

        <Section title="7. Perubahan kebijakan">
          <p>
            Bila portal mulai menyimpan data baru, halaman ini akan diperbarui dan tanggal di atas
            ikut berubah.
          </p>
        </Section>

        <footer className="border-t border-slate-100 pt-6">
          <Link href="/login" className="text-sm font-semibold text-primary hover:underline">
            ← Kembali ke halaman masuk
          </Link>
        </footer>
      </article>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}
