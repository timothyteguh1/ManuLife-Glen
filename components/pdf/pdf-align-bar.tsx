"use client";

import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
} from "lucide-react";
import type { PdfElement } from "@/types";
import { PAGE_HEIGHT, PAGE_WIDTH } from "@/lib/pdfTemplate";

// ============================================================
// Rata & sebar elemen
// ============================================================
// Satu elemen: dirata terhadap HALAMAN (mis. "tengahkan judul").
// Dua elemen atau lebih: dirata terhadap kotak gabungan seleksinya.
// Sebar (jarak sama rata) butuh minimal 3 elemen.

export type AlignAction = "left" | "centerX" | "right" | "top" | "centerY" | "bottom";
export type DistributeAxis = "x" | "y";

type BoxPatch = { id: string; patch: Partial<Pick<PdfElement, "x" | "y">> };

export function computeAlign(elements: PdfElement[], action: AlignAction): BoxPatch[] {
  if (elements.length === 0) return [];
  const frame =
    elements.length === 1
      ? { left: 0, top: 0, right: PAGE_WIDTH, bottom: PAGE_HEIGHT }
      : {
          left: Math.min(...elements.map((el) => el.x)),
          top: Math.min(...elements.map((el) => el.y)),
          right: Math.max(...elements.map((el) => el.x + el.width)),
          bottom: Math.max(...elements.map((el) => el.y + el.height)),
        };
  return elements
    .map((el): BoxPatch => {
      switch (action) {
        case "left":
          return { id: el.id, patch: { x: frame.left } };
        case "centerX":
          return { id: el.id, patch: { x: Math.round((frame.left + frame.right - el.width) / 2) } };
        case "right":
          return { id: el.id, patch: { x: frame.right - el.width } };
        case "top":
          return { id: el.id, patch: { y: frame.top } };
        case "centerY":
          return { id: el.id, patch: { y: Math.round((frame.top + frame.bottom - el.height) / 2) } };
        case "bottom":
          return { id: el.id, patch: { y: frame.bottom - el.height } };
      }
    })
    .filter(({ id, patch }) => {
      const el = elements.find((item) => item.id === id)!;
      return (patch.x ?? el.x) !== el.x || (patch.y ?? el.y) !== el.y;
    });
}

// Jarak antar elemen dibuat sama; elemen paling ujung tidak bergerak.
export function computeDistribute(elements: PdfElement[], axis: DistributeAxis): BoxPatch[] {
  if (elements.length < 3) return [];
  const pos = axis === "x" ? "x" : "y";
  const size = axis === "x" ? "width" : "height";
  const sorted = [...elements].sort((a, b) => a[pos] + a[size] / 2 - (b[pos] + b[size] / 2));
  const start = sorted[0][pos];
  const end = Math.max(...sorted.map((el) => el[pos] + el[size]));
  const totalSize = sorted.reduce((sum, el) => sum + el[size], 0);
  const gap = (end - start - totalSize) / (sorted.length - 1);
  let cursor = start;
  const patches: BoxPatch[] = [];
  for (const el of sorted) {
    const target = Math.round(cursor);
    if (target !== el[pos]) patches.push({ id: el.id, patch: { [pos]: target } });
    cursor += el[size] + gap;
  }
  return patches;
}

const ALIGN_BUTTONS: { action: AlignAction; label: string; icon: typeof AlignStartVertical }[] = [
  { action: "left", label: "Rata kiri", icon: AlignStartVertical },
  { action: "centerX", label: "Rata tengah (horizontal)", icon: AlignCenterVertical },
  { action: "right", label: "Rata kanan", icon: AlignEndVertical },
  { action: "top", label: "Rata atas", icon: AlignStartHorizontal },
  { action: "centerY", label: "Rata tengah (vertikal)", icon: AlignCenterHorizontal },
  { action: "bottom", label: "Rata bawah", icon: AlignEndHorizontal },
];

const buttonClass =
  "size-8 pointer-coarse:size-11 inline-flex items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-600";

export function PdfAlignBar({
  count,
  onAlign,
  onDistribute,
}: {
  count: number;
  onAlign: (action: AlignAction) => void;
  onDistribute: (axis: DistributeAxis) => void;
}) {
  const scope = count === 1 ? " ke halaman" : "";
  return (
    <div>
      <span className="text-[11px] font-semibold text-slate-500 block mb-1">
        {count === 1 ? "Posisikan di halaman" : "Rata & sebar"}
      </span>
      <div className="flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
        {ALIGN_BUTTONS.map(({ action, label, icon: Icon }) => (
          <button
            key={action}
            type="button"
            onClick={() => onAlign(action)}
            aria-label={label + scope}
            title={label + scope}
            className={buttonClass}
          >
            <Icon size={15} />
          </button>
        ))}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => onDistribute("x")}
              disabled={count < 3}
              aria-label="Sebar horizontal"
              title={count < 3 ? "Pilih minimal 3 elemen untuk menyebar" : "Sebar horizontal (jarak sama)"}
              className={buttonClass}
            >
              <AlignHorizontalDistributeCenter size={15} />
            </button>
            <button
              type="button"
              onClick={() => onDistribute("y")}
              disabled={count < 3}
              aria-label="Sebar vertikal"
              title={count < 3 ? "Pilih minimal 3 elemen untuk menyebar" : "Sebar vertikal (jarak sama)"}
              className={buttonClass}
            >
              <AlignVerticalDistributeCenter size={15} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
