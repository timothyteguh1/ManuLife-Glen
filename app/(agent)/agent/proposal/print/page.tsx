"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Printer } from "lucide-react";

import { fetchTemplateWithPages } from "@/controllers/pdfTemplateController";
import { PdfPageView } from "@/components/pdf/pdf-page-view";
import { PDF_EXPORT_STORAGE_KEY } from "@/components/pdf/use-pdf-auto-export";
import type { PdfExportContext, PdfTemplatePage } from "@/types";
import "./print.css";

// ============================================================
// Halaman cetak proposal (dibuka agent di tab baru)
// ============================================================
// Merender seluruh halaman template memakai PdfPageView yang sama
// dengan editor admin, lalu memanggil window.print(). Hasil cetaknya
// teks asli (bisa di-select & dicari di PDF), bukan gambar raster.

function ProposalPrintContent() {
  const searchParams = useSearchParams();
  const templateId = searchParams.get("template");

  const [pages, setPages] = useState<PdfTemplatePage[]>([]);
  const [ctx, setCtx] = useState<PdfExportContext | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  // Dialog cetak hanya boleh muncul sekali otomatis; kalau tidak,
  // setiap render ulang akan memunculkannya lagi.
  const hasAutoPrinted = useRef(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!templateId) {
        setError("Template tidak disebutkan di alamat halaman.");
        setIsLoading(false);
        return;
      }

      // Data kalkulasi dititipkan tab pembuka lewat sessionStorage.
      // Kalau TIDAK ADA (URL cetak dibuka di tab baru, dari history atau
      // bookmark), JANGAN mencetak. Dulu template tetap dirender dan tabel
      // hasil diam-diam terisi angka premi contoh yang tampak asli — proposal
      // nasabah bisa keluar dengan angka yang bukan miliknya.
      let payload: PdfExportContext | null = null;
      try {
        const raw = sessionStorage.getItem(PDF_EXPORT_STORAGE_KEY);
        if (raw) payload = JSON.parse(raw) as PdfExportContext;
      } catch {
        payload = null;
      }

      if (!payload || !payload.result) {
        setError(
          "Data kalkulasi tidak ditemukan. Proposal hanya bisa dicetak langsung dari Kalkulator — hitung ulang premi nasabah, lalu tekan Export PDF lagi."
        );
        setIsLoading(false);
        return;
      }

      if (payload.templateId && payload.templateId !== templateId) {
        setError(
          "Data kalkulasi tidak cocok dengan template ini. Silakan export ulang dari Kalkulator."
        );
        setIsLoading(false);
        return;
      }

      const template = await fetchTemplateWithPages(templateId);
      if (cancelled) return;

      if (!template) {
        setError("Template tidak ditemukan atau sudah dihapus.");
        setIsLoading(false);
        return;
      }

      setCtx(payload);
      setPages(template.pages);
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [templateId]);

  // Tunggu semua gambar selesai dimuat sebelum mencetak — kalau tidak,
  // gambar bisa muncul kosong di PDF hasil.
  useEffect(() => {
    if (isLoading || error || pages.length === 0 || hasAutoPrinted.current) return;
    hasAutoPrinted.current = true;

    let cancelled = false;

    const waitForImages = async () => {
      const images = Array.from(document.images);
      await Promise.all(
        images.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                // Gambar gagal dimuat tetap dianggap selesai, supaya satu
                // URL rusak tidak membuat dialog cetak tidak pernah muncul.
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
              })
        )
      );

      // Font pilihan template (mis. Playfair) baru diunduh saat dipakai —
      // tunggu sampai siap, kalau tidak PDF tercetak dengan font cadangan.
      await document.fonts.ready;

      // Beri satu frame supaya layout & font selesai dihitung.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (!cancelled) window.print();
    };

    waitForImages();

    return () => {
      cancelled = true;
    };
  }, [isLoading, error, pages.length]);

  const handleManualPrint = useCallback(() => window.print(), []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        <Loader2 className="animate-spin" size={24} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-sm font-semibold text-slate-800">{error}</p>
        <p className="text-xs text-slate-500">Tutup tab ini lalu coba export ulang.</p>
      </div>
    );
  }

  return (
    <div className="pdf-print-root">
      {/* Bar kontrol layar — otomatis hilang saat mencetak. */}
      <div className="pdf-print-hide flex items-center gap-3 text-white text-xs">
        <span>{pages.length} halaman</span>
        <button
          type="button"
          onClick={handleManualPrint}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-900 font-semibold transition-colors hover:bg-slate-100"
        >
          <Printer size={13} />
          Cetak ulang
        </button>
      </div>

      {pages.map((page) => (
        <div key={page.id} className="pdf-print-page">
          <PdfPageView page={page} ctx={ctx} />
        </div>
      ))}
    </div>
  );
}

export default function ProposalPrintPage() {
  // useSearchParams butuh Suspense boundary di App Router.
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-slate-400">
          <Loader2 className="animate-spin" size={24} />
        </div>
      }
    >
      <ProposalPrintContent />
    </Suspense>
  );
}
