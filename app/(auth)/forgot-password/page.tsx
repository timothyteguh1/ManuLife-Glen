"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useAnimate } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import {
  confirmPasswordReset,
  logoutUser,
  requestPasswordReset,
  verifyResetOtp,
} from "@/controllers/authController";
import { AuthPasswordInput } from "@/components/ui/auth-password-input";

// ============================================================
// Lupa Password — 1 halaman, 3 fase berurutan
// ============================================================
// Pakai kode yang DIKETIK MANUAL (bukan link yang diklik) — sengaja
// diganti dari pendekatan link supaya nggak bisa "kescan otomatis"
// sama email security scanner (mis. Gmail), yang bikin token
// sekali-pakainya kepakai duluan sebelum user sempat klik manual.
//
// Verifikasi kode dipisah jadi LANGKAHNYA SENDIRI (bukan digabung
// sekalian sama form password) — standar UX OTP pada umumnya: user
// harus tau kodenya benar DULU sebelum diminta isi sesuatu yang lebih
// sensitif (password baru). Kalau digabung, kode salah ketauannya
// telat (setelah repot ngetik 2 password), dan generalisasinya lebih
// gampang salah.
//
// Panjang kode SENGAJA tidak dibatasi ke angka tertentu (mis. 6) —
// Supabase yang nentuin panjangnya dari sisi dashboard, bukan kita;
// membatasi assumsi panjang di sini pernah nyebabin kode kepotong
// diam-diam dan verifikasi gagal terus padahal kodenya benar.
//
// Visual niru persis palet & pola halaman login (gradient
// #7e73f8→#5a48d8, kartu putih rounded-3xl, input pill dengan ikon)
// — BUKAN token --primary dashboard, biar 1 alur auth ini konsisten.

type Phase = "email" | "verify" | "reset" | "success";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("email");

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [shakeScope, animateShake] = useAnimate();

  // Gagal = pop-up merah + kartu bergetar sebentar (lihat components/ui/toaster.tsx).
  const fail = (title: string, description: string) => {
    toast.error(title, { description, id: "forgot-error", duration: 6000 });
    if (shakeScope.current) {
      animateShake(shakeScope.current, { x: [0, -10, 10, -6, 6, -2, 0] }, { duration: 0.4, ease: "easeOut" });
    }
  };

  // Timer transisi "Kode benar!" → fase reset. Disimpan biar bisa
  // dibatalkan kalau user pencet "Kembali" di tengah jeda itu — tanpa
  // ini, timer yang lagi jalan bisa nimpa balik ke fase "reset" padahal
  // user udah sengaja mundur ke fase lain.
  const verifyTransitionRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setSuccessMsg("");

    const res = await requestPasswordReset(email);
    setIsLoading(false);

    // Sukses ATAU email tidak terdaftar sama-sama lanjut ke fase verify
    // — requestPasswordReset() sengaja tidak pernah expose mana yang
    // mana (lihat komentar di controllers/authController.ts).
    // success:false di sini artinya masalah sistem beneran (rate
    // limit/jaringan), bukan soal email-nya ada atau tidak.
    if (res.success) {
      toast.success("Kode sedang dikirim", {
        description: "Cek inbox dan folder spam email Anda.",
        duration: 7000,
      });
      setPhase("verify");
    } else {
      fail("Kode belum bisa dikirim", res.message || "Terjadi kesalahan, coba lagi sebentar lagi.");
    }
  };

  // Langkah 1: verifikasi kode SENDIRIAN — belum nyentuh password sama
  // sekali. Baru lanjut ke fase "reset" kalau kodenya beneran benar.
  // Sukses ditahan sebentar (tampilin konfirmasi hijau) sebelum pindah
  // fase — biar user tau kodenya BENAR, bukan cuma tiba-tiba ganti
  // form tanpa kabar apa-apa.
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    const res = await verifyResetOtp(email, code.trim());
    setIsLoading(false);

    if (res.success) {
      setSuccessMsg("Kode benar! Lanjut ke langkah berikutnya...");
      verifyTransitionRef.current = setTimeout(() => {
        setSuccessMsg("");
        setPhase("reset");
      }, 900);
    } else {
      // Kode salah/kedaluwarsa → pesan standar; selain itu (mis. batas
      // percobaan Supabase) tampilkan pesan aslinya supaya tidak menyesatkan.
      if (!res.message || res.message.startsWith("Kode salah")) {
        fail("Kode tidak cocok", "Periksa lagi kodenya, atau kembali untuk minta kode baru bila sudah kedaluwarsa.");
      } else {
        fail("Kode belum bisa diperiksa", res.message);
      }
    }
  };

  // Langkah 2: set password baru — kode udah pasti benar duluan (baru
  // bisa nyampe sini kalau handleVerifyCode berhasil).
  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      fail("Password tidak sama", "Ketik ulang password baru yang sama persis di kolom konfirmasi.");
      return;
    }

    setIsLoading(true);
    const res = await confirmPasswordReset(password);
    setIsLoading(false);

    if (!res.success) {
      fail("Password belum diganti", res.message || "Gagal mengubah password.");
      return;
    }

    toast.success("Password berhasil diganti", {
      description: "Silakan masuk dengan password baru Anda.",
      duration: 7000,
    });

    setPhase("success");
    // Tahan sebentar biar pesan sukses sempat kebaca, baru keluar dari
    // sesi recovery-nya dan suruh login ulang pakai password baru.
    setTimeout(async () => {
      await logoutUser();
      router.push("/login");
    }, 1500);
  };

  const handleBack = () => {
    setSuccessMsg("");
    if (verifyTransitionRef.current) {
      clearTimeout(verifyTransitionRef.current);
      verifyTransitionRef.current = null;
    }
    if (phase === "verify") {
      setPhase("email");
    } else if (phase === "reset") {
      // Sengaja balik ke "email", BUKAN ke "verify" — kode yang tadi
      // udah kepakai buat verifikasi (sekali pakai), coba verifikasi
      // ulang pasti gagal. Lebih masuk akal minta kode baru sekalian.
      setCode("");
      setPhase("email");
    } else {
      router.push("/login");
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-[#7e73f8] to-[#5a48d8] p-4 font-sans">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 20, duration: 0.6 }}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden p-8 md:p-12"
      >
        <div ref={shakeScope}>
        {phase !== "success" && (
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#6771e4] transition-colors mb-6"
          >
            <ArrowLeft size={14} />
            {phase === "email" ? "Kembali ke login" : "Kembali"}
          </button>
        )}

        {phase === "email" && (
          <>
            <h1 className="text-3xl font-extrabold text-slate-800 mb-2">Lupa Password</h1>
            <p className="text-sm text-slate-500 mb-8">
              Masukkan email akun kamu, kami kirimkan kode buat bikin password baru.
            </p>

            <form onSubmit={handleRequestCode} className="space-y-4">
              <div className="relative flex items-center">
                <Mail className="absolute left-4 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full bg-[#f4f8f7] text-slate-800 rounded-full py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow"
                />
              </div>

              <motion.button
                whileTap={{ scale: isLoading ? 1 : 0.96 }}
                type="submit"
                disabled={isLoading}
                className="w-full bg-[#6771e4] text-white font-bold rounded-full py-3.5 hover:bg-[#5660d1] transition-colors flex justify-center items-center disabled:opacity-70"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Kirim Kode Reset"}
              </motion.button>
            </form>
          </>
        )}

        {phase === "verify" &&
          (successMsg ? (
            // Konfirmasi sebentar sebelum pindah ke fase password — biar
            // jelas kodenya BENAR, bukan tiba-tiba ganti form tanpa kabar.
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="flex flex-col items-center text-center gap-3 py-8"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
                <CheckCircle2 className="text-emerald-600" size={28} />
              </div>
              <p className="text-sm font-semibold text-emerald-700">{successMsg}</p>
            </motion.div>
          ) : (
            <>
              <h1 className="text-3xl font-extrabold text-slate-800 mb-2">Masukkan Kode</h1>
              <p className="text-sm text-slate-500 mb-8">
                Kalau email <span className="font-semibold text-slate-700">{email}</span> terdaftar,
                kode reset sudah dikirim ke situ. Cek folder spam kalau belum masuk.
              </p>

              <form onSubmit={handleVerifyCode} className="space-y-4">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Input Kode"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  required
                  maxLength={12}
                  className="w-full bg-[#f4f8f7] text-slate-800 text-center text-2xl font-bold tracking-[0.35em] rounded-full py-3.5 px-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow"
                />

                <motion.button
                  whileTap={{ scale: isLoading ? 1 : 0.96 }}
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-[#6771e4] text-white font-bold rounded-full py-3.5 hover:bg-[#5660d1] transition-colors flex justify-center items-center disabled:opacity-70"
                >
                  {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Verifikasi Kode"}
                </motion.button>
              </form>
            </>
          ))}

        {phase === "reset" && (
          <>
            <h1 className="text-3xl font-extrabold text-slate-800 mb-2">Password Baru</h1>
            <p className="text-sm text-slate-500 mb-8">
              Kode terverifikasi. Sekarang masukkan password baru buat akun kamu.
            </p>

            <form onSubmit={handleSetPassword} className="space-y-4">
              <AuthPasswordInput value={password} onChange={setPassword} placeholder="Password Baru" showStrength />
              <AuthPasswordInput
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Konfirmasi Password Baru"
                autoComplete="new-password"
              />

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

        {phase === "success" && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="flex flex-col items-center text-center gap-3 py-4"
          >
            <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
              <CheckCircle2 className="text-emerald-600" size={28} />
            </div>
            <h1 className="text-xl font-extrabold text-slate-800">Password Berhasil Diubah!</h1>
            <p className="text-sm text-slate-500">Mengarahkan ke halaman login...</p>
          </motion.div>
        )}
        </div>
      </motion.div>
    </div>
  );
}
