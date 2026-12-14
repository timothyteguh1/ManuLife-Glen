import { supabase } from "@/lib/supabase";

// Terjemahkan pesan error umum dari Supabase Auth ke Bahasa Indonesia yang jelas
function translateAuthError(message: string): string {
  const map: Record<string, string> = {
    "Invalid login credentials": "Email atau password salah.",
    "Email not confirmed": "Email belum dikonfirmasi.",
    "User already registered": "Email sudah terdaftar.",
    "Password should be at least 6 characters": "Password minimal 6 karakter.",
    "New password should be different from the old password.":
      "Password baru harus beda dari password lama.",
    "Auth session missing!": "Link reset ini sudah tidak berlaku atau sudah pernah dipakai.",
    "Token has expired or is invalid": "Kode salah atau sudah tidak berlaku.",
  };
  // Pesan yang tidak ketemu di map (mis. teks rate-limit dari Supabase yang
  // bisa berubah-ubah) tetap ditampilkan apa adanya — lebih baik daripada
  // pesan generik yang menyembunyikan info yang sebenarnya berguna.
  return map[message] || message;
}

// Ambil pesan error tanpa `catch (error: any)` — pola `any` dipakai di
// loginUser/logoutUser (fungsi lama), tapi fungsi baru di file ini tidak
// perlu ikut menambah utangnya.
function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export const loginUser = async (email: string, password: string) => {
  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) throw new Error(translateAuthError(authError.message));
    if (!authData.user) throw new Error("User tidak ditemukan.");

    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", authData.user.id)
      .single();

    // Akun tanpa profil atau yang dinonaktifkan admin tidak boleh masuk —
    // sesi yang baru terbentuk langsung ditutup lagi. (proxy.ts menjaga
    // hal yang sama untuk sesi yang sudah ada.)
    if (profileError || !profileData || profileData.is_active === false) {
      await supabase.auth.signOut();
      throw new Error(
        profileData?.is_active === false
          ? "Akun Anda sudah dinonaktifkan. Hubungi admin agensi."
          : "Akun belum terdaftar di portal. Hubungi admin agensi."
      );
    }

    return { 
      success: true, 
      role: profileData.role 
    };

  } catch (error: any) {
    return { 
      success: false, 
      message: error.message || "Terjadi kesalahan saat login." 
    };
  }
};

export const logoutUser = async () => {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;

    return { success: true };
  } catch (error: any) {
    return {
      success: false,
      message: error.message || "Gagal melakukan logout."
    };
  }
};

// ------------------------------------------------------------
// Minta link reset password dikirim ke email.
//
// Supabase SENGAJA tidak membedakan "email tidak terdaftar" dari sukses
// (perilaku bawaan yang benar, bukan bug) — jadi satu-satunya error yang
// mungkin balik dari sini adalah masalah sistem beneran (rate limit,
// jaringan), BUKAN soal email itu terdaftar atau tidak. Pemanggil (UI)
// tetap harus menampilkan pesan sukses generik yang sama persis baik
// panggilan ini berhasil maupun gagal karena email tidak ada — jangan
// pernah expose ke user apakah suatu email terdaftar di sistem kita.
// ------------------------------------------------------------
export const requestPasswordReset = async (email: string) => {
  try {
    // Tanpa redirectTo: template email "Reset password" di Supabase hanya
    // berisi KODE ({{ .Token }}), tidak ada link — kode diketik di halaman
    // /forgot-password. Halaman /reset-password (alur link lama) sudah
    // dihapus karena tidak pernah terpakai lagi.
    const { error } = await supabase.auth.resetPasswordForEmail(email);

    if (error) throw new Error(translateAuthError(error.message));

    return { success: true };
  } catch (error) {
    return {
      success: false,
      message: errorMessage(error, "Terjadi kesalahan, coba lagi sebentar lagi."),
    };
  }
};

// ------------------------------------------------------------
// Tetapkan password baru dari sesi recovery (dibuat otomatis oleh
// Supabase saat user membuka link dari email reset). Dipisah dari
// changeMyPassword() di profileController.ts — walau panggilan intinya
// sama (updateUser({password})), fungsi ini dipanggil SEBELUM user
// "beneran login" (masih di sesi recovery sementara), jadi secara
// konsep beda dari ganti password lewat halaman profil.
// ------------------------------------------------------------
export const confirmPasswordReset = async (newPassword: string) => {
  try {
    if (newPassword.length < 8) {
      throw new Error("Password baru minimal 8 karakter.");
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(translateAuthError(error.message));

    return { success: true };
  } catch (error) {
    return {
      success: false,
      message: errorMessage(error, "Gagal mengubah password."),
    };
  }
};

// ------------------------------------------------------------
// Verifikasi kode 6-digit yang dikirim ke email (OTP), bikin sesi
// recovery sementara — pengganti klik link. Kode diketik manual sama
// user, jadi nggak bisa "kescan otomatis" sama email security scanner
// kayak link (itu masalah nyata yang bikin fitur ini dipindah dari
// link ke kode).
//
// Dipanggil SEBELUM confirmPasswordReset() — urutannya: verifikasi
// kode dulu (bikin sesi), baru boleh updateUser({password}).
// ------------------------------------------------------------
export const verifyResetOtp = async (email: string, token: string) => {
  try {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "recovery",
    });

    if (error) throw new Error(translateAuthError(error.message));

    return { success: true };
  } catch (error) {
    return {
      success: false,
      message: errorMessage(error, "Kode salah atau sudah tidak berlaku."),
    };
  }
};

// ------------------------------------------------------------
// Login dengan Google. Hanya mengarahkan ke Google — pemeriksaan
// "email ini agent terdaftar atau bukan" dilakukan di server, di
// app/auth/callback/route.ts, bukan di sini (kode klien bisa diakali).
// ------------------------------------------------------------
export const signInWithGoogle = async () => {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/auth/callback` },
  });
  return error
    ? { success: false, message: "Gagal membuka login Google. Coba lagi." }
    : { success: true };
};
