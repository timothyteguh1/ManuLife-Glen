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
      .select("role")
      .eq("id", authData.user.id)
      .single();

    if (profileError) throw profileError;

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
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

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
// Dengarkan momen Supabase mengenali link reset dari email sebagai
// valid ("sesi recovery"). Dipakai halaman /reset-password buat
// membedakan: user beneran datang dari link email yang sah (event ini
// kepicu) vs cuma buka URL-nya langsung tanpa token yang valid (event
// ini TIDAK PERNAH kepicu — pemanggil yang bertanggung jawab kasih
// timeout sendiri kalau mau anggap itu "link tidak berlaku").
//
// Sengaja bukan supabase.auth.getSession() biasa — sesi LOGIN NORMAL
// (bukan dari link reset) juga bakal punya session, tapi event
// PASSWORD_RECOVERY spesifik cuma kepicu buat token reset yang sah.
// ------------------------------------------------------------
export const onPasswordRecovery = (callback: () => void) => {
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") callback();
  });
  return () => data.subscription.unsubscribe();
};