"use client";

import { motion } from "framer-motion";
import { FileDown, Loader2 } from "lucide-react";
import type { DynamicFormValues, PremiCalculatorResult } from "@/types";

// ============================================================
// Tombol "Export PDF" untuk hasil kalkulasi yang baru dihitung
// ============================================================
// Murni pemicu — logika cari template & buka tab cetak ada di
// usePdfAutoExport(), dishare dengan baris "Riwayat Perhitungan" supaya
// kedua jalur (hasil baru & riwayat lama) identik persis. Tidak ada
// modal pilih template — 1 kalkulasi = 1 template, otomatis.

interface PdfExportButtonProps {
  result: PremiCalculatorResult;
  values: DynamicFormValues;
  productId: string;
  isExporting: boolean;
  onExport: (ctx: {
    values: DynamicFormValues;
    result: PremiCalculatorResult;
    productId: string | null;
  }) => void;
}

export function PdfExportButton({
  result,
  values,
  productId,
  isExporting,
  onExport,
}: PdfExportButtonProps) {
  return (
    <motion.button
      whileHover={{ scale: isExporting ? 1 : 1.02 }}
      whileTap={{ scale: isExporting ? 1 : 0.96 }}
      onClick={() => onExport({ values, result, productId })}
      disabled={isExporting}
      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold transition-colors hover:bg-slate-800 disabled:opacity-60 shrink-0"
    >
      {isExporting ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}
      Export PDF
    </motion.button>
  );
}
