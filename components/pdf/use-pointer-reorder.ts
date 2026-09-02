"use client";

import { useCallback, useRef, useState } from "react";

// ============================================================
// Drag-reorder daftar vertikal via Pointer Events
// ============================================================
// SENGAJA tidak pakai HTML5 native drag-and-drop (`draggable`,
// onDragStart/onDragOver/onDrop) — dukungan touch-nya beda-beda per
// browser dan terkenal lemah/tidak konsisten di Safari iOS (iPhone/
// iPad), yang justru dipakai admin. Pointer Events menyatukan mouse,
// trackpad, DAN sentuhan lewat satu API yang sama — pola ini sudah
// terbukti jalan di drag-geser elemen kanvas (pdf-canvas.tsx).
//
// Dipakai bareng oleh PdfPageStrip (reorder halaman) dan
// PdfLayersPanel (reorder layer) — dua daftar vertikal dengan
// kebutuhan drag yang identik, jadi logikanya satu tempat saja.

export function usePointerReorder(onReorder: (fromIndex: number, toIndex: number) => void) {
  const rowRefs = useRef<(HTMLElement | null)[]>([]);
  const dragIndexRef = useRef<number | null>(null); // sumber kebenaran saat pointermove — state React bisa telat 1 tick
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  // Dipasang sebagai ref callback per baris: `ref={setRowRef(index)}`.
  const setRowRef = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      rowRefs.current[index] = el;
    },
    []
  );

  const handlePointerDown = useCallback((index: number, event: React.PointerEvent) => {
    // Jangan mulai drag kalau yang disentuh tombol aksi di dalam baris
    // (mis. hapus/duplikat) — biarkan klik biasa pada tombol itu jalan
    // normal, tidak ke-hijack jadi awal drag.
    if ((event.target as HTMLElement).closest("button")) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    dragIndexRef.current = index;
    setDragIndex(index);
    setOverIndex(index);
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent) => {
    if (dragIndexRef.current === null) return;

    // Baris mana yang paling dekat titik tengahnya dengan posisi
    // pointer sekarang — lebih presisi daripada cuma cek batas
    // atas/bawah, dan jadi kebiasaan umum pola drag-reorder.
    let closestIndex = dragIndexRef.current;
    let closestDistance = Infinity;
    rowRefs.current.forEach((el, index) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      const distance = Math.abs(event.clientY - midY);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });
    setOverIndex(closestIndex);
  }, []);

  const finishDrag = useCallback(
    (commit: boolean) => {
      if (commit && dragIndexRef.current !== null && overIndex !== null && overIndex !== dragIndexRef.current) {
        onReorder(dragIndexRef.current, overIndex);
      }
      dragIndexRef.current = null;
      setDragIndex(null);
      setOverIndex(null);
    },
    [overIndex, onReorder]
  );

  const handlePointerUp = useCallback(() => finishDrag(true), [finishDrag]);
  // Pointer bisa dibatalkan browser di tengah jalan (mis. gestur scroll
  // sistem mengambil alih di layar sentuh) — jangan commit reorder yang
  // belum tentu disengaja.
  const handlePointerCancel = useCallback(() => finishDrag(false), [finishDrag]);

  return {
    setRowRef,
    dragIndex,
    overIndex,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  };
}
