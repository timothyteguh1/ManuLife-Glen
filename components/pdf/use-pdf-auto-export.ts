"use client";

import { useState } from "react";
import { fetchTemplates } from "@/controllers/pdfTemplateController";
import { fetchMyProfile } from "@/controllers/profileController";
import { findTemplateForProduct } from "@/lib/pdfTemplate";
import type { DynamicFormValues, PdfExportContext, PremiCalculatorResult } from "@/types";

// ============================================================
// Hook: export PDF otomatis (TANPA modal pilih template)
// ============================================================
// 1 kalkulasi = 1 template — begitu produk dikaitkan admin ke sebuah
// template, agent tidak perlu memilih apapun lagi. Dipakai dari dua
// tempat: tombol "Export PDF" pada hasil baru, DAN baris "Riwayat
// Perhitungan" (lewat sessionToExportContext() di
// controllers/calculatorController.ts) — keduanya lewat jalur identik.
//
// Data hasil kalkulasi dititipkan lewat sessionStorage, halaman cetak
// dibuka di TAB BARU (bukan window.print() di halaman ini) supaya
// navbar/banner/header sticky tidak ikut tercetak.

export const PDF_EXPORT_STORAGE_KEY = "mdla-pdf-export-payload";

interface ExportContext {
  values: DynamicFormValues;
  result: PremiCalculatorResult;
  productId: string | null;
}

export function usePdfAutoExport() {
  const [isExporting, setIsExporting] = useState(false);

  const exportPdf = async (ctx: ExportContext) => {
    if (isExporting) return; // cegah klik ganda buka banyak tab sekaligus
    setIsExporting(true);

    // PENTING: window.open() di sini HARUS terjadi SEBELUM `await`
    // apapun — begitu ada await duluan, browser menganggap tab baru
    // tidak lagi berasal dari klik user dan memblokirnya sebagai popup.
    // Tab dibuka kosong dulu, lalu diarahkan (lewat .location.href)
    // setelah template ketemu — pola standar untuk kombinasi "proses
    // async dulu, baru tau URL tujuannya" tanpa kena popup blocker.
    const printWindow = window.open("about:blank", "_blank");

    if (!printWindow) {
      alert("Browser memblokir tab baru. Izinkan pop-up untuk situs ini, lalu coba lagi.");
      setIsExporting(false);
      return;
    }

    const [templates, profile] = await Promise.all([fetchTemplates(), fetchMyProfile()]);
    const template = ctx.productId ? findTemplateForProduct(templates, ctx.productId) : null;

    if (!template) {
      printWindow.close();
      alert(
        "Belum ada template PDF untuk produk ini. Hubungi admin untuk membuat template di menu Template PDF."
      );
      setIsExporting(false);
      return;
    }

    const payload: PdfExportContext = {
      values: ctx.values,
      result: ctx.result,
      agentName: profile?.full_name || "",
      templateId: template.id,
    };

    // sessionStorage tab baru otomatis disalin dari tab pembuka (berlaku
    // sejak window.open() dipanggil — about:blank dianggap satu origin
    // dengan pembuatnya), jadi data hasil kalkulasi tetap terbawa walau
    // baru diarahkan belakangan.
    sessionStorage.setItem(PDF_EXPORT_STORAGE_KEY, JSON.stringify(payload));
    printWindow.location.href = `/agent/proposal/print?template=${template.id}`;

    setIsExporting(false);
  };

  return { exportPdf, isExporting };
}
