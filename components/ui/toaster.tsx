"use client";

import { Toaster as SonnerToaster } from "sonner";
import { CheckCircle2, XCircle, AlertTriangle, Info, Loader2 } from "lucide-react";

// ============================================================
// Notifikasi pop-up seluruh portal (Sonner).
// ------------------------------------------------------------
// Dipasang SEKALI di app/layout.tsx, jadi tetap hidup saat pindah
// halaman — misalnya "Anda sudah keluar" yang dipicu di dashboard
// masih terlihat setelah browser tiba di /login.
// Pemakaian: import { toast } from "sonner";
//   toast.error("Gagal masuk", { description: "..." })
// Judul = apa yang terjadi (pendek), description = apa yang harus
// dilakukan pengguna. Sonner sudah memakai aria-live, jadi pesan tetap
// dibacakan screen reader walau tidak ada teks error di dalam form.
// ============================================================

const iconWrap = "size-9 shrink-0 rounded-full flex items-center justify-center";

export function Toaster() {
  return (
    <SonnerToaster
      position="top-center"
      offset={20}
      mobileOffset={12}
      gap={10}
      visibleToasts={3}
      closeButton
      icons={{
        success: (
          <span className={`${iconWrap} bg-emerald-100 text-emerald-600`}>
            <CheckCircle2 className="size-5" />
          </span>
        ),
        error: (
          <span className={`${iconWrap} bg-rose-100 text-rose-600`}>
            <XCircle className="size-5" />
          </span>
        ),
        warning: (
          <span className={`${iconWrap} bg-amber-100 text-amber-600`}>
            <AlertTriangle className="size-5" />
          </span>
        ),
        info: (
          <span className={`${iconWrap} bg-indigo-100 text-[#6771e4]`}>
            <Info className="size-5" />
          </span>
        ),
        loading: (
          <span className={`${iconWrap} bg-indigo-100 text-[#6771e4]`}>
            <Loader2 className="size-5 animate-spin" />
          </span>
        ),
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group relative w-full sm:w-[380px] flex items-start gap-3 rounded-2xl bg-white p-4 pr-10 font-sans " +
            "shadow-[0_12px_40px_-8px_rgba(60,50,160,0.35),0_0_0_1px_rgba(15,23,42,0.06)] " +
            "data-[type=error]:border-l-4 data-[type=error]:border-rose-500 " +
            "data-[type=success]:border-l-4 data-[type=success]:border-emerald-500 " +
            "data-[type=warning]:border-l-4 data-[type=warning]:border-amber-500 " +
            "data-[type=info]:border-l-4 data-[type=info]:border-[#6771e4] " +
            "data-[type=loading]:border-l-4 data-[type=loading]:border-[#6771e4]",
          icon: "mt-0.5 !size-9 !m-0",
          content: "flex-1 min-w-0 pt-0.5",
          title: "text-sm font-bold text-slate-900 text-pretty",
          description: "mt-0.5 text-[13px] leading-snug text-slate-500 text-pretty",
          closeButton:
            "!absolute !left-auto !right-2.5 !top-2.5 !translate-x-0 !translate-y-0 size-7 rounded-full !border-0 !bg-transparent " +
            "text-slate-400 hover:!bg-slate-100 hover:text-slate-600 flex items-center justify-center transition-colors",
          actionButton:
            "self-center rounded-full bg-[#6771e4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5660d1]",
        },
      }}
    />
  );
}
