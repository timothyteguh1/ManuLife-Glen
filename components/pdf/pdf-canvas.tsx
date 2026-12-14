"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PdfElement, PdfTemplatePage } from "@/types";
import { GRID_SIZE, PAGE_HEIGHT, PAGE_WIDTH, pdfFontCss, snap } from "@/lib/pdfTemplate";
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
  mode: "move" | ResizeDir;
  startClientX: number;
  startClientY: number;
  // Elemen yang ditekan (dipakai untuk logika tap/pilih).
  pressedId: string;
  // Semua elemen yang ikut bergerak + posisi awalnya. Satu elemen untuk
  // resize; satu atau lebih untuk geser (geser grup).
  origins: Record<string, Box>;
  // Shift/Cmd/Ctrl ditekan, atau mode "Pilih banyak" aktif: tap =
  // tambah/kurangi dari seleksi, bukan ganti seleksi.
  additive: boolean;
  // Sudah lewat ambang batas geser (DRAG_THRESHOLD_PX) atau belum —
  // dipakai buat bedain TAP (nggak pernah true) dari GESER beneran.
  hasMoved: boolean;
  // Nomor unik per gesture. Editor memakainya untuk menggabungkan seluruh
  // gerakan satu kali geser/resize jadi SATU langkah undo.
  gesture: number;
}

// Kotak seleksi (tarik di area kosong halaman), dalam koordinat halaman.
interface MarqueeState {
  startX: number;
  startY: number;
  x: number;
  y: number;
  startClientX: number;
  startClientY: number;
  additive: boolean;
  base: string[];
  active: boolean;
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

// Jeda maksimum antar dua ketukan supaya dianggap "ketuk dua kali".
// Dideteksi sendiri (bukan event dblclick) karena dblclick tidak andal
// di layar sentuh, apalagi dengan touch-action: none.
const DOUBLE_TAP_MS = 350;

// Garis bantu: tepi/tengah elemen yang digeser "menempel" ke tepi/tengah
// halaman atau elemen lain bila jaraknya di bawah ini (piksel LAYAR, jadi
// terasa sama di semua zoom). Tahan Alt/Option untuk geser bebas.
const GUIDE_THRESHOLD_PX = 6;

function unionBox(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// Cari pergeseran terkecil yang membuat salah satu titik `moving` (tepi
// kiri/tengah/kanan atau atas/tengah/bawah) tepat di salah satu `targets`.
function findSnap(moving: number[], targets: number[], threshold: number) {
  let best: { offset: number; line: number } | null = null;
  for (const m of moving) {
    for (const t of targets) {
      const offset = t - m;
      if (Math.abs(offset) <= threshold && (!best || Math.abs(offset) < Math.abs(best.offset))) {
        best = { offset, line: t };
      }
    }
  }
  return best;
}

export interface ElementBoxUpdate {
  id: string;
  box: Box;
}

interface PdfCanvasProps {
  page: PdfTemplatePage;
  scale: number;
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  onChangeElements: (updates: ElementBoxUpdate[], gesture: number) => void;
  onDeleteSelected: () => void;
  // Edit isi teks langsung di kanvas (klik dua kali / ketuk dua kali).
  onChangeText: (id: string, content: string) => void;
  // Mode "Pilih banyak" dari toolbar (untuk layar sentuh tanpa Shift).
  multiSelectMode?: boolean;
  // Area abu-abu di sekitar halaman. Kotak seleksi juga bisa ditarik dari
  // sini — penting untuk halaman yang tertutup gambar latar penuh, yang
  // tidak menyisakan area kosong di dalam halaman.
  surfaceRef?: React.RefObject<HTMLElement | null>;
}

// Bagian event pointer yang dipakai — cocok untuk event React maupun
// event DOM asli (dari area abu-abu di sekitar halaman).
type PointerLike = Pick<
  PointerEvent,
  | "clientX"
  | "clientY"
  | "altKey"
  | "shiftKey"
  | "metaKey"
  | "ctrlKey"
  | "pointerType"
  | "pointerId"
  | "preventDefault"
>;

export function PdfCanvas({
  page,
  scale,
  selectedIds,
  onSelect,
  onChangeElements,
  onDeleteSelected,
  onChangeText,
  multiSelectMode = false,
  surfaceRef,
}: PdfCanvasProps) {
  const dragRef = useRef<DragState | null>(null);
  const marqueeRef = useRef<MarqueeState | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const gestureCounterRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [marqueeBox, setMarqueeBox] = useState<Box | null>(null);
  const isCoarse = useCoarsePointer();
  const handleHit = isCoarse ? HANDLE_HIT_COARSE : HANDLE_HIT_FINE;

  const singleId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [editingId, setEditingId] = useState<string | null>(null);
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);
  // Elemen yang diedit dihapus / dipilih elemen lain = keluar mode edit.
  const editingElement =
    editingId && editingId === singleId
      ? (page.elements.find((el) => el.id === editingId && el.type === "text") ?? null)
      : null;

  const toggleInSelection = useCallback(
    (id: string) =>
      onSelect(
        selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id],
      ),
    [onSelect, selectedIds],
  );

  const beginDrag = useCallback(
    (event: React.PointerEvent, element: PdfElement, mode: DragState["mode"]) => {
      // Hentikan penyebaran supaya klik pada handle tidak ikut memicu
      // "geser elemen" milik kotak di bawahnya / kotak seleksi halaman.
      event.stopPropagation();
      event.preventDefault();

      // Pointer capture: gerakan tetap terlacak walau kursor keluar dari
      // area elemen (atau keluar jendela) — tanpa ini elemen suka
      // "lepas" saat digeser cepat.
      (event.target as HTMLElement).setPointerCapture(event.pointerId);

      const additive = multiSelectMode || event.shiftKey || event.metaKey || event.ctrlKey;
      // Geser elemen yang sudah termasuk seleksi = geser SELURUH seleksi.
      // Geser elemen di luar seleksi = elemen itu saja (atau ditambahkan
      // ke seleksi kalau additive).
      let ids: string[];
      if (mode !== "move") ids = [element.id];
      else if (selectedIds.includes(element.id)) ids = selectedIds;
      else ids = additive ? [...selectedIds, element.id] : [element.id];

      const origins: Record<string, Box> = {};
      for (const el of page.elements) {
        if (ids.includes(el.id))
          origins[el.id] = {
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
          };
      }

      dragRef.current = {
        mode,
        pressedId: element.id,
        startClientX: event.clientX,
        startClientY: event.clientY,
        origins,
        additive,
        hasMoved: false,
        gesture: ++gestureCounterRef.current,
      };
      setIsDragging(true);

      // Handle resize cuma pernah muncul kalau elemennya SUDAH terpilih
      // sendirian — jadi nggak ada ambiguitas "tap buat pilih vs geser"
      // buat mode ini. Mode "move" (badan elemen) SENGAJA belum memilih
      // di sini — ditunda ke handlePointerMove/endDrag, lihat
      // DRAG_THRESHOLD_PX di atas.
      if (mode !== "move") onSelect([element.id]);
    },
    [multiSelectMode, onSelect, page.elements, selectedIds],
  );

  const handlePointerMove = useCallback(
    (event: PointerLike) => {
      const marquee = marqueeRef.current;
      if (marquee) {
        const rect = pageRef.current?.getBoundingClientRect();
        if (!rect) return;
        if (!marquee.active) {
          const moved = Math.hypot(
            event.clientX - marquee.startClientX,
            event.clientY - marquee.startClientY,
          );
          if (moved <= DRAG_THRESHOLD_PX) return;
          marquee.active = true;
        }
        marquee.x = (event.clientX - rect.left) / scale;
        marquee.y = (event.clientY - rect.top) / scale;
        const box = {
          x: Math.min(marquee.startX, marquee.x),
          y: Math.min(marquee.startY, marquee.y),
          width: Math.abs(marquee.x - marquee.startX),
          height: Math.abs(marquee.y - marquee.startY),
        };
        setMarqueeBox(box);
        // Seleksi diperbarui langsung saat menarik. Hanya elemen yang
        // SELURUHNYA masuk kotak (seperti Canva/PowerPoint) — dengan aturan
        // "tersentuh saja", gambar latar selebar halaman selalu ikut terpilih.
        const hit = page.elements
          .filter(
            (el) =>
              el.x >= box.x &&
              el.y >= box.y &&
              el.x + el.width <= box.x + box.width &&
              el.y + el.height <= box.y + box.height
          )
          .map((el) => el.id);
        onSelect(marquee.additive ? [...new Set([...marquee.base, ...hit])] : hit);
        return;
      }

      const drag = dragRef.current;
      if (!drag) return;

      const screenDx = event.clientX - drag.startClientX;
      const screenDy = event.clientY - drag.startClientY;

      if (!drag.hasMoved) {
        if (Math.hypot(screenDx, screenDy) <= DRAG_THRESHOLD_PX) return; // masih dianggap tap
        drag.hasMoved = true;
        // Baru sekarang commit ke "ini beneran geser" — pilih elemennya
        // SEBELUM posisi berubah, biar kotak seleksi langsung kelihatan.
        onSelect(Object.keys(drag.origins));
      }

      // Bagi dengan scale: koordinat data selalu dalam ukuran cetak asli,
      // sedangkan pointer bergerak di ruang layar yang sudah di-zoom.
      const dx = screenDx / scale;
      const dy = screenDy / scale;

      if (drag.mode !== "move") {
        const id = drag.pressedId;
        onChangeElements(
          [{ id, box: resizeBox(drag.origins[id], drag.mode, dx, dy) }],
          drag.gesture,
        );
        return;
      }

      // --- Geser (satu elemen atau grup) ---
      const ids = Object.keys(drag.origins);
      const group = unionBox(ids.map((id) => drag.origins[id]));
      let left = group.x + dx;
      let top = group.y + dy;
      let guideX: number | null = null;
      let guideY: number | null = null;

      if (event.altKey) {
        left = Math.round(left);
        top = Math.round(top);
      } else {
        // Titik tujuan: tepi & tengah halaman serta elemen lain yang tidak
        // ikut digeser.
        const others = page.elements.filter((el) => !drag.origins[el.id]);
        const xTargets = [0, PAGE_WIDTH / 2, PAGE_WIDTH];
        const yTargets = [0, PAGE_HEIGHT / 2, PAGE_HEIGHT];
        for (const el of others) {
          xTargets.push(el.x, el.x + el.width / 2, el.x + el.width);
          yTargets.push(el.y, el.y + el.height / 2, el.y + el.height);
        }
        const threshold = GUIDE_THRESHOLD_PX / scale;
        const snapX = findSnap(
          [left, left + group.width / 2, left + group.width],
          xTargets,
          threshold,
        );
        const snapY = findSnap(
          [top, top + group.height / 2, top + group.height],
          yTargets,
          threshold,
        );
        // Tidak dekat garis bantu = tetap ikut grid 8px seperti sebelumnya.
        if (snapX) {
          left += snapX.offset;
          guideX = snapX.line;
        } else {
          left = snap(left);
        }
        if (snapY) {
          top += snapY.offset;
          guideY = snapY.line;
        } else {
          top = snap(top);
        }
      }

      // Seluruh grup tetap di dalam halaman.
      const clamped = clampInsidePage({ ...group, x: left, y: top });
      const moveX = clamped.x - group.x;
      const moveY = clamped.y - group.y;
      if (clamped.x !== left) guideX = null;
      if (clamped.y !== top) guideY = null;
      setGuides({ x: guideX, y: guideY });

      onChangeElements(
        ids.map((id) => {
          const o = drag.origins[id];
          return { id, box: { ...o, x: o.x + moveX, y: o.y + moveY } };
        }),
        drag.gesture,
      );
    },
    [scale, onChangeElements, onSelect, page.elements],
  );

  const endDrag = useCallback(() => {
    if (marqueeRef.current) {
      const marquee = marqueeRef.current;
      // Ketuk area kosong tanpa menarik = batal pilih (kecuali additive).
      if (!marquee.active && !marquee.additive) onSelect([]);
      marqueeRef.current = null;
      setMarqueeBox(null);
      return;
    }

    const drag = dragRef.current;
    // Nggak pernah lewat ambang batas geser = TAP murni. Baru DI SINI
    // (pointerup, bukan pointerdown) elemennya dipilih — supaya di HP,
    // sheet Properti yang kebuka nggak "berantem" sama gesture geser
    // yang (ternyata nggak jadi) mau dimulai bareng-bareng.
    if (drag && drag.mode === "move" && !drag.hasMoved) {
      if (drag.additive) {
        toggleInSelection(drag.pressedId);
        lastTapRef.current = null;
      } else {
        onSelect([drag.pressedId]);
        const now = performance.now();
        const last = lastTapRef.current;
        if (last && last.id === drag.pressedId && now - last.time < DOUBLE_TAP_MS) {
          lastTapRef.current = null;
          const tapped = page.elements.find((el) => el.id === drag.pressedId);
          if (tapped?.type === "text") setEditingId(tapped.id);
        } else {
          lastTapRef.current = { id: drag.pressedId, time: now };
        }
      }
    }
    dragRef.current = null;
    setIsDragging(false);
    setGuides({ x: null, y: null });
  }, [onSelect, page.elements, toggleInSelection]);

  // Beda dari endDrag: pointercancel bukan tap yang disengaja (mis.
  // browser membatalkan gesture buat scroll), jadi jangan ikut memilih
  // elemen — cuma bersihkan state.
  const cancelDrag = useCallback(() => {
    dragRef.current = null;
    marqueeRef.current = null;
    setMarqueeBox(null);
    setIsDragging(false);
    setGuides({ x: null, y: null });
  }, []);

  // Tekan di area kosong halaman: mulai kotak seleksi (mouse/pena). Di
  // layar sentuh, jari di area kosong tetap untuk menggulir kanvas —
  // pilih banyak lewat tombol "Pilih banyak" di toolbar.
  const beginMarquee = useCallback(
    (event: PointerLike, captureTarget: HTMLElement) => {
      const additive = multiSelectMode || event.shiftKey || event.metaKey || event.ctrlKey;
      if (event.pointerType === "touch") {
        // Jari di area abu-abu = menggulir, jangan ubah pilihan.
        if (!additive && captureTarget === pageRef.current) onSelect([]);
        return;
      }
      const rect = pageRef.current?.getBoundingClientRect();
      if (!rect) return;
      event.preventDefault();
      captureTarget.setPointerCapture(event.pointerId);
      const x = (event.clientX - rect.left) / scale;
      const y = (event.clientY - rect.top) / scale;
      marqueeRef.current = {
        startX: x,
        startY: y,
        x,
        y,
        startClientX: event.clientX,
        startClientY: event.clientY,
        additive,
        base: selectedIds,
        active: false,
      };
    },
    [multiSelectMode, onSelect, scale, selectedIds],
  );

  // Pasang kotak seleksi di area abu-abu. Hanya event yang SASARAN-nya
  // area itu sendiri (bukan halaman/elemen di dalamnya — itu sudah
  // ditangani handler React di bawah) supaya tidak terproses dua kali.
  useEffect(() => {
    const surface = surfaceRef?.current;
    if (!surface) return;
    const own = (event: PointerEvent) => event.target === surface;
    const onDown = (event: PointerEvent) => {
      if (own(event) && event.button === 0) beginMarquee(event, surface);
    };
    const onMove = (event: PointerEvent) => {
      if (own(event)) handlePointerMove(event);
    };
    const onUp = (event: PointerEvent) => {
      if (own(event) && marqueeRef.current) endDrag();
    };
    const onCancel = (event: PointerEvent) => {
      if (own(event)) cancelDrag();
    };
    surface.addEventListener("pointerdown", onDown);
    surface.addEventListener("pointermove", onMove);
    surface.addEventListener("pointerup", onUp);
    surface.addEventListener("pointercancel", onCancel);
    return () => {
      surface.removeEventListener("pointerdown", onDown);
      surface.removeEventListener("pointermove", onMove);
      surface.removeEventListener("pointerup", onUp);
      surface.removeEventListener("pointercancel", onCancel);
    };
  }, [surfaceRef, beginMarquee, handlePointerMove, endDrag, cancelDrag]);

  // Delete = hapus elemen terpilih, Escape = batal pilih, Enter = edit
  // teks, Ctrl/⌘+A = pilih semua elemen halaman ini.
  // Diabaikan saat fokus ada di input/textarea supaya tidak menghapus
  // elemen ketika admin sedang mengetik di panel properti.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable)
        return;

      if (event.key === "Escape") {
        onSelect([]);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
        event.preventDefault();
        onSelect(page.elements.map((el) => el.id));
        return;
      }
      // Enter pada teks terpilih = mulai edit langsung (seperti Canva/Figma).
      if (event.key === "Enter" && singleId) {
        const selected = page.elements.find((el) => el.id === singleId);
        if (selected?.type === "text") {
          event.preventDefault();
          setEditingId(singleId);
          return;
        }
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedIds.length > 0) {
        event.preventDefault();
        onDeleteSelected();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [singleId, selectedIds.length, onSelect, onDeleteSelected, page.elements]);

  return (
    <div
      ref={pageRef}
      className="relative shadow-border bg-white"
      style={{ width: PAGE_WIDTH * scale, height: PAGE_HEIGHT * scale }}
      onPointerDown={(event) => {
        if (event.button === 0 || event.pointerType !== "mouse")
          beginMarquee(event, event.currentTarget);
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={cancelDrag}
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
      <div className="absolute inset-0">
        {page.elements.map((element) => {
          const isSelected = selectedIds.includes(element.id);
          const isEditing = element.id === editingElement?.id;
          // Elemen kecil di layar: handle sisi (n/s/e/w) disembunyikan
          // supaya area sentuh 44px tidak saling tumpuk & menutupi badan
          // elemen. Handle sudut tetap ada, jadi tetap bisa di-resize.
          const screenW = element.width * scale;
          const screenH = element.height * scale;
          const visibleHandles = HANDLES.filter(
            (h) =>
              h.dir.length === 2 ||
              (h.dir === "n" || h.dir === "s"
                ? screenW >= handleHit * 3
                : screenH >= handleHit * 3),
          );
          return (
            <div
              key={element.id}
              data-element-id={element.id}
              onPointerDown={(event) => {
                if (isEditing) {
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
                cursor: isEditing ? "text" : isDragging ? "grabbing" : "grab",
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
              {isEditing && editingElement.type === "text" && (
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
                    fontFamily: pdfFontCss(editingElement.fontFamily),
                    opacity: editingElement.opacity ?? 1,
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
              {element.id === singleId &&
                !isEditing &&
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

        {/* Garis bantu snap — hanya saat menggeser. */}
        {guides.x !== null && (
          <div
            aria-hidden
            className="absolute inset-y-0 pointer-events-none"
            style={{
              left: guides.x * scale - 0.5,
              width: 1,
              backgroundColor: "#EC4899",
            }}
          />
        )}
        {guides.y !== null && (
          <div
            aria-hidden
            className="absolute inset-x-0 pointer-events-none"
            style={{
              top: guides.y * scale - 0.5,
              height: 1,
              backgroundColor: "#EC4899",
            }}
          />
        )}

        {/* Kotak seleksi yang sedang ditarik. */}
        {marqueeBox && (
          <div
            aria-hidden
            className="absolute pointer-events-none border border-primary bg-primary/10"
            style={{
              left: marqueeBox.x * scale,
              top: marqueeBox.y * scale,
              width: marqueeBox.width * scale,
              height: marqueeBox.height * scale,
            }}
          />
        )}
      </div>
    </div>
  );
}
