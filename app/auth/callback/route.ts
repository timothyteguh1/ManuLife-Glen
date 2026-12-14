import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabaseServer";

// ============================================================
// Callback login Google (OAuth) — WHITELIST
// ============================================================
// Keputusan Toti (14 Des 2026): "yang punya email itu pasti agentnya".
// Login Google hanya diterima kalau akun itu SUDAH dibuat admin lewat
// Manajemen Agen (login email/password). Supabase otomatis menautkan
// identitas Google ke akun yang emailnya sama, jadi agent terdaftar
// cukup klik "Masuk dengan Google" tanpa pendaftaran ulang.
//
// Email Google yang belum terdaftar: Supabase (kalau pendaftaran publik
// masih aktif) sempat membuat user baru + profil otomatis dari trigger.
// User itu dihapus lagi di sini supaya tidak ada akun "nyasar" yang
// tersisa, lalu ditolak dengan pesan yang jelas.

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  const toLogin = (reason: string) => NextResponse.redirect(`${origin}/login?error=${reason}`);

  if (!code) {
    // Pendaftaran publik dimatikan → Supabase menolak email Google yang
    // belum terdaftar SEBELUM akun dibuat, dan mengirim error ke sini.
    const errorCode = searchParams.get("error_code") ?? "";
    const description = (searchParams.get("error_description") ?? "").toLowerCase();
    if (errorCode === "signup_disabled" || description.includes("signup")) {
      return toLogin("tidak_terdaftar");
    }
    // Pengguna membatalkan di layar Google, atau provider menolak.
    return toLogin(searchParams.get("error") ? "google_batal" : "google_gagal");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    // Pendaftaran publik dimatikan + email belum terdaftar → Supabase
    // sendiri sudah menolak di sini. Itu yang paling aman.
    return toLogin("tidak_terdaftar");
  }

  const user = data.user;
  const providers: string[] = Array.isArray(user.app_metadata?.providers)
    ? user.app_metadata.providers
    : typeof user.app_metadata?.provider === "string"
      ? [user.app_metadata.provider]
      : [];

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .single();

  // Akun resmi selalu dibuat admin dengan email+password, jadi pasti punya
  // provider "email". Akun yang HANYA punya Google = baru saja dibuat
  // otomatis oleh login ini → bukan agent terdaftar.
  const createdByAdmin = providers.includes("email");

  if (!createdByAdmin || !profile || profile.is_active === false) {
    await supabase.auth.signOut();
    if (!createdByAdmin) {
      await createSupabaseAdminClient().auth.admin.deleteUser(user.id).catch(() => {});
    }
    return toLogin(profile?.is_active === false && createdByAdmin ? "nonaktif" : "tidak_terdaftar");
  }

  return NextResponse.redirect(`${origin}${profile.role === "admin" ? "/admin" : "/agent"}`);
}
