"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { loginUser, signInWithGoogle } from "@/controllers/authController";
import { Mail, Loader2, GraduationCap, Calculator, FileText } from "lucide-react";
import { AuthPasswordInput } from "@/components/ui/auth-password-input";

// ============================================================
// Halaman masuk portal.
// ------------------------------------------------------------
// Dulu komponen ini punya panel "Sign up" geser + tombol login sosial.
// Keduanya PALSU: Sign Up cuma memunculkan alert(), tombol sosial tidak
// punya handler. Akun agent memang dibuat admin (Manajemen Agen), jadi
// pendaftaran mandiri tidak pernah ada di alur bisnisnya — panel itu
// dibuang supaya agent tidak mengisi form yang tidak ke mana-mana.
// Login Google BENERAN (whitelist: hanya email yang sudah didaftarkan
// admin) — pemeriksaannya di app/auth/callback/route.ts. Tombolnya baru
// tampil kalau NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED=true, yaitu setelah
// provider Google diaktifkan di dashboard Supabase. Sebelum itu tombol
// disembunyikan, supaya tidak ada lagi tombol yang tidak berfungsi.
// ============================================================

const GOOGLE_LOGIN_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED === "true";

// Kode alasan dari ?error=... (dikirim proxy.ts & callback Google).
const LOGIN_ERRORS: Record<string, string> = {
  tidak_terdaftar: "Email ini belum terdaftar di portal. Hubungi admin agensi untuk dibuatkan akun.",
  nonaktif: "Akun Anda sudah dinonaktifkan. Hubungi admin agensi.",
  google_batal: "Login Google dibatalkan.",
  google_gagal: "Login Google gagal. Coba lagi atau masuk dengan email & password.",
};

const HIGHLIGHTS = [
  { icon: GraduationCap, text: "Modul pelatihan agen" },
  { icon: Calculator, text: "Kalkulator premi" },
  { icon: FileText, text: "Proposal nasabah siap cetak" },
] as const;

export function AuthSwitch({ errorCode }: { errorCode?: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(
    errorCode ? LOGIN_ERRORS[errorCode] ?? LOGIN_ERRORS.google_gagal : ""
  );

  const handleGoogle = async () => {
    setIsGoogleLoading(true);
    setErrorMsg("");
    const result = await signInWithGoogle();
    // Kalau berhasil, browser sudah pindah ke halaman Google.
    if (!result.success) {
      setErrorMsg(result.message || LOGIN_ERRORS.google_gagal);
      setIsGoogleLoading(false);
    }
  };

  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg("");

    const result = await loginUser(email, password);

    if (result.success) {
      router.push(result.role === "admin" ? "/admin" : "/agent");
    } else {
      setErrorMsg(result.message || "Gagal masuk. Coba lagi.");
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-[#7e73f8] to-[#5a48d8] p-4 font-sans">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row md:min-h-[560px]">
        {/* Panel brand — di mobile jadi header ringkas di atas form. */}
        <div className="relative md:w-1/2 bg-[#6771e4] text-white px-8 py-8 md:p-12 flex flex-col justify-center md:rounded-r-[120px] overflow-hidden">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="size-11 rounded-2xl bg-white text-[#6771e4] font-extrabold text-lg flex items-center justify-center"
            >
              OV
            </span>
            <span className="text-lg font-bold tracking-tight">One Vision</span>
          </div>

          <h2 className="mt-6 md:mt-10 text-2xl md:text-4xl font-bold leading-tight text-balance">
            Portal internal keagenan
          </h2>
          <p className="mt-3 text-white/80 text-sm md:text-base leading-relaxed text-pretty">
            Satu tempat untuk belajar produk, menghitung premi, dan menyiapkan proposal nasabah.
          </p>

          <ul className="mt-8 space-y-3 hidden md:block">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/90">
                <span className="size-8 rounded-xl bg-white/15 flex items-center justify-center">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        {/* Panel form masuk. */}
        <div className="md:w-1/2 py-10 px-8 md:p-12 flex flex-col justify-center items-center">
          <h1 className="text-3xl md:text-4xl font-extrabold text-slate-800">Masuk</h1>
          <p className="mt-2 mb-8 text-sm text-slate-500 text-center">
            Gunakan email & password dari admin agensi.
          </p>

          <form onSubmit={handleLogin} className="w-full max-w-sm space-y-4">
            <div className="relative flex items-center">
              <Mail className="absolute left-4 w-5 h-5 text-slate-400" aria-hidden />
              <input
                type="email"
                autoComplete="email"
                aria-label="Email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-[#f4f8f7] text-slate-800 rounded-full py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow"
              />
            </div>
            <AuthPasswordInput value={password} onChange={setPassword} placeholder="Password" />

            <div className="text-right -mt-2">
              <Link href="/forgot-password" className="text-xs font-medium text-slate-500 hover:text-[#6771e4] transition-colors">
                Lupa password?
              </Link>
            </div>

            {errorMsg && (
              <p role="alert" className="text-red-500 text-xs text-center font-medium px-2">
                {errorMsg}
              </p>
            )}

            <div className="pt-2 flex justify-center">
              <button
                type="submit"
                disabled={isLoading}
                className="w-[60%] min-h-12 bg-[#6771e4] text-white font-bold rounded-full py-3.5 hover:bg-[#5660d1] hover:shadow-lg transition-[background-color,box-shadow] flex justify-center items-center disabled:opacity-70"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "MASUK"}
              </button>
            </div>
          </form>

          {GOOGLE_LOGIN_ENABLED && (
            <div className="w-full max-w-sm mt-6">
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                atau
                <span className="h-px flex-1 bg-slate-200" />
              </div>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={isGoogleLoading}
                className="mt-4 w-full min-h-12 inline-flex items-center justify-center gap-3 rounded-full border border-slate-300 bg-white text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-70"
              >
                {isGoogleLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden>
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                  </svg>
                )}
                Masuk dengan Google
              </button>
            </div>
          )}

          <p className="mt-8 text-xs text-slate-400 text-center text-pretty max-w-xs">
            Belum punya akun? Akun agent dibuat oleh admin — hubungi admin agensi Anda.
          </p>
          <Link href="/kebijakan-privasi" className="mt-3 text-xs text-slate-400 underline underline-offset-2 hover:text-slate-600">
            Kebijakan Privasi
          </Link>
        </div>
      </div>
    </div>
  );
}
