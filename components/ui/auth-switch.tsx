"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { loginUser } from "@/controllers/authController";
import { Mail, Lock, User, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export function AuthSwitch() {
  // State untuk mengontrol panel mana yang aktif (true = Sign In, false = Sign Up)
  const [isLogin, setIsLogin] = useState(true);
  
  
  // State Form Sign In
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  
  // State Form Sign Up (Placeholder untuk nanti)
  const [upName, setUpName] = useState("");
  const [upEmail, setUpEmail] = useState("");
  const [upPassword, setUpPassword] = useState("");

  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg("");

    const result = await loginUser(email, password);

    if (result.success) {
      if (result.role === "admin") router.push("/admin");
      else router.push("/agent");
    } else {
      setErrorMsg(result.message!);
      setIsLoading(false);
    }
  };

  const handleSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    // Placeholder - karena kita belum buat fungsi registernya
    alert("Sistem Sign Up Agen sedang dalam tahap integrasi. Silakan login.");
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-[#7e73f8] to-[#5a48d8] p-4 font-sans">
      <div className="relative w-full max-w-4xl h-auto md:h-[600px] bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row">

        {/* =========================================
            PANEL SIGN UP (BERADA DI KIRI)
            ========================================= */}
        {/* Di bawah md, overlay biru yang biasanya jadi tombol ganti
            panel ikut hidden (lihat di bawah) — jadi di mobile, hanya
            SATU panel yang ditampilkan sekaligus (dikontrol isLogin),
            bergeser dari `absolute` ke `relative` supaya kontainer bisa
            menyesuaikan tinggi ke kontennya, bukan terpotong h-[600px]. */}
        <div className={`${!isLogin ? "flex" : "hidden md:flex"} relative md:absolute md:top-0 md:left-0 w-full md:w-1/2 md:h-full py-10 px-8 md:p-12 flex-col justify-center items-center`}>
          <h1 className="text-4xl font-extrabold text-gray-800 mb-8">Sign up</h1>
          
          <form onSubmit={handleSignUp} className="w-full max-w-sm space-y-4">
            <div className="relative flex items-center">
              <User className="absolute left-4 w-5 h-5 text-gray-400" />
              <input type="text" placeholder="Full Name" value={upName} onChange={(e) => setUpName(e.target.value)} required className="w-full bg-[#f4f8f7] text-gray-800 rounded-full py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow" />
            </div>
            <div className="relative flex items-center">
              <Mail className="absolute left-4 w-5 h-5 text-gray-400" />
              <input type="email" placeholder="Email" value={upEmail} onChange={(e) => setUpEmail(e.target.value)} required className="w-full bg-[#f4f8f7] text-gray-800 rounded-full py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow" />
            </div>
            <div className="relative flex items-center">
              <Lock className="absolute left-4 w-5 h-5 text-gray-400" />
              <input type="password" placeholder="Password" value={upPassword} onChange={(e) => setUpPassword(e.target.value)} required className="w-full bg-[#f4f8f7] text-gray-800 rounded-full py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow" />
            </div>
            <div className="pt-2 flex justify-center">
              <button type="submit" className="w-[60%] bg-[#6771e4] text-white font-bold rounded-full py-3.5 hover:bg-[#5660d1] transition-colors">
                SIGN UP
              </button>
            </div>
          </form>

          {/* Pengganti tombol di overlay biru (hidden di mobile) —
              satu-satunya cara pindah panel di layar sempit. */}
          <p className="mt-5 text-xs text-gray-500 md:hidden">
            Sudah punya akun?{" "}
            <button type="button" onClick={() => setIsLogin(true)} className="font-semibold text-[#6771e4] hover:underline">
              Masuk
            </button>
          </p>
        </div>

        {/* =========================================
            PANEL SIGN IN (BERADA DI KANAN)
            ========================================= */}
        <div className={`${isLogin ? "flex" : "hidden md:flex"} relative md:absolute md:top-0 md:right-0 w-full md:w-1/2 md:h-full py-10 px-8 md:p-12 flex-col justify-center items-center`}>
          <h1 className="text-4xl font-extrabold text-gray-800 mb-8">Sign in</h1>
          
          <form onSubmit={handleLogin} className="w-full max-w-sm space-y-4">
            <div className="relative flex items-center">
              <Mail className="absolute left-4 w-5 h-5 text-gray-400" />
              <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full bg-[#f4f8f7] text-gray-800 rounded-full py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow" />
            </div>
            <div className="relative flex items-center">
              <Lock className="absolute left-4 w-5 h-5 text-gray-400" />
              <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full bg-[#f4f8f7] text-gray-800 rounded-full py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow" />
            </div>
            
            {errorMsg && <p className="text-red-500 text-xs text-center font-medium px-2">{errorMsg}</p>}
            
            <div className="pt-2 flex justify-center">
              <button type="submit" disabled={isLoading} className="w-[60%] bg-[#6771e4] text-white font-bold rounded-full py-3.5 hover:bg-[#5660d1] hover:shadow-lg transition-[background-color,box-shadow] flex justify-center items-center disabled:opacity-70">
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "LOGIN"}
              </button>
            </div>
          </form>

          {/* Pengganti tombol di overlay biru (hidden di mobile) —
              satu-satunya cara pindah panel di layar sempit. */}
          <p className="mt-5 text-xs text-gray-500 md:hidden">
            Belum punya akun?{" "}
            <button type="button" onClick={() => setIsLogin(false)} className="font-semibold text-[#6771e4] hover:underline">
              Daftar
            </button>
          </p>

          {/* SOCIAL MEDIA LOGIN (SVG Asli yang Anti-Error) */}
          <div className="mt-8 text-center w-full max-w-sm">
            <p className="text-sm text-gray-500 mb-4">Or sign in with social platforms</p>
            <div className="flex justify-center gap-4">
              <button type="button" className="w-10 h-10 rounded-full border border-gray-300 flex items-center justify-center hover:bg-gray-50 transition-colors">
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
              </button>
              <button type="button" className="w-10 h-10 rounded-full border border-gray-300 flex items-center justify-center hover:bg-blue-50 transition-colors">
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#1877F2"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
              </button>
              <button type="button" className="w-10 h-10 rounded-full border border-gray-300 flex items-center justify-center hover:bg-gray-100 transition-colors">
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="#000000"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
              </button>
              <button type="button" className="w-10 h-10 rounded-full border border-gray-300 flex items-center justify-center hover:bg-blue-50 transition-colors">
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#0A66C2"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
              </button>
            </div>
          </div>
        </div>

        {/* =========================================
            SLIDING OVERLAY (LAPISAN BIRU YANG BERGERAK)
            ========================================= */}
        <motion.div 
          className="absolute top-0 left-0 hidden md:flex w-1/2 h-full bg-[#6771e4] text-white z-20 flex-col items-center justify-center p-12 overflow-hidden shadow-2xl"
          initial={false}
          animate={{
            // Jika isLogin true, biru di KIRI. Jika false, biru geser ke KANAN.
            x: isLogin ? "0%" : "100%", 
            // Melengkungkan sisi yang berlawanan dengan arah geser
            borderRadius: isLogin ? "0px 120px 120px 0px" : "120px 0px 0px 120px"
          }}
          transition={{ type: "spring", stiffness: 60, damping: 15 }}
        >
          <AnimatePresence mode="wait">
            {isLogin ? (
              <motion.div 
                key="signup-text"
                initial={{ opacity: 0, x: -50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 50 }}
                transition={{ duration: 0.3 }}
                className="text-center space-y-6"
              >
                <h2 className="text-4xl font-bold tracking-wide">New here?</h2>
                <p className="text-white/80 text-base leading-relaxed">
                  Join us today and discover a world of possibilities. Create your account in seconds!
                </p>
                <button 
                  onClick={() => setIsLogin(false)}
                  className="mt-4 px-10 py-3 rounded-full border-2 border-white text-white font-bold hover:bg-white hover:text-[#6771e4] transition-colors"
                >
                  SIGN UP
                </button>
              </motion.div>
            ) : (
              <motion.div 
                key="login-text"
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -50 }}
                transition={{ duration: 0.3 }}
                className="text-center space-y-6"
              >
                <h2 className="text-4xl font-bold tracking-wide">One of us?</h2>
                <p className="text-white/80 text-base leading-relaxed">
                  If you already have an account, just sign in. We've missed you!
                </p>
                <button 
                  onClick={() => setIsLogin(true)}
                  className="mt-4 px-10 py-3 rounded-full border-2 border-white text-white font-bold hover:bg-white hover:text-[#6771e4] transition-colors"
                >
                  SIGN IN
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

      </div>
    </div>
  );
}