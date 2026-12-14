import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";

// Plus Jakarta Sans — typeface resmi Pemprov DKI Jakarta, dipilih menggantikan
// Geist (font bawaan create-next-app) karena portal ini merek Indonesia dan
// Geist bikin tampilannya seragam dengan ribuan starter Next.js lain.
//
// `weight` SENGAJA tidak ditulis: Plus Jakarta Sans itu variable font, jadi
// satu file melayani 200-800. Kalau weight dikunci ke daftar tertentu, Next
// malah mengunduh beberapa file statis — lebih berat, dan font-weight di luar
// daftar diam-diam jatuh ke weight terdekat (font-extrabold yang dipakai di
// 9 tempat bakal ikut korban).
const jakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta-sans",
  subsets: ["latin"],
  display: "swap",
});

// Mono tetap Geist Mono — dipakai khusus token placeholder di inspector PDF
// ({{nama_klien}} dst), bukan untuk teks biasa, jadi tidak ikut diganti.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Portal One Vision",
  description:
    "Portal internal keagenan One Vision — pelatihan agen, kalkulator premi, dan proposal nasabah.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      // lang="id" — seluruh isi portal Bahasa Indonesia. Bukan cuma formalitas:
      // ini yang dipakai screen reader buat milih pelafalan, dan browser buat
      // aturan pemenggalan kata.
      lang="id"
      className={`${jakartaSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
