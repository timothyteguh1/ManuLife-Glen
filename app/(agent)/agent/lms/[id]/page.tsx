"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  Loader2,
  PlayCircle,
  FileText,
} from "lucide-react";

import {
  fetchModuleWithProgress,
  updatePdfProgress,
  updateVideoProgress,
} from "@/controllers/agentController";
import type { ModuleWithProgress, Chapter } from "@/types";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export default function LmsReaderPage() {
  const params = useParams();
  const moduleId = params.id as string;

  const [moduleData, setModuleData] = useState<ModuleWithProgress | null>(null);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    const data = await fetchModuleWithProgress(moduleId);
    setModuleData(data);
    setIsLoading(false);
  }, [moduleId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

  // Dipanggil oleh child viewer saat progress berubah, supaya sidebar ter-update tanpa refetch semua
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

  return (
    <div className="p-6 md:p-8 space-y-6 pb-12">
      <div className="flex items-center justify-between">
        <Link
          href="/agent"
          className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft size={16} /> Kembali ke Dashboard
        </Link>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-900/5 text-slate-600">
          Mode Belajar Interaktif
        </span>
      </div>

      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-800">{moduleData.title}</h1>
        <p className="text-sm text-slate-500 mt-1">
          Selesaikan seluruh bab di bawah ini untuk menamatkan modul. Setiap chapter baru dianggap
          selesai setelah dibaca/ditonton sampai akhir.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Viewer */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-[75vh]">
          <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-700 truncate flex items-center gap-2">
              {activeChapter?.type === "video" ? (
                <PlayCircle size={16} className="text-slate-400" />
              ) : (
                <FileText size={16} className="text-slate-400" />
              )}
              Bab {activeChapter?.chapter_id}: {activeChapter?.title}
            </span>
          </div>

          <div className="flex-1 w-full bg-slate-50 flex items-center justify-center">
            {!activeChapter ? (
              <div className="text-sm text-slate-400">Tidak ada materi pada chapter ini.</div>
            ) : activeChapter.type === "pdf" ? (
              <PdfChapterViewer
                key={activeChapter.chapter_id}
                moduleId={moduleId}
                chapter={activeChapter}
                initialLastPage={
                  moduleData.chapterProgress[activeChapter.chapter_id]?.last_page_read || 0
                }
                onProgress={(isCompleted) =>
                  handleProgressUpdate(activeChapter.chapter_id, isCompleted)
                }
              />
            ) : (
              <VideoChapterViewer
                key={activeChapter.chapter_id}
                moduleId={moduleId}
                chapter={activeChapter}
                onProgress={(isCompleted) =>
                  handleProgressUpdate(activeChapter.chapter_id, isCompleted)
                }
              />
            )}
          </div>
        </div>

        {/* Daftar Chapter */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <h3 className="font-bold text-base text-slate-800 border-b border-slate-100 pb-3">
            Daftar Bab Materi
          </h3>

          <div className="space-y-2">
            {chapters.map((chap, idx) => {
              const isActive = activeChapterIndex === idx;
              const progress = moduleData.chapterProgress[chap.chapter_id];
              const isDone = progress?.is_completed || false;

              return (
                <button
                  key={chap.chapter_id}
                  onClick={() => setActiveChapterIndex(idx)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                    isActive
                      ? "bg-slate-900/5 border-slate-300 shadow-sm"
                      : "bg-slate-50/50 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isDone ? (
                      <CheckCircle2 size={20} className="text-emerald-500 shrink-0" />
                    ) : (
                      <Circle size={20} className="text-slate-300 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isActive ? "text-slate-900" : "text-slate-700"
                        }`}
                      >
                        {chap.title}
                      </p>
                      <span className="text-[11px] text-slate-400">
                        {chap.type === "video" ? "Video" : "Dokumen PDF"}
                        {chap.type === "pdf" && progress?.total_pages
                          ? ` · Hal. ${progress.last_page_read}/${progress.total_pages}`
                          : ""}
                        {chap.type === "video"
                          ? ` · ${Math.round(progress?.watch_percentage || 0)}%`
                          : ""}
                      </span>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-slate-300 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// PDF Viewer — track halaman via react-pdf, bukan iframe
// ============================================================
function PdfChapterViewer({
  moduleId,
  chapter,
  initialLastPage,
  onProgress,
}: {
  moduleId: string;
  chapter: Chapter;
  initialLastPage: number;
  onProgress: (isCompleted: boolean) => void;
}) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(Math.max(initialLastPage, 1));
  const savingRef = useRef(false);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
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

  const goPrev = () => setPageNumber((p) => Math.max(1, p - 1));
  const goNext = () => setPageNumber((p) => Math.min(numPages || p, p + 1));

  return (
    <div className="w-full h-full flex flex-col items-center">
      <div className="flex-1 overflow-auto w-full flex justify-center py-4">
        <Document
          file={chapter.url}
          onLoadSuccess={onDocumentLoadSuccess}
          loading={<Loader2 className="w-5 h-5 animate-spin text-slate-400 mt-10" />}
          error={
            <div className="text-sm text-red-500 mt-10">Gagal memuat PDF. Coba refresh halaman.</div>
          }
        >
          <Page pageNumber={pageNumber} width={620} />
        </Document>
      </div>

      <div className="flex items-center gap-4 py-3 border-t border-slate-200 w-full justify-center bg-white">
        <button
          onClick={goPrev}
          disabled={pageNumber <= 1}
          className="p-2 rounded-lg border border-slate-200 disabled:opacity-30 hover:bg-slate-50"
        >
          <ChevronLeft size={18} />
        </button>
        <span className="text-sm font-medium text-slate-600">
          Halaman {pageNumber} {numPages ? `dari ${numPages}` : ""}
        </span>
        <button
          onClick={goNext}
          disabled={!numPages || pageNumber >= numPages}
          className="p-2 rounded-lg border border-slate-200 disabled:opacity-30 hover:bg-slate-50"
        >
          <ChevronRight size={18} />
        </button>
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
  onProgress,
}: {
  moduleId: string;
  chapter: Chapter;
  onProgress: (isCompleted: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSentRef = useRef(0);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !video.duration) return;

    const percentage = (video.currentTime / video.duration) * 100;

    // Kirim update tiap kelipatan 5% biar tidak spam request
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
    <video
      ref={videoRef}
      src={chapter.url}
      controls
      className="w-full h-full max-h-[70vh] bg-black"
      onTimeUpdate={handleTimeUpdate}
      onEnded={handleEnded}
    />
  );
}