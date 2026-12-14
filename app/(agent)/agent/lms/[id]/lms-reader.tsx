"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { motion, AnimatePresence, PanInfo } from "framer-motion";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  Loader2,
  PlayCircle,
  FileText,
  List,
  X,
  Maximize2,
  Minimize2,
} from "lucide-react";

import {
  fetchModuleWithProgress,
  updatePdfProgress,
  updateVideoProgress,
} from "@/controllers/agentController";
import type { ModuleWithProgress, Chapter } from "@/types";
import { SECTION_HREF, fetchContentStructure, findCategory } from "@/lib/contentStructure";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export default function LmsReader() {
  const params = useParams();
  const moduleId = params.id as string;

  const [moduleData, setModuleData] = useState<ModuleWithProgress | null>(null);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isChapterSheetOpen, setIsChapterSheetOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Alamat tombol Kembali: menu utama tempat sub-bagian materi ini berada.
  const [backHref, setBackHref] = useState("/agent");

  const loadData = useCallback(async () => {
    const [data, structure] = await Promise.all([fetchModuleWithProgress(moduleId), fetchContentStructure()]);
    const found = data ? findCategory(structure, data.category) : null;
    if (found) setBackHref(SECTION_HREF[found.section.key]);
    setModuleData(data);
    setIsLoading(false);
  }, [moduleId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sinkronkan state React dengan event fullscreen browser (misal user tekan Esc)
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-400 gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Memuat materi pembelajaran...
      </div>
    );
  }

  if (!moduleData) {
    return <div className="text-center py-24 text-slate-500">Modul tidak ditemukan.</div>;
  }

  const chapters = moduleData.media_urls || [];
  const activeChapter = chapters[activeChapterIndex];

  const handleProgressUpdate = (chapterId: number, isCompleted: boolean) => {
    setModuleData((prev) => {
      if (!prev) return prev;
      const prevEntry = prev.chapterProgress[chapterId];
      return {
        ...prev,
        chapterProgress: {
          ...prev.chapterProgress,
          [chapterId]: {
            ...(prevEntry as any),
            agent_id: prevEntry?.agent_id || "",
            module_id: moduleId,
            chapter_id: chapterId,
            last_page_read: prevEntry?.last_page_read || 0,
            total_pages: prevEntry?.total_pages ?? null,
            watch_percentage: prevEntry?.watch_percentage || 0,
            is_completed: isCompleted,
            completed_at: isCompleted ? new Date().toISOString() : null,
            updated_at: new Date().toISOString(),
          },
        },
      };
    });
  };

  const goToChapter = (idx: number) => {
    setActiveChapterIndex(idx);
    setIsChapterSheetOpen(false);
  };

  const doneCount = chapters.filter((c) => moduleData.chapterProgress[c.chapter_id]?.is_completed).length;

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-slate-950 flex flex-col"
          : "min-h-screen bg-slate-50"
      }
    >
      {/* Header — disembunyikan sebagian di fullscreen */}
      {!isFullscreen && (
        <div className="sticky top-0 z-20 bg-white/90 backdrop-blur-sm border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <Link
            // Kembali ke menu asal materi (Pelatihan / Alat Penjualan / Alat Perekrutan).
            href={backHref}
            className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft size={16} /> <span className="hidden sm:inline">Kembali</span>
          </Link>
          <h1 className="text-sm font-bold text-slate-800 truncate max-w-[50%] text-center">
            {moduleData.title}
          </h1>
          <span className="text-xs font-medium text-slate-400 shrink-0">
            {doneCount}/{chapters.length} selesai
          </span>
        </div>
      )}

      {/* Area viewer utama */}
      <div className="flex-1 relative overflow-hidden flex flex-col">
        {!activeChapter ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
            Tidak ada materi pada chapter ini.
          </div>
        ) : activeChapter.type === "pdf" ? (
          <PdfChapterViewer
            key={activeChapter.chapter_id}
            moduleId={moduleId}
            chapter={activeChapter}
            initialLastPage={moduleData.chapterProgress[activeChapter.chapter_id]?.last_page_read || 0}
            isFullscreen={isFullscreen}
            onProgress={(isCompleted) => handleProgressUpdate(activeChapter.chapter_id, isCompleted)}
          />
        ) : (
          <VideoChapterViewer
            key={activeChapter.chapter_id}
            moduleId={moduleId}
            chapter={activeChapter}
            isFullscreen={isFullscreen}
            onProgress={(isCompleted) => handleProgressUpdate(activeChapter.chapter_id, isCompleted)}
          />
        )}

        {/* Tombol mengambang: buka daftar bab & fullscreen */}
        <div className="absolute bottom-5 right-4 flex flex-col gap-3 z-30">
          <button
            onClick={toggleFullscreen}
            className={`w-11 h-11 rounded-full shadow-lg flex items-center justify-center transition-colors ${
              isFullscreen
                ? "bg-white/10 text-white hover:bg-white/20 backdrop-blur-sm"
                : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200"
            }`}
            title={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
            aria-label={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
          <button
            onClick={() => setIsChapterSheetOpen(true)}
            className={`w-11 h-11 rounded-full shadow-lg flex items-center justify-center transition-colors ${
              isFullscreen
                ? "bg-white/10 text-white hover:bg-white/20 backdrop-blur-sm"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            }`}
            title="Daftar bab"
            aria-label="Buka daftar bab"
          >
            <List size={18} />
          </button>
        </div>
      </div>

      {/* Bottom sheet: daftar chapter */}
      <ChapterSheet
        isOpen={isChapterSheetOpen}
        onClose={() => setIsChapterSheetOpen(false)}
        chapters={chapters}
        activeChapterIndex={activeChapterIndex}
        chapterProgress={moduleData.chapterProgress}
        onSelect={goToChapter}
        dark={isFullscreen}
      />
    </div>
  );
}

// ============================================================
// Bottom sheet daftar chapter (drawer), dipakai di mobile & desktop
// ============================================================
function ChapterSheet({
  isOpen,
  onClose,
  chapters,
  activeChapterIndex,
  chapterProgress,
  onSelect,
  dark,
}: {
  isOpen: boolean;
  onClose: () => void;
  chapters: Chapter[];
  activeChapterIndex: number;
  chapterProgress: ModuleWithProgress["chapterProgress"];
  onSelect: (idx: number) => void;
  dark: boolean;
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            className="fixed inset-0 bg-black/50 z-40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className={`fixed bottom-0 left-0 right-0 z-50 rounded-t-3xl shadow-2xl max-h-[75vh] flex flex-col
              sm:left-auto sm:right-6 sm:bottom-6 sm:w-[380px] sm:rounded-2xl
              ${dark ? "bg-slate-900 text-white" : "bg-white text-slate-800"}`}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100) onClose();
            }}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/10 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-9 h-1 rounded-full bg-slate-300 sm:hidden" />
              </div>
              <h3 className="font-bold text-sm">Daftar Bab Materi</h3>
              <button
                onClick={onClose}
                aria-label="Tutup daftar bab"
                className={`p-1.5 rounded-full ${dark ? "hover:bg-white/10" : "hover:bg-slate-100"}`}
              >
                <X size={16} />
              </button>
            </div>

            <div className="overflow-y-auto px-4 py-3 space-y-2">
              {chapters.map((chap, idx) => {
                const isActive = activeChapterIndex === idx;
                const progress = chapterProgress[chap.chapter_id];
                const isDone = progress?.is_completed || false;

                return (
                  <button
                    key={chap.chapter_id}
                    onClick={() => onSelect(idx)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                      isActive
                        ? dark
                          ? "bg-white/10 border-white/20"
                          : "bg-slate-900/5 border-slate-300"
                        : dark
                        ? "bg-white/5 border-white/10 hover:border-white/20"
                        : "bg-slate-50/50 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isDone ? (
                        <CheckCircle2 size={20} className="text-emerald-500 shrink-0" />
                      ) : (
                        <Circle size={20} className={`shrink-0 ${dark ? "text-white/30" : "text-slate-300"}`} />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{chap.title}</p>
                        <span className={`text-[11px] ${dark ? "text-white/50" : "text-slate-400"}`}>
                          {chap.type === "video" ? "Video" : "Dokumen PDF"}
                          {chap.type === "pdf" && progress?.total_pages
                            ? ` · Hal. ${progress.last_page_read}/${progress.total_pages}`
                            : ""}
                          {chap.type === "video" ? ` · ${Math.round(progress?.watch_percentage || 0)}%` : ""}
                        </span>
                      </div>
                    </div>
                    <ChevronRight size={16} className={dark ? "text-white/30 shrink-0" : "text-slate-300 shrink-0"} />
                  </button>
                );
              })}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ============================================================
// PDF Viewer — swipe kiri/kanan pindah halaman, track progress
// ============================================================
function PdfChapterViewer({
  moduleId,
  chapter,
  initialLastPage,
  isFullscreen,
  onProgress,
}: {
  moduleId: string;
  chapter: Chapter;
  initialLastPage: number;
  isFullscreen: boolean;
  onProgress: (isCompleted: boolean) => void;
}) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(Math.max(initialLastPage, 1));
  const [pageWidth, setPageWidth] = useState(360);
  const [direction, setDirection] = useState(0); // 1 = maju, -1 = mundur
  const savingRef = useRef(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Hitung lebar halaman PDF secara responsive berdasar ukuran container
  useEffect(() => {
    const updateWidth = () => {
      if (wrapperRef.current) {
        const w = wrapperRef.current.clientWidth;
        setPageWidth(Math.min(w - 32, 720));
      }
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [isFullscreen]);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    // Clamp halaman ke jumlah halaman dokumen yang sebenarnya.
    // Penting saat admin mengganti file chapter dengan PDF yang lebih pendek:
    // progress lama (mis. hal. 7) bisa melebihi dokumen baru (6 halaman)
    // dan menyebabkan error "Invalid page request".
    setPageNumber((p) => Math.min(Math.max(p, 1), numPages));
  };

  const onDocumentLoadError = () => {
    // Dokumen gagal dimuat — kembalikan ke halaman 1 supaya tidak stuck
    setPageNumber(1);
  };

  const persistProgress = useCallback(
    async (page: number, total: number) => {
      if (savingRef.current) return;
      savingRef.current = true;
      const result = await updatePdfProgress(moduleId, chapter.chapter_id, page, total);
      savingRef.current = false;
      if (result.success) onProgress(result.isCompleted);
    },
    [moduleId, chapter.chapter_id, onProgress]
  );

  useEffect(() => {
    if (numPages) persistProgress(pageNumber, numPages);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageNumber, numPages]);

  const goPrev = useCallback(() => {
    setDirection(-1);
    setPageNumber((p) => Math.max(1, p - 1));
  }, []);

  const goNext = useCallback(() => {
    setDirection(1);
    setPageNumber((p) => Math.min(numPages || p, p + 1));
  }, [numPages]);

  const handleDragEnd = (_: any, info: PanInfo) => {
    const swipeThreshold = 60;
    if (info.offset.x < -swipeThreshold) {
      goNext();
    } else if (info.offset.x > swipeThreshold) {
      goPrev();
    }
  };

  const variants = {
    enter: (dir: number) => ({ x: dir > 0 ? 300 : -300, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir > 0 ? -300 : 300, opacity: 0 }),
  };

  return (
    <div
      ref={wrapperRef}
      className={`flex-1 flex flex-col items-center overflow-hidden relative select-none ${
        isFullscreen ? "bg-slate-950" : "bg-slate-100"
      }`}
    >
      <div className="flex-1 w-full flex items-center justify-center overflow-hidden relative">
        <AnimatePresence initial={false} custom={direction} mode="wait">
          <motion.div
            key={pageNumber}
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.25, ease: [0.77, 0, 0.175, 1] }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.6}
            onDragEnd={handleDragEnd}
            className="flex items-center justify-center touch-pan-y"
          >
            <Document
              file={chapter.url}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={onDocumentLoadError}
              loading={<Loader2 className="w-5 h-5 animate-spin text-slate-400" />}
              error={
                <div className="text-sm text-red-400 px-6 text-center">
                  Gagal memuat PDF. Coba refresh halaman.
                </div>
              }
            >
              {/* Hanya render Page setelah jumlah halaman diketahui dan
                  pageNumber sudah valid — mencegah "Invalid page request". */}
              {numPages !== null && pageNumber >= 1 && pageNumber <= numPages && (
              <Page
                pageNumber={pageNumber}
                width={pageWidth}
                renderAnnotationLayer={false}
                renderTextLayer={false}
              />
              )}
            </Document>
          </motion.div>
        </AnimatePresence>

        {/* Tombol panah — tetap ada untuk desktop / aksesibilitas */}
        <button
          onClick={goPrev}
          disabled={pageNumber <= 1}
          aria-label="Halaman sebelumnya"
          className={`hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full items-center justify-center disabled:opacity-0 transition-opacity ${
            isFullscreen ? "bg-white/10 text-white hover:bg-white/20" : "bg-white shadow-md text-slate-600 hover:bg-slate-50"
          }`}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          onClick={goNext}
          disabled={!numPages || pageNumber >= numPages}
          aria-label="Halaman berikutnya"
          className={`hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full items-center justify-center disabled:opacity-0 transition-opacity ${
            isFullscreen ? "bg-white/10 text-white hover:bg-white/20" : "bg-white shadow-md text-slate-600 hover:bg-slate-50"
          }`}
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div
        className={`flex items-center gap-2 py-3 px-4 shrink-0 text-sm font-medium ${
          isFullscreen ? "text-white/70" : "text-slate-500"
        }`}
      >
        <span className="tabular-nums">
          Halaman {pageNumber} {numPages ? `dari ${numPages}` : ""}
        </span>
        <span className={isFullscreen ? "text-white/30" : "text-slate-300"}>·</span>
        <span className="text-xs">Geser untuk pindah halaman</span>
      </div>
    </div>
  );
}

// ============================================================
// Video Viewer — track persentase tontonan tertinggi
// ============================================================
function VideoChapterViewer({
  moduleId,
  chapter,
  isFullscreen,
  onProgress,
}: {
  moduleId: string;
  chapter: Chapter;
  isFullscreen: boolean;
  onProgress: (isCompleted: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSentRef = useRef(0);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !video.duration) return;

    const percentage = (video.currentTime / video.duration) * 100;

    if (percentage - lastSentRef.current >= 5 || percentage >= 99) {
      lastSentRef.current = percentage;
      updateVideoProgress(moduleId, chapter.chapter_id, percentage).then((result) => {
        if (result.success) onProgress(result.isCompleted);
      });
    }
  };

  const handleEnded = () => {
    updateVideoProgress(moduleId, chapter.chapter_id, 100).then((result) => {
      if (result.success) onProgress(result.isCompleted);
    });
  };

  return (
    <div className={`flex-1 flex items-center justify-center ${isFullscreen ? "bg-black" : "bg-slate-950"}`}>
      <video
        ref={videoRef}
        src={chapter.url}
        controls
        className="w-full h-full max-h-full"
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
      />
    </div>
  );
}