"use client";

import { Copy, Plus, Trash2 } from "lucide-react";
import type { PdfTemplatePage } from "@/types";
import { PAGE_HEIGHT, PAGE_WIDTH } from "@/lib/pdfTemplate";
import { PdfPageView } from "./pdf-page-view";
import { usePointerReorder } from "./use-pointer-reorder";

// ============================================================
// Daftar halaman (sisi kiri editor)
// ============================================================
// Thumbnail memakai PdfPageView yang sama dengan kanvas & hasil cetak,
// jadi pratinjau kecil ini selalu akurat tanpa kode gambar terpisah.
//
// Reorder pakai Pointer Events (usePointerReorder), BUKAN HTML5 native
// drag-and-drop — supaya jalan juga di admin yang desain dari iPad
// (dukungan touch drag native lemah/tidak konsisten di Safari iOS).

// Lebar thumbnail dipatok, tingginya mengikuti rasio A4.
const THUMB_WIDTH = 120;
const THUMB_SCALE = THUMB_WIDTH / PAGE_WIDTH;

interface PdfPageStripProps {
  pages: PdfTemplatePage[];
  activeIndex: number;
  onSelectPage: (index: number) => void;
  onAddPage: () => void;
  onDuplicatePage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onReorderPages: (from: number, to: number) => void;
  // "sidebar" (default): rel kiri permanen 164px di editor tablet/desktop.
  // "sheet": dipakai di dalam PdfMobileSheet (mode HP) — full-width, tanpa
  // lebar/border tetap. Thumbnail-nya sendiri (THUMB_WIDTH) tidak berubah.
  variant?: "sidebar" | "sheet" | "panel";
}

export function PdfPageStrip({
  pages,
  activeIndex,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onReorderPages,
  variant = "sidebar",
}: PdfPageStripProps) {
  const {
    setRowRef,
    dragIndex,
    overIndex,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  } = usePointerReorder(onReorderPages);

  return (
    <aside
      className={
        variant === "sheet"
          ? "w-full bg-white space-y-2"
          : variant === "panel"
            ? "w-full h-full bg-slate-100 overflow-y-auto p-3 space-y-2"
            : "w-[164px] shrink-0 bg-slate-100 border-r border-slate-200 overflow-y-auto p-3 space-y-2"
      }
    >
      {pages.map((page, index) => {
        const isActive = index === activeIndex;
        const isDropTarget = overIndex === index && dragIndex !== index;

        return (
          <div
            key={page.id}
            ref={setRowRef(index)}
            onPointerDown={(e) => handlePointerDown(index, e)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onClick={() => onSelectPage(index)}
            className="group relative cursor-grab active:cursor-grabbing rounded-lg select-none"
            style={{
              opacity: dragIndex === index ? 0.4 : 1,
              touchAction: "none", // supaya drag di layar sentuh tidak ikut men-scroll daftar
              // Garis penanda posisi jatuh saat halaman diseret.
              boxShadow: isDropTarget ? "0 -2px 0 0 #4F46E5" : undefined,
              transition: "opacity 120ms var(--ease-out)",
            }}
          >
            <div
              className="rounded-lg overflow-hidden bg-white"
              style={{
                width: THUMB_WIDTH,
                height: PAGE_HEIGHT * THUMB_SCALE,
                outline: isActive ? "2px solid #4F46E5" : "1px solid #E2E8F0",
                outlineOffset: isActive ? 1 : 0,
                transition: "outline-color 120ms var(--ease-out)",
              }}
            >
              {/* pointer-events-none: thumbnail murni gambar, semua klik
                  ditangani pembungkus di atasnya. */}
              <div className="pointer-events-none">
                <PdfPageView page={page} scale={THUMB_SCALE} preview />
              </div>
            </div>

            <div className="flex items-center justify-between mt-1 px-0.5">
              <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                {index + 1}
                {page.page_type === "calculation_result" && (
                  <span className="ml-1 px-1 py-px rounded bg-amber-100 text-amber-700 text-[9px] font-bold">
                    HASIL
                  </span>
                )}
              </span>

              {/* Di layar sentuh tidak ada hover — tombol selalu tampil dan
                  dibesarkan jadi 44px (standar target jari). Jarak antar
                  tombol diperlebar supaya Duplikat tidak kepencet Hapus. */}
              <div className="flex items-center gap-0.5 pointer-coarse:gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity duration-150">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDuplicatePage(index);
                  }}
                  aria-label="Duplikat halaman"
                  className="p-1 pointer-coarse:size-11 pointer-coarse:inline-flex pointer-coarse:items-center pointer-coarse:justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
                  title="Duplikat halaman"
                >
                  <Copy size={13} />
                </button>
                {/* Halaman terakhir tidak boleh dihapus — template tanpa
                    halaman bikin editor terbuka dalam keadaan kosong. */}
                {pages.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeletePage(index);
                    }}
                    aria-label="Hapus halaman"
                    className="p-1 pointer-coarse:size-11 pointer-coarse:inline-flex pointer-coarse:items-center pointer-coarse:justify-center rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                    title="Hapus halaman"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={onAddPage}
        className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-slate-300 text-slate-500 text-xs font-semibold transition-colors hover:border-primary hover:text-primary"
        style={{ width: THUMB_WIDTH }}
      >
        <Plus size={13} />
        Halaman
      </button>
    </aside>
  );
}
