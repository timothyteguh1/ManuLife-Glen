import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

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
// cuma middleware — satu lapis, dan rapuh: begitu matcher berubah atau ada
// komponen admin yang kepakai di halaman agent, agent bisa menghapus akun.
//
// File ini SENGAJA bukan "use server": kalau iya, requireAdmin sendiri
// akan ikut jadi endpoint yang bisa dipanggil dari luar.

export async function requireAdmin(): Promise<{ userId: string }> {
  const cookieStore = await cookies();

  // Klien yang membaca sesi dari cookie request — sesi yang sama yang
  // dibaca middleware.ts. Pakai ANON key (bukan service role) supaya
  // query profil di bawah tetap tunduk pada RLS milik user itu sendiri.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          // Supabase bisa me-refresh token di sini. Di server action
          // menulis cookie diizinkan; dibungkus try supaya pemanggilan
          // dari konteks yang tidak boleh menulis cookie tidak meledak.
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // abaikan — middleware yang akan me-refresh sesi di request berikutnya
          }
        },
      },
    }
  );

  // getUser() (bukan getSession()) — memverifikasi token ke server
  // Supabase, bukan cuma membaca isi cookie yang bisa dipalsukan.
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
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
