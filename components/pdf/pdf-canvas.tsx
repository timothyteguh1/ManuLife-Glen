"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PdfElement, PdfTemplatePage } from "@/types";
import { GRID_SIZE, PAGE_HEIGHT, PAGE_WIDTH, snap } from "@/lib/pdfTemplate";
import { PdfPageView } from "./pdf-page-view";

// ============================================================
// Lapisan interaksi di atas PdfPageView
// ============================================================
// Kanvas ini TIDAK menggambar isi elemen — itu tugas PdfPageView.
// Di sini hanya kotak seleksi, handle resize, dan geser/ubah ukuran.
// Dengan begitu apa yang admin lihat di editor = persis hasil cetak.
//
// Catatan penting soal zoom: seluruh delta pointer dibagi `scale`
// sebelum dipakai. Kalau tidak, menggeser elemen saat zoom 50% akan
// terasa dua kali lebih cepat dari gerakan mouse.

// Arah handle resize. Huruf = sisi yang ditarik (north/south/east/west).
type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const HANDLES: { dir: ResizeDir; cursor: string; left: string; top: string }[] = [
  { dir: "nw", cursor: "nwse-resize", left: "0%", top: "0%" },
  { dir: "n", cursor: "ns-resize", left: "50%", top: "0%" },
  { dir: "ne", cursor: "nesw-resize", left: "100%", top: "0%" },
  { dir: "e", cursor: "ew-resize", left: "100%", top: "50%" },
  { dir: "se", cursor: "nwse-resize", left: "100%", top: "100%" },
  { dir: "s", cursor: "ns-resize", left: "50%", top: "100%" },
  { dir: "sw", cursor: "nesw-resize", left: "0%", top: "100%" },
  { dir: "w", cursor: "ew-resize", left: "0%", top: "50%" },
];

const MIN_SIZE = GRID_SIZE * 2;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Batasi kotak agar tetap di dalam halaman & tidak lebih kecil dari
// ukuran minimum. Dipakai setelah geser (bukan setelah resize —
// resize sudah menangani minimum-nya sendiri, lihat resizeBox()).
function clampInsidePage(box: Box): Box {
  const width = Math.min(box.width, PAGE_WIDTH);
  const height = Math.min(box.height, PAGE_HEIGHT);
  return {
    width,
    height,
    x: Math.max(0, Math.min(box.x, PAGE_WIDTH - width)),
    y: Math.max(0, Math.min(box.y, PAGE_HEIGHT - height)),
  };
}

// Hitung kotak baru saat handle ditarik.
// Untuk sisi kiri/atas, posisi DAN ukuran berubah bersamaan — dan saat
// mentok ukuran minimum, tepi yang berlawanan harus tetap diam
// (kalau tidak, elemen akan "merayap" saat ditarik terlalu jauh).
function resizeBox(origin: Box, dir: ResizeDir, dx: number, dy: number): Box {
  let { x, y, width, height } = origin;

  if (dir.includes("e")) {
    width = snap(origin.width + dx);
  }
  if (dir.includes("s")) {
    height = snap(origin.height + dy);
  }
  if (dir.includes("w")) {
    const right = origin.x + origin.width; // tepi kanan harus tetap
    x = snap(origin.x + dx);
    width = right - x;
  }
  if (dir.includes("n")) {
    const bottom = origin.y + origin.height; // tepi bawah harus tetap
    y = snap(origin.y + dy);
    height = bottom - y;
  }

  // Terapkan ukuran minimum tanpa menggeser tepi yang tidak ditarik.
  if (width < MIN_SIZE) {
    if (dir.includes("w")) x = origin.x + origin.width - MIN_SIZE;
    width = MIN_SIZE;
  }
  if (height < MIN_SIZE) {
    if (dir.includes("n")) y = origin.y + origin.height - MIN_SIZE;
    height = MIN_SIZE;
  }

  // Jangan biarkan elemen keluar halaman lewat sisi kiri/atas.
  if (x < 0) {
    width += x; // x negatif → lebar berkurang, tepi kanan tetap
    x = 0;
  }
  if (y < 0) {
    height += y;
    y = 0;
  }
  width = Math.max(MIN_SIZE, Math.min(width, PAGE_WIDTH - x));
  height = Math.max(MIN_SIZE, Math.min(height, PAGE_HEIGHT - y));

  return { x, y, width, height };
}

// Keadaan interaksi yang sedang berlangsung. Disimpan di ref (bukan
// state) supaya gerakan pointer tidak memicu render ulang berlebihan.
interface DragState {
  elementId: string;
  mode: "move" | ResizeDir;
  startClientX: number;
  startClientY: number;
  origin: Box;
  // Sudah lewat ambang batas geser (DRAG_THRESHOLD_PX) atau belum —
  // dipakai buat bedain TAP (nggak pernah true) dari GESER beneran.
  hasMoved: boolean;
  // Nomor unik per gesture. Editor memakainya untuk menggabungkan seluruh
  // gerakan satu kali geser/resize jadi SATU langkah undo.
  gesture: number;
}

// Area sentuh handle resize. 20px cukup untuk mouse, tapi untuk jari
// standar minimum target sentuh adalah 44px (Apple HIG) — di bawah itu
// handle di tablet hampir mustahil dijepret tanpa zoom.
const HANDLE_HIT_FINE = 20;
const HANDLE_HIT_COARSE = 44;

function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse)");
    const update = () => setCoarse(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return coarse;
}

// Di bawah jarak ini (piksel layar, bukan piksel dokumen — jadi konsisten
// di semua level zoom), pointerdown+pointerup dianggap TAP, bukan geser.
// Tanpa ini, sentuhan jari yang natural (selalu ada gerakan kecil biarpun
// niatnya cuma "pilih elemen") langsung dianggap mulai menggeser, DAN di
// HP itu bentrok sama sheet Properti yang coba muncul di saat bersamaan —
// itu penyebab keluhan "flickering, baru kepencet setelah 4x tap".
const DRAG_THRESHOLD_PX = 5;

interface PdfCanvasProps {
  page: PdfTemplatePage;
  scale: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChangeElement: (id: string, box: Box, gesture: number) => void;
  onDeleteElement: (id: string) => void;
  // Edit isi teks langsung di kanvas (klik dua kali / ketuk dua kali).
  onChangeText: (id: string, content: string) => void;
}

// Jeda maksimum antar dua ketukan supaya dianggap "ketuk dua kali".
// Dideteksi sendiri (bukan event dblclick) karena dblclick tidak andal
// di layar sentuh, apalagi dengan touch-action: none.
const DOUBLE_TAP_MS = 350;

export function PdfCanvas({
  page,
  scale,
  selectedId,
  onSelect,
  onChangeElement,
  onDeleteElement,
  onChangeText,
}: PdfCanvasProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);
  // Elemen yang diedit dihapus / dipilih elemen lain = keluar mode edit.
  const editingElement =
    editingId && editingId === selectedId
      ? page.elements.find((el) => el.id === editingId && el.type === "text") ?? null
      : null;
  const dragRef = useRef<DragState | null>(null);
  const gestureCounterRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const isCoarse = useCoarsePointer();
  const handleHit = isCoarse ? HANDLE_HIT_COARSE : HANDLE_HIT_FINE;

  const beginDrag = useCallback(
    (event: React.PointerEvent, element: PdfElement, mode: DragState["mode"]) => {
      // Hentikan penyebaran supaya klik pada handle tidak ikut memicu
      // "geser elemen" milik kotak di bawahnya.
      event.stopPropagation();
      event.preventDefault();

      // Pointer capture: gerakan tetap terlacak walau kursor keluar dari
      // area elemen (atau keluar jendela) — tanpa ini elemen suka
      // "lepas" saat digeser cepat.
      (event.target as HTMLElement).setPointerCapture(event.pointerId);

      dragRef.current = {
        elementId: element.id,
        mode,
        startClientX: event.clientX,
        startClientY: event.clientY,
        origin: {
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
        },
        hasMoved: false,
        gesture: ++gestureCounterRef.current,
      };
      setIsDragging(true);

      // Handle resize cuma pernah muncul kalau elemennya SUDAH terpilih
      // (lihat {isSelected && HANDLES.map...} di bawah) — jadi nggak ada
      // ambiguitas "tap buat pilih vs geser" buat mode ini, aman dipilih
      // langsung. Mode "move" (badan elemen) SENGAJA belum manggil
      // onSelect di sini — ditunda ke handlePointerMove/endDrag, lihat
      // DRAG_THRESHOLD_PX di atas.
      if (mode !== "move") {
        onSelect(element.id);
      }
    },
    [onSelect]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      const screenDx = event.clientX - drag.startClientX;
      const screenDy = event.clientY - drag.startClientY;

      if (!drag.hasMoved) {
        if (Math.hypot(screenDx, screenDy) <= DRAG_THRESHOLD_PX) return; // masih dianggap tap
        drag.hasMoved = true;
        // Baru sekarang commit ke "ini beneran geser" — pilih elemennya
        // SEBELUM posisi berubah, biar kotak seleksi langsung kelihatan.
        onSelect(drag.elementId);
      }

      // Bagi dengan scale: koordinat data selalu dalam ukuran cetak asli,
      // sedangkan pointer bergerak di ruang layar yang sudah di-zoom.
      const dx = screenDx / scale;
      const dy = screenDy / scale;

      const next =
        drag.mode === "move"
          ? clampInsidePage({
              ...drag.origin,
              x: snap(drag.origin.x + dx),
              y: snap(drag.origin.y + dy),
            })
          : resizeBox(drag.origin, drag.mode, dx, dy);

      onChangeElement(drag.elementId, next, drag.gesture);
    },
    [scale, onChangeElement, onSelect]
  );

  const endDrag = useCallback(() => {
    const drag = dragRef.current;
    // Nggak pernah lewat ambang batas geser = TAP murni. Baru DI SINI
    // (pointerup, bukan pointerdown) elemennya dipilih — supaya di HP,
    // sheet Properti yang kebuka nggak "berantem" sama gesture geser
    // yang (ternyata nggak jadi) mau dimulai bareng-bareng.
    if (drag && drag.mode === "move" && !drag.hasMoved) {
      onSelect(drag.elementId);
      const now = performance.now();
      const last = lastTapRef.current;
      if (last && last.id === drag.elementId && now - last.time < DOUBLE_TAP_MS) {
        lastTapRef.current = null;
        const tapped = page.elements.find((el) => el.id === drag.elementId);
        if (tapped?.type === "text") setEditingId(tapped.id);
      } else {
        lastTapRef.current = { id: drag.elementId, time: now };
      }
    }
    dragRef.current = null;
    setIsDragging(false);
  }, [onSelect, page.elements]);

  // Beda dari endDrag: pointercancel bukan tap yang disengaja (mis.
  // browser membatalkan gesture buat scroll), jadi jangan ikut memilih
  // elemen — cuma bersihkan state.
  const cancelDrag = useCallback(() => {
    dragRef.current = null;
    setIsDragging(false);
  }, []);

  // Delete = hapus elemen terpilih, Escape = batal pilih.
  // Diabaikan saat fokus ada di input/textarea supaya tidak menghapus
  // elemen ketika admin sedang mengetik di panel properti.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;

      if (event.key === "Escape") {
        onSelect(null);
        return;
      }
      // Enter pada teks terpilih = mulai edit langsung (seperti Canva/Figma).
      if (event.key === "Enter" && selectedId) {
        const selected = page.elements.find((el) => el.id === selectedId);
        if (selected?.type === "text") {
          event.preventDefault();
          setEditingId(selectedId);
          return;
        }
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        onDeleteElement(selectedId);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId, onSelect, onDeleteElement, page.elements]);

  return (
    <div
      className="relative shadow-border bg-white"
      style={{ width: PAGE_WIDTH * scale, height: PAGE_HEIGHT * scale }}
      // Klik di area kosong halaman = batal pilih.
      onPointerDown={() => onSelect(null)}
    >
      <PdfPageView page={page} scale={scale} preview hiddenElementId={editingElement?.id ?? null} />

      {/* Halaman kosong terlihat seperti kertas putih polos tanpa
          penanda — admin baru bisa mengira halamannya "tidak ada".
          pointer-events-none: murni hint visual, tidak menghalangi klik. */}
      {page.elements.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-slate-300 text-sm font-medium">
            Halaman kosong — pakai tombol &quot;Tambah&quot; di atas
          </span>
        </div>
      )}

      {/* Lapisan interaksi — transparan, hanya kotak & handle. */}
      <div
        className="absolute inset-0"
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={cancelDrag}
      >
        {page.elements.map((element) => {
          const isSelected = element.id === selectedId;
          // Elemen kecil di layar: handle sisi (n/s/e/w) disembunyikan
          // supaya area sentuh 44px tidak saling tumpuk & menutupi badan
          // elemen. Handle sudut tetap ada, jadi tetap bisa di-resize.
          const screenW = element.width * scale;
          const screenH = element.height * scale;
          const visibleHandles = HANDLES.filter(
            (h) =>
              h.dir.length === 2 ||
              ((h.dir === "n" || h.dir === "s") ? screenW >= handleHit * 3 : screenH >= handleHit * 3)
          );
          return (
            <div
              key={element.id}
              onPointerDown={(event) => {
                if (element.id === editingElement?.id) {
                  // Klik di dalam kotak ketik = pindah kursor, bukan geser.
                  event.stopPropagation();
                  return;
                }
                beginDrag(event, element, "move");
              }}
              style={{
                position: "absolute",
                left: element.x * scale,
                top: element.y * scale,
                width: element.width * scale,
                height: element.height * scale,
                cursor: element.id === editingElement?.id ? "text" : isDragging ? "grabbing" : "grab",
                // Tanpa ini, menggeser elemen di layar sentuh akan
                // ikut men-scroll halaman editor.
                touchAction: "none",
                // Outline tipis saat disorot supaya elemen tanpa isi
                // (mis. teks kosong) tetap gampang ditemukan.
                outline: isSelected ? "2px solid #4F46E5" : undefined,
                outlineOffset: 1,
                transition: isDragging ? undefined : "outline-color 120ms var(--ease-out)",
              }}
            >
              {element.id === editingElement?.id && editingElement.type === "text" && (
                // Kotak ketik digambar di ukuran CETAK lalu di-scale, persis
                // seperti PdfPageView — jadi bungkus baris, ukuran huruf &
                // spasi saat mengetik sama dengan hasil akhirnya.
                <textarea
                  autoFocus
                  aria-label="Isi teks"
                  value={editingElement.content}
                  onChange={(event) => onChangeText(editingElement.id, event.target.value)}
                  onFocus={(event) => {
                    const end = event.currentTarget.value.length;
                    event.currentTarget.setSelectionRange(end, end);
                  }}
                  onBlur={() => setEditingId(null)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setEditingId(null);
                    }
                  }}
                  spellCheck={false}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    width: editingElement.width,
                    height: editingElement.height,
                    transform: `scale(${scale})`,
                    transformOrigin: "top left",
                    margin: 0,
                    padding: 0,
                    border: "none",
                    outline: "none",
                    background: "transparent",
                    resize: "none",
                    overflow: "hidden",
                    fontFamily: "inherit",
                    fontSize: editingElement.fontSize,
                    fontWeight: editingElement.fontWeight,
                    fontStyle: editingElement.fontStyle,
                    color: editingElement.color,
                    textAlign: editingElement.align,
                    lineHeight: editingElement.lineHeight,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "break-word",
                    cursor: "text",
                    touchAction: "auto",
                  }}
                />
              )}
              {isSelected &&
                element.id !== editingElement?.id &&
                visibleHandles.map((handle) => (
                  // Pembungkus ini area SENTUH-nya (20px mouse / 44px jari), dot putih
                  // di dalamnya cuma visualnya — dipisah supaya di tablet/HP
                  // handle-nya nggak susah dijepret jari tapi tampilannya
                  // tetap rapi/presisi buat mouse.
                  <div
                    key={handle.dir}
                    onPointerDown={(event) => beginDrag(event, element, handle.dir)}
                    style={{
                      position: "absolute",
                      left: handle.left,
                      top: handle.top,
                      width: handleHit,
                      height: handleHit,
                      marginLeft: -handleHit / 2,
                      marginTop: -handleHit / 2,
                      // Di atas badan elemen lain yang bertumpuk.
                      zIndex: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: handle.cursor,
                      // Handle tidak ikut mengecil saat halaman di-zoom
                      // supaya tetap gampang ditarik.
                      touchAction: "none",
                    }}
                  >
                    <div
                      style={{
                        width: isCoarse ? 14 : 10,
                        height: isCoarse ? 14 : 10,
                        borderRadius: 2,
                        backgroundColor: "#FFFFFF",
                        border: "1.5px solid #4F46E5",
                      }}
                    />
                  </div>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
