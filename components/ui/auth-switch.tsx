"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { loginUser } from "@/controllers/authController";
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
// Login Google akan dipasang lagi BENERAN (whitelist email terdaftar)
// di Fase 1.5 — lihat PLAN.
// ============================================================

const HIGHLIGHTS = [
  { icon: GraduationCap, text: "Modul pelatihan agen" },
  { icon: Calculator, text: "Kalkulator premi" },
  { icon: FileText, text: "Proposal nasabah siap cetak" },
] as const;

export function AuthSwitch() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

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
          <h1 className="text-3xl md:text-4xl font-extrabold text-gray-800">Masuk</h1>
          <p className="mt-2 mb-8 text-sm text-gray-500 text-center">
            Gunakan email & kata sandi dari admin agensi.
          </p>

          <form onSubmit={handleLogin} className="w-full max-w-sm space-y-4">
            <div className="relative flex items-center">
              <Mail className="absolute left-4 w-5 h-5 text-gray-400" aria-hidden />
              <input
                type="email"
                autoComplete="email"
                aria-label="Email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-[#f4f8f7] text-gray-800 rounded-full py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow"
              />
            </div>
            <AuthPasswordInput value={password} onChange={setPassword} placeholder="Kata sandi" />

            <div className="text-right -mt-2">
              <Link href="/forgot-password" className="text-xs font-medium text-gray-500 hover:text-[#6771e4] transition-colors">
                Lupa kata sandi?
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

          <p className="mt-8 text-xs text-gray-400 text-center text-pretty max-w-xs">
            Belum punya akun? Akun agent dibuat oleh admin — hubungi admin agensi Anda.
          </p>
        </div>
      </div>
    </div>
  );
}
