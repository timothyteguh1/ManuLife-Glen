"use client";

import { useMemo, useState } from "react";
import { Check, Eye, EyeOff, Lock, X } from "lucide-react";

// ============================================================
// Input password bergaya pill + ikon — dipakai di seluruh halaman
// auth (login/lupa password/set ulang password). Sengaja BUKAN reuse
// components/ui/password-input.tsx (itu versi dashboard: kotak persegi,
// token warna --primary) — beda gaya visual sepenuhnya dari halaman
// auth yang pakai pill #6771e4. TAPI standar kekuatan password (syarat
// & cara skor) di bawah ini SENGAJA disamakan persis dengan versi
// dashboard itu — cuma tampilannya yang disesuaikan.
// ============================================================

const PASSWORD_REQUIREMENTS = [
  { regex: /.{8,}/, text: "Minimal 8 karakter" },
  { regex: /[0-9]/, text: "Minimal 1 angka" },
  { regex: /[A-Z]/, text: "Minimal 1 huruf kapital" },
] as const;

interface AuthPasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  // Tampilkan indikator kekuatan + checklist syarat — cuma dipasang di
  // field "password BARU" (Sign Up, set password baru). JANGAN di field
  // login (password lama, bukan lagi dibuat) atau field konfirmasi
  // (cuma perlu sama dengan field pertama, checklist yang sama nongol
  // 2x cuma bikin ramai tanpa nambah info).
  showStrength?: boolean;
  // Bingkai merah setelah percobaan gagal (mis. login salah).
  invalid?: boolean;
  autoComplete?: "current-password" | "new-password";
}

export function AuthPasswordInput({
  value,
  onChange,
  placeholder = "Password",
  showStrength = false,
  invalid = false,
  autoComplete,
}: AuthPasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);

  const strength = useMemo(() => {
    const requirements = PASSWORD_REQUIREMENTS.map((req) => ({
      met: req.regex.test(value),
      text: req.text,
    }));
    return { score: requirements.filter((req) => req.met).length, requirements };
  }, [value]);

  return (
    <div className="w-full space-y-2.5">
      <div className="relative flex items-center">
        <Lock className="absolute left-4 w-5 h-5 text-slate-400" />
        <input
          type={isVisible ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          autoComplete={autoComplete ?? (showStrength ? "new-password" : "current-password")}
          aria-invalid={invalid || undefined}
          className={`w-full bg-[#f4f8f7] text-slate-800 rounded-full py-3.5 pl-12 pr-12 focus:outline-none focus:ring-2 focus:ring-[#6771e4] transition-shadow ${
            invalid ? "ring-2 ring-rose-300" : ""
          }`}
        />
        <button
          type="button"
          onClick={() => setIsVisible((v) => !v)}
          aria-label={isVisible ? "Sembunyikan password" : "Tampilkan password"}
          className="absolute right-4 text-slate-400 hover:text-slate-600 transition-colors"
        >
          {isVisible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>

      {showStrength && (
        <div className="px-2">
          <div className="flex gap-1.5 w-full justify-between">
            <span
              className={`h-1.5 rounded-full w-full transition-colors ${strength.score >= 1 ? "bg-red-400" : "bg-slate-200"}`}
            />
            <span
              className={`h-1.5 rounded-full w-full transition-colors ${strength.score >= 2 ? "bg-orange-400" : "bg-slate-200"}`}
            />
            <span
              className={`h-1.5 rounded-full w-full transition-colors ${strength.score >= 3 ? "bg-emerald-500" : "bg-slate-200"}`}
            />
          </div>
          <ul className="mt-2 space-y-1">
            {strength.requirements.map((req, index) => (
              <li key={index} className="flex items-center gap-1.5">
                {req.met ? (
                  <Check size={13} className="text-emerald-500 shrink-0" />
                ) : (
                  <X size={13} className="text-slate-400 shrink-0" />
                )}
                <span className={`text-xs ${req.met ? "text-emerald-600" : "text-slate-500"}`}>{req.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
