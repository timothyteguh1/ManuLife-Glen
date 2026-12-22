'use client';
import React, { useState, useMemo } from 'react';
import { Check, Eye, EyeOff, X } from 'lucide-react';

const PASSWORD_REQUIREMENTS = [
  { regex: /.{8,}/, text: 'Minimal 8 karakter' },
  { regex: /[0-9]/, text: 'Minimal 1 angka' },
  { regex: /[A-Z]/, text: 'Minimal 1 huruf kapital' },
] as const;

interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function PasswordInput({ value, onChange }: PasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);

  const calculateStrength = useMemo(() => {
    const requirements = PASSWORD_REQUIREMENTS.map((req) => ({
      met: req.regex.test(value),
      text: req.text,
    }));
    return {
      score: requirements.filter((req) => req.met).length,
      requirements,
    };
  }, [value]);

  return (
    <div className="w-full space-y-3">
      <div className="relative">
        <input
          type={isVisible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Masukkan kata sandi..."
          // Selalu password BARU (daftar agent / ganti password) — tanpa
          // ini Chrome mengisi password admin yang tersimpan ke sini.
          autoComplete="new-password"
          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary focus:border-transparent transition-colors outline-none pr-10"
        />
        <button
          type="button"
          onClick={() => setIsVisible(!isVisible)}
          aria-label={isVisible ? "Sembunyikan password" : "Tampilkan password"}
          className="absolute inset-y-0 right-0 outline-none flex items-center justify-center w-12 text-slate-400 hover:text-slate-600 transition-colors"
        >
          {isVisible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>

      {/* Indikator Kekuatan Bar */}
      <div className="flex gap-2 w-full justify-between">
        <span className={`h-1.5 rounded-full w-full transition-colors ${calculateStrength.score >= 1 ? 'bg-red-400' : 'bg-slate-200'}`} />
        <span className={`h-1.5 rounded-full w-full transition-colors ${calculateStrength.score >= 2 ? 'bg-orange-400' : 'bg-slate-200'}`} />
        <span className={`h-1.5 rounded-full w-full transition-colors ${calculateStrength.score >= 3 ? 'bg-emerald-500' : 'bg-slate-200'}`} />
      </div>

      <ul className="space-y-1.5 mt-2">
        {calculateStrength.requirements.map((req, index) => (
          <li key={index} className="flex items-center space-x-2">
            {req.met ? <Check size={14} className="text-emerald-500" /> : <X size={14} className="text-slate-400" />}
            <span className={`text-xs ${req.met ? 'text-emerald-600' : 'text-slate-500'}`}>{req.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}