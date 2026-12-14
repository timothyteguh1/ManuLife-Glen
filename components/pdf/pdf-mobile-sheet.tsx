"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

// ============================================================
// Bottom sheet generik — mode HP editor PDF
// ============================================================
// Dipakai buat 2 hal: daftar halaman (PdfPageStrip) & properti elemen
// terpilih (PdfInspector), yang di tablet/desktop tampil sebagai panel
// permanen di samping kanvas, tapi di lebar HP nggak ada tempat buat itu
// — jadi dipindah ke sini, muncul cuma pas dibutuhkan (pola Canva).
//
// Animasi slide-up + backdrop fade ikut token yang sudah ada di project
// (--ease-out sebagai [0.23,1,0.32,1], durasi 200-250ms buat panel kecil
// — persis pola panel menu mobile di components/agent/agent-navbar.tsx),
// bukan animasi baru.

interface PdfMobileSheetProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function PdfMobileSheet({ title, onClose, children }: PdfMobileSheetProps) {
  return (
    <AnimatePresence>
      <motion.div
        key="backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
        onClick={onClose}
        className="fixed inset-0 bg-black/40 z-40"
      />
      <motion.div
        key="sheet"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
        className="fixed inset-x-0 bottom-0 z-50 bg-white rounded-t-2xl shadow-2xl max-h-[75vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 shrink-0">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </motion.div>
    </AnimatePresence>
  );
}
