"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2 } from "lucide-react";
import { confirmPasswordReset, logoutUser, onPasswordRecovery } from "@/controllers/authController";
import { AuthPasswordInput } from "@/components/ui/auth-password-input";

// ============================================================
// Lupa Password — langkah 2: set password baru
// ============================================================
// Diakses dari link di email (bukan navigasi biasa). SENGAJA tidak
// diawasi middleware.ts (lihat catatan di config matcher-nya) — validasi
// "ini beneran link reset yang sah atau bukan" dilakukan di sini,
// dengan mendengarkan event PASSWORD_RECOVERY dari Supabase, bukan
// sekadar "ada sesi aktif" (sesi login normal juga punya sesi, tapi
// bukan dari link reset yang sah).

type PageState = "checking" | "valid" | "invalid" | "success";

// Kalau event PASSWORD_RECOVERY nggak kepicu dalam waktu ini, anggap
// linknya tidak valid (user buka URL ini langsung tanpa token). Cuma
// dipakai kalau Supabase TIDAK kasih tau alasan gagalnya lewat URL —
// kalau ada (lihat getUrlAuthError di bawah), state invalid langsung
// ditentukan tanpa nunggu timeout ini sama sekali.
const RECOVERY_CHECK_TIMEOUT_MS = 4000;

const DEFAULT_INVALID_MESSAGE = "Link reset ini sudah tidak berlaku atau sudah pernah dipakai.";

// Kalau link reset gagal DI SISI SUPABASE (token sudah dipakai/expired),
// Supabase redirect ke halaman ini dengan error di query string DAN/ATAU
// hash fragment (#error=...) — bukan event PASSWORD_RECOVERY yang normal.
// Membaca ini penting: tanpa ini, halaman nunggu 4 detik percuma sebelum
// nampilin pesan generik, padahal Supabase sudah kasih tau alasannya
// dari awal.
function getUrlAuthError(): { code: string; description: string } | null {
  if (typeof window === "undefined") return null;

  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const code = search.get("error_code") || hash.get("error_code") || "";
  const description = search.get("error_description") || hash.get("error_description") || "";

  if (!code && !description) return null;
  return { code, description };
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const [state, setState] = useState<PageState>("checking");
  const [invalidMessage, setInvalidMessage] = useState(DEFAULT_INVALID_MESSAGE);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const urlError = getUrlAuthError();
    if (urlError) {
      // Supabase sendiri yang bilang link ini gagal — event
      // PASSWORD_RECOVERY dipastikan tidak akan pernah kepicu, jadi
      // langsung tampilkan invalid tanpa nunggu timeout.
      if (urlError.code === "otp_expired") {
        setInvalidMessage(
          "Link reset ini sudah tidak berlaku. Penyebab paling umum: email (mis. Gmail) otomatis \"membuka\" link buat pindai keamanan sebelum kamu sempat klik manual — token sekali-pakainya jadi kepakai duluan. Coba minta link baru dan buka dari aplikasi Gmail di HP (biasanya lebih cepat diklik daripada di komputer)."
        );
      }
      setState("invalid");
      return;
    }

    const unsubscribe = onPasswordRecovery(() => setState("valid"));

    const timeout = setTimeout(() => {
      // Functional update: cuma jatuhkan ke "invalid" kalau MASIH
      // "checking" — jangan sampai balapan sama event yang baru saja
      // kepicu tepat sebelum timeout ini jalan.
      setState((current) => (current === "checking" ? "invalid" : current));
    }, RECOVERY_CHECK_TIMEOUT_MS);

    return () => {
      unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (password !== confirmPassword) {
      setErrorMsg("Konfirmasi password tidak sama.");
      return;
    }

    setIsLoading(true);
    const res = await confirmPasswordReset(password);
    setIsLoading(false);

    if (!res.success) {
      setErrorMsg(res.message || "Gagal mengubah password.");
      return;
    }

    setState("success");
    // Tahan sebentar biar pesan sukses sempat kebaca, baru keluar dari
    // sesi recovery-nya dan suruh login ulang pakai password baru —
    // bukan langsung nyelonong ke dashboard.
    setTimeout(async () => {
      await logoutUser();
      router.push("/login");
    }, 1500);
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-[#7e73f8] to-[#5a48d8] p-4 font-sans">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 20, duration: 0.6 }}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden p-8 md:p-12"
      >
        {state === "checking" && (
          <div className="flex flex-col items-center gap-3 py-10">
            <Loader2 className="w-6 h-6 animate-spin text-[#6771e4]" />
            <p className="text-sm text-gray-500">Memeriksa link reset...</p>
          </div>
        )}

        {state === "invalid" && (
          <div className="flex flex-col items-center text-center gap-4 py-4">
            <h1 className="text-xl font-extrabold text-gray-800">Link Tidak Berlaku</h1>
            <p className="text-sm text-gray-500 leading-relaxed">{invalidMessage}</p>
            <Link
              href="/forgot-password"
              className="w-full bg-[#6771e4] text-white font-bold rounded-full py-3.5 hover:bg-[#5660d1] transition-colors flex justify-center items-center"
            >
              Minta Link Baru
            </Link>
          </div>
        )}

        {state === "success" && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="flex flex-col items-center text-center gap-3 py-4"
          >
            <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
              <CheckCircle2 className="text-emerald-600" size={28} />
            </div>
            <h1 className="text-xl font-extrabold text-gray-800">Password Berhasil Diubah!</h1>
            <p className="text-sm text-gray-500">Mengarahkan ke halaman login...</p>
          </motion.div>
        )}

        {state === "valid" && (
          <>
            <h1 className="text-3xl font-extrabold text-gray-800 mb-2">Password Baru</h1>
            <p className="text-sm text-gray-500 mb-8">Masukkan password baru buat akun kamu.</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <AuthPasswordInput value={password} onChange={setPassword} placeholder="Password Baru" showStrength />
              <AuthPasswordInput
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Konfirmasi Password Baru"
              />

              {errorMsg && (
                <p className="text-red-500 text-xs text-center font-medium px-2">{errorMsg}</p>
              )}

              <motion.button
                whileTap={{ scale: isLoading ? 1 : 0.96 }}
                type="submit"
                disabled={isLoading}
                className="w-full bg-[#6771e4] text-white font-bold rounded-full py-3.5 hover:bg-[#5660d1] transition-colors flex justify-center items-center disabled:opacity-70"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Ganti Password"}
              </motion.button>
            </form>
          </>
        )}
      </motion.div>
    </div>
  );
}
