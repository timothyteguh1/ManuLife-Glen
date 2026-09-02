"use client";

import {
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
  ChevronUp,
  Image as ImageIcon,
  Layers,
  Square,
  Table as TableIcon,
  Type,
} from "lucide-react";
import type { PdfElement, PdfElementType } from "@/types";
import { usePointerReorder } from "./use-pointer-reorder";

// ============================================================
// Panel Layer ala Canva
// ============================================================
// Urutan tumpuk elemen = urutan array `page.elements` (index terakhir =
// paling depan/atas, sama dengan urutan render di PdfPageView) — TIDAK
// ada field z-index terpisah, satu sumber kebenaran biar tidak pernah
// bisa nyimpang dari yang benar-benar dirender.
//
// Daftar di panel ditampilkan TERBALIK dari array (elemen paling depan
// muncul PALING ATAS di daftar) supaya sesuai kebiasaan Canva/Figma —
// makanya ada displayIndexes yang memetakan posisi tampilan balik ke
// index asli sebelum reorder dieksekusi.

const ELEMENT_ICON: Record<PdfElementType, typeof Type> = {
  text: Type,
  image: ImageIcon,
  shape: Square,
  table: TableIcon,
};

function elementLabel(element: PdfElement): string {
  switch (element.type) {
    case "text":
      return element.content.trim() || "Teks kosong";
    case "image":
      return element.url ? "Gambar" : "Gambar (belum diisi)";
    case "shape":
      return element.shape === "rect" ? "Kotak" : element.shape === "circle" ? "Lingkaran" : "Garis";
    case "table":
      return element.dataSource === "calculation" ? "Tabel Hasil Kalkulasi" : "Tabel";
  }
}

export type LayerMoveDirection = "up" | "down" | "front" | "back";

interface PdfLayersPanelProps {
  elements: PdfElement[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onMove: (id: string, direction: LayerMoveDirection) => void;
}

export function PdfLayersPanel({
  elements,
  selectedId,
  onSelect,
  onReorder,
  onMove,
}: PdfLayersPanelProps) {
  // displayIndexes[displayPos] = index asli di `elements`.
  const displayIndexes = elements.map((_, i) => i).reverse();
  const selectedRealIndex = selectedId ? elements.findIndex((el) => el.id === selectedId) : -1;

  // usePointerReorder bekerja di ruang "posisi tampilan" (displayPos) —
  // hasil akhirnya diterjemahkan balik ke index ASLI lewat displayIndexes
  // sebelum diteruskan ke onReorder milik pemanggil (pdf-editor.tsx),
  // yang beroperasi di ruang array `elements` yang sebenarnya.
  const {
    setRowRef,
    dragIndex: dragPos,
    overIndex: overPos,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  } = usePointerReorder((fromDisplayPos, toDisplayPos) => {
    onReorder(displayIndexes[fromDisplayPos], displayIndexes[toDisplayPos]);
  });

  return (
    <div className="p-3 border-b border-slate-200">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Layers size={13} /> Layer
        </h4>

        {selectedRealIndex !== -1 && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Ke belakang"
              disabled={selectedRealIndex === 0}
              onClick={() => onMove(selectedId!, "down")}
              className="p-1 rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25 disabled:hover:bg-transparent"
            >
              <ChevronDown size={13} />
            </button>
            <button
              type="button"
              title="Ke depan"
              disabled={selectedRealIndex === elements.length - 1}
              onClick={() => onMove(selectedId!, "up")}
              className="p-1 rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25 disabled:hover:bg-transparent"
            >
              <ChevronUp size={13} />
            </button>
            <button
              type="button"
              title="Paling belakang"
              disabled={selectedRealIndex === 0}
              onClick={() => onMove(selectedId!, "back")}
              className="p-1 rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25 disabled:hover:bg-transparent"
            >
              <ChevronsDown size={13} />
            </button>
            <button
              type="button"
              title="Paling depan"
              disabled={selectedRealIndex === elements.length - 1}
              onClick={() => onMove(selectedId!, "front")}
              className="p-1 rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25 disabled:hover:bg-transparent"
            >
              <ChevronsUp size={13} />
            </button>
          </div>
        )}
      </div>

      {elements.length === 0 ? (
        <p className="text-[11px] text-slate-400">Belum ada elemen di halaman ini.</p>
      ) : (
        <div className="space-y-0.5 max-h-48 overflow-y-auto">
          {displayIndexes.map((realIndex, displayPos) => {
            const element = elements[realIndex];
            const Icon = ELEMENT_ICON[element.type];
            const isSelected = element.id === selectedId;
            const isDropTarget = overPos === displayPos && dragPos !== displayPos;

            return (
              <div
                key={element.id}
                ref={setRowRef(displayPos)}
                onPointerDown={(e) => handlePointerDown(displayPos, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                onClick={() => onSelect(element.id)}
                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-grab active:cursor-grabbing text-xs transition-colors select-none ${
                  isSelected ? "bg-primary/10 text-primary font-semibold" : "text-slate-600 hover:bg-slate-100"
                }`}
                style={{
                  opacity: dragPos === displayPos ? 0.4 : 1,
                  touchAction: "none", // supaya drag di layar sentuh tidak ikut men-scroll daftar
                  boxShadow: isDropTarget ? "0 -2px 0 0 #4F46E5" : undefined,
                  transition: "opacity 120ms var(--ease-out), background-color 120ms var(--ease-out)",
                }}
              >
                <Icon size={13} className="shrink-0" />
                <span className="truncate flex-1">{elementLabel(element)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
