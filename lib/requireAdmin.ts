import { createSupabaseServerClient } from "@/lib/supabaseServer";

// ============================================================
// Penjaga server action khusus admin
// ============================================================
// Server action ("use server") itu endpoint publik: ID-nya terbaca di
// bundle JS yang dikirim ke browser, dan siapa pun bisa memanggilnya
// langsung lewat POST. Next.js sendiri menegaskan: perlakukan server
// action seperti API publik dan periksa hak pemanggil DI DALAM action-nya
// (node_modules/next/dist/docs/01-app/02-guides/authentication.md,
// bagian "Server Actions").
//
// Sebelum file ini ada, semua action di controllers/adminController.ts
// dan controllers/lmsAdminController.ts langsung jalan pakai service role
// key (melewati RLS) tanpa memeriksa siapa pemanggilnya. Yang melindungi
// cuma proxy.ts — satu lapis, dan rapuh: begitu matcher berubah atau ada
// komponen admin yang kepakai di halaman agent, agent bisa menghapus akun.
//
// File ini SENGAJA bukan "use server": kalau iya, requireAdmin sendiri
// akan ikut jadi endpoint yang bisa dipanggil dari luar.

export async function requireAdmin(): Promise<{ userId: string }> {
  // Sesi dari cookie request (anon key) — query profil di bawah tetap
  // tunduk pada RLS milik user itu sendiri.
  const supabase = await createSupabaseServerClient();

  // getClaims() (bukan getSession()) — memverifikasi tanda tangan JWT,
  // jadi isi cookie yang dipalsukan ditolak. Verifikasinya lokal dengan
  // kunci publik ES256 Supabase (tanpa bolak-balik ke server Auth).
  // Status admin & aktif tetap dicek langsung ke tabel profiles di bawah.
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;
  if (error || !user) {
    throw new Error("Sesi login tidak ditemukan. Silakan login ulang.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || profile.role !== "admin" || profile.is_active === false) {
    throw new Error("Akses ditolak: fitur ini khusus admin.");
  }

  return { userId: user.id };
}
