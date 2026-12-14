"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Image as ImageIcon,
  BoxSelect,
  Layers,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Save,
  Settings2,
  Square,
  Table as TableIcon,
  Type,
  Undo2,
} from "lucide-react";
import type { PdfElement, PdfElementType, PdfTemplatePage } from "@/types";
import {
  clampPosition,
  collectImageUrls,
  createElement,
  createPage,
  generateElementId,
  GRID_SIZE,
  PAGE_HEIGHT,
  PAGE_WIDTH,
} from "@/lib/pdfTemplate";
import {
  deletePdfAsset,
  fetchTemplateWithPages,
  saveTemplatePages,
  uploadPdfAsset,
} from "@/controllers/pdfTemplateController";
import { PdfCanvas } from "./pdf-canvas";
import { PdfInspector } from "./pdf-inspector";
import { PdfPageStrip } from "./pdf-page-strip";
import { PdfMobileSheet } from "./pdf-mobile-sheet";
import { computeAlign, computeDistribute, type AlignAction, type DistributeAxis } from "./pdf-align-bar";

// ============================================================
// Editor template PDF
// ============================================================
// Seluruh perubahan ditahan di state lokal dan baru ditulis ke database
// saat admin menekan Simpan (satu kali tulis "replace all", lihat
// saveTemplatePages). Menyimpan tiap kali elemen digeser akan
// menghasilkan puluhan request per detik.

const ZOOM_OPTIONS = [0.25, 0.4, 0.5, 0.65, 0.8, 1, 1.25, 1.5];

// "fit" = zoom dihitung ulang terus dari ukuran area kanvas (lebar DAN
// tinggi), jadi ikut menyesuaikan saat jendela di-resize atau tablet
// diputar. Begitu admin memilih angka manual, zoom dikunci di angka itu.
type ZoomMode = "fit" | number;

// --- Riwayat Undo/Redo ---
// Satu snapshot = seluruh array halaman + halaman aktif. Murah karena
// state imutabel: snapshot cuma menyimpan referensi, bukan salinan.
interface HistorySnapshot {
  pages: PdfTemplatePage[];
  activeIndex: number;
}
const HISTORY_LIMIT = 100;
// Perubahan berturut-turut dengan kunci yang sama dalam jendela waktu ini
// digabung jadi SATU langkah undo (mis. mengetik teks di panel properti
// huruf demi huruf, atau menggeser slider warna).
const COALESCE_MS = 700;

type Viewport = "phone" | "tablet" | "desktop";
function readViewport(): Viewport {
  if (typeof window === "undefined") return "desktop";
  return window.innerWidth < 640 ? "phone" : window.innerWidth < 1024 ? "tablet" : "desktop";
}

interface PanelPrefs {
  left: boolean;
  right: boolean;
  rightWidth: number;
}
const PANEL_PREFS_KEY = "pdf-editor-panels";
const RIGHT_MIN = 224;
const RIGHT_MAX = 440;
const DEFAULT_PANEL_PREFS: PanelPrefs = { left: true, right: true, rightWidth: 256 };
function readPanelPrefs(): PanelPrefs {
  if (typeof window === "undefined") return DEFAULT_PANEL_PREFS;
  try {
    const saved = JSON.parse(localStorage.getItem(PANEL_PREFS_KEY) || "null");
    if (!saved) return DEFAULT_PANEL_PREFS;
    return {
      left: saved.left !== false,
      right: saved.right !== false,
      rightWidth: Math.min(RIGHT_MAX, Math.max(RIGHT_MIN, Number(saved.rightWidth) || 256)),
    };
  } catch {
    return DEFAULT_PANEL_PREFS;
  }
}

// "Gambar" sengaja tidak ikut di sini — tombolnya langsung membuka file
// picker (lihat handleAddImage), bukan menambah elemen kosong dulu.
// Kalau ikut daftar generik ini, admin harus tambah kotak kosong DULU
// baru cari tombol upload di panel kanan — itu yang bikin upload
// gambar terasa "tidak ada".
const TOOLS: { type: PdfElementType; label: string; icon: typeof Type }[] = [
  { type: "text", label: "Teks", icon: Type },
  { type: "shape", label: "Bentuk", icon: Square },
  { type: "table", label: "Tabel", icon: TableIcon },
];

interface PdfEditorProps {
  templateId: string;
  templateName: string;
  onBack: () => void;
}

export function PdfEditor({ templateId, templateName, onBack }: PdfEditorProps) {
  const [pages, setPages] = useState<PdfTemplatePage[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  // Seleksi bisa lebih dari satu elemen (Shift+klik, kotak seleksi,
  // Ctrl/⌘+A, mode "Pilih banyak"). Panel properti per-elemen hanya
  // tampil saat tepat satu yang terpilih (`selectedId`).
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const setSelectedId = useCallback((id: string | null) => setSelectedIds(id ? [id] : []), []);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  // HP (<640px) mulai di 65% tetap, bukan "Pas layar" — lihat efek zoom di bawah.
  // (Editor baru dirender setelah data dimuat di klien, jadi `window` aman.)
  const [zoomMode, setZoomMode] = useState<ZoomMode>(() =>
    typeof window !== "undefined" && window.innerWidth < 640 ? 0.65 : "fit"
  );
  const [fitZoom, setFitZoom] = useState(0.65);
  const zoom = zoomMode === "fit" ? fitZoom : zoomMode;
  const canvasAreaRef = useRef<HTMLDivElement>(null);

  // Sumber kebenaran SINKRON untuk halaman. State `pages` dipakai untuk
  // render; ref ini dipakai mutatePages supaya snapshot undo selalu
  // diambil dari nilai terbaru, bukan dari closure yang basi.
  const pagesRef = useRef<PdfTemplatePage[]>([]);
  const activeIndexRef = useRef(0);
  const pastRef = useRef<HistorySnapshot[]>([]);
  const futureRef = useRef<HistorySnapshot[]>([]);
  const lastMutationRef = useRef<{ key: string; at: number } | null>(null);
  // Versi terakhir yang tersimpan di database — pembanding "belum disimpan"
  // (undo sampai kembali ke versi ini = tidak dirty lagi) dan dasar
  // pembersihan file gambar yatim saat Simpan.
  const savedPagesRef = useRef<PdfTemplatePage[]>([]);
  // Gambar yang diunggah selama sesi edit ini (bisa jadi yatim kalau
  // elemennya dihapus sebelum disimpan).
  const uploadedUrlsRef = useRef<Set<string>>(new Set());
  // Jumlah langkah undo/redo — disalin dari ref ke state supaya tombol
  // Urungkan/Ulangi ikut ter-render ulang saat riwayat berubah.
  const [historyCounts, setHistoryCounts] = useState({ past: 0, future: 0 });
  const [undoToast, setUndoToast] = useState<string | null>(null);

  // Mode HP: panel halaman & properti (permanen di tablet/desktop) jadi
  // bottom sheet yang muncul cuma pas dibutuhkan — lihat blok render di
  // bawah. `isPhone` dipakai buat mutuskan APAKAH nyeleksi elemen di
  // kanvas otomatis buka sheet properti (di tablet/desktop nggak perlu,
  // panelnya kan sudah selalu kelihatan).
  const [mobileSheet, setMobileSheet] = useState<"none" | "pages" | "inspector">("none");
  const [viewport, setViewport] = useState<Viewport>(() => readViewport());
  const isPhone = viewport === "phone";
  // Desktop (>=1024px): panel menempel di samping kanvas. Tablet: panel
  // jadi laci yang MENUTUPI kanvas saat dibuka dan tertutup lagi saat
  // kanvas disentuh — dulu dua panel permanen memakan ±47% lebar iPad.
  const isDocked = viewport === "desktop";

  useEffect(() => {
    const check = () => setViewport(readViewport());
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // --- Panel kiri (halaman) & kanan (properti): buka/tutup & lebar ---
  // Preferensi desktop diingat di localStorage. Di tablet panel selalu
  // mulai tertutup supaya kanvas dapat seluruh lebar layar.
  const [panelPrefs, setPanelPrefs] = useState<PanelPrefs>(() => readPanelPrefs());
  const [tabletPanel, setTabletPanel] = useState<"none" | "left" | "right">("none");
  const leftOpen = isDocked ? panelPrefs.left : tabletPanel === "left";
  const rightOpen = isDocked ? panelPrefs.right : tabletPanel === "right";

  const updatePanelPrefs = useCallback((patch: Partial<PanelPrefs>) => {
    setPanelPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PANEL_PREFS_KEY, JSON.stringify(next));
      } catch {
        // mode privat / storage penuh — preferensi cukup berlaku sesi ini
      }
      return next;
    });
  }, []);

  const toggleLeft = () =>
    isDocked ? updatePanelPrefs({ left: !panelPrefs.left }) : setTabletPanel((p) => (p === "left" ? "none" : "left"));
  const toggleRight = () =>
    isDocked ? updatePanelPrefs({ right: !panelPrefs.right }) : setTabletPanel((p) => (p === "right" ? "none" : "right"));

  // Tarik garis pembatas untuk mengubah lebar panel properti (desktop).
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [liveRightWidth, setLiveRightWidth] = useState<number | null>(null);
  const rightWidth = liveRightWidth ?? panelPrefs.rightWidth;

  // Editor menutupi seluruh layar — halaman admin di belakangnya jangan
  // ikut ter-scroll saat admin menggulir panel atau kanvas.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [message, setMessage] = useState("");

  const imageInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageError, setImageError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      const data = await fetchTemplateWithPages(templateId);
      if (cancelled) return;
      // Template yang entah bagaimana tidak punya halaman tetap bisa
      // dibuka — langsung diberi satu halaman kosong.
      const initial = data?.pages.length ? data.pages : [createPage(templateId, 0)];
      pagesRef.current = initial;
      savedPagesRef.current = data?.pages.length ? data.pages : [];
      pastRef.current = [];
      futureRef.current = [];
      setPages(initial);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [templateId]);

  // Zoom "Pas layar": hitung dari ukuran area kanvas yang SEBENARNYA
  // (bukan tebak-tebakan lebar panel), pakai lebar DAN tinggi, dan ulangi
  // tiap kali area itu berubah ukuran (resize jendela, rotasi tablet).
  //
  // KHUSUS HP (<640px): SENGAJA tetap 65% — kalau dipaksa muat satu
  // halaman penuh, teks/tabel jadi terlalu kecil untuk diedit. Di HP
  // kanvas cukup di-scroll.
  useEffect(() => {
    const area = canvasAreaRef.current;
    if (!area) return;
    const compute = () => {
      const style = getComputedStyle(area);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const fit = Math.min(
        (area.clientWidth - padX) / PAGE_WIDTH,
        (area.clientHeight - padY) / PAGE_HEIGHT
      );
      // Dibulatkan ke bawah 2 desimal supaya tidak memicu scrollbar
      // karena selisih sub-piksel.
      setFitZoom(Math.max(0.15, Math.min(2, Math.floor(fit * 100) / 100)));
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(area);
    return () => observer.disconnect();
  }, [isLoading]);

  // Peringatan sebelum menutup tab kalau masih ada perubahan tersimpan.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const activePage = pages[activeIndex];
  const selectedElement = useMemo(
    () => activePage?.elements.find((el) => el.id === selectedId) ?? null,
    [activePage, selectedId]
  );

  // Semua perubahan halaman lewat satu pintu ini supaya penanda "belum
  // tersimpan" tidak pernah kelewat di-set.
  //
  // Undo/Redo juga bergantung pada pintu ini: sebelum perubahan diterapkan,
  // keadaan lama disimpan ke riwayat. `coalesceKey` (opsional) menggabungkan
  // perubahan beruntun sejenis jadi satu langkah undo:
  //   - "g:<n>"   satu gesture geser/resize di kanvas — digabung selama
  //               gesture itu berlangsung, berapa lama pun
  //   - lainnya   digabung kalau jaraknya < COALESCE_MS (mis. mengetik)
  const mutatePages = useCallback(
    (updater: (prev: PdfTemplatePage[]) => PdfTemplatePage[], coalesceKey?: string) => {
      const prev = pagesRef.current;
      const next = updater(prev);
      if (next === prev) return;

      const now = Date.now();
      const last = lastMutationRef.current;
      const coalesce =
        !!coalesceKey &&
        last?.key === coalesceKey &&
        (coalesceKey.startsWith("g:") || now - last.at < COALESCE_MS);

      if (!coalesce) {
        pastRef.current = [
          ...pastRef.current.slice(-(HISTORY_LIMIT - 1)),
          { pages: prev, activeIndex: activeIndexRef.current },
        ];
        futureRef.current = [];
      }
      lastMutationRef.current = coalesceKey ? { key: coalesceKey, at: now } : null;

      pagesRef.current = next;
      setPages(next);
      setIsDirty(next !== savedPagesRef.current);
      setMessage("");
      setHistoryCounts({ past: pastRef.current.length, future: futureRef.current.length });
    },
    []
  );

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  const restoreSnapshot = useCallback((snapshot: HistorySnapshot) => {
    pagesRef.current = snapshot.pages;
    setPages(snapshot.pages);
    const index = Math.min(snapshot.activeIndex, snapshot.pages.length - 1);
    activeIndexRef.current = index;
    setActiveIndex(index);
    setSelectedIds([]);
    setIsDirty(snapshot.pages !== savedPagesRef.current);
    setMessage("");
    lastMutationRef.current = null;
    setHistoryCounts({ past: pastRef.current.length, future: futureRef.current.length });
  }, []);

  const undo = useCallback(() => {
    const snapshot = pastRef.current.at(-1);
    if (!snapshot) return;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [
      ...futureRef.current,
      { pages: pagesRef.current, activeIndex: activeIndexRef.current },
    ];
    setUndoToast(null);
    restoreSnapshot(snapshot);
  }, [restoreSnapshot]);

  const redo = useCallback(() => {
    const snapshot = futureRef.current.at(-1);
    if (!snapshot) return;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [
      ...pastRef.current,
      { pages: pagesRef.current, activeIndex: activeIndexRef.current },
    ];
    restoreSnapshot(snapshot);
  }, [restoreSnapshot]);

  const canUndo = historyCounts.past > 0;
  const canRedo = historyCounts.future > 0;

  // Ctrl/Cmd+Z = undo, Ctrl/Cmd+Shift+Z atau Ctrl+Y = redo. Diabaikan saat
  // fokus di kolom ketik — di sana Ctrl+Z milik undo teks bawaan browser.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === "z" && event.shiftKey) || key === "y") {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  // Toast "Urungkan" setelah menghapus — hilang sendiri setelah 6 detik.
  useEffect(() => {
    if (!undoToast) return;
    const timer = setTimeout(() => setUndoToast(null), 6000);
    return () => clearTimeout(timer);
  }, [undoToast]);

  const patchActivePage = useCallback(
    (patch: Partial<PdfTemplatePage>) => {
      mutatePages(
        (prev) => prev.map((page, i) => (i === activeIndex ? { ...page, ...patch } : page)),
        `page:${activeIndex}:${Object.keys(patch).sort().join(",")}`
      );
    },
    [activeIndex, mutatePages]
  );

  // File gambar di storage TIDAK lagi dihapus saat elemen/halaman
  // dihapus atau gambarnya diganti — karena sekarang ada Undo: kalau file
  // langsung dihapus, undo akan memunculkan lagi elemen gambar yang
  // filenya sudah hilang. Pembersihan dilakukan saat Simpan (handleSave),
  // hanya untuk file yang tidak dipakai lagi di versi tersimpan MAUPUN di
  // riwayat undo/redo.

  const patchElement = useCallback(
    (id: string, patch: Partial<PdfElement>, coalesceKey?: string) => {
      mutatePages(
        (prev) =>
          prev.map((page, i) =>
            i === activeIndex
              ? {
                  ...page,
                  elements: page.elements.map((el) =>
                    el.id === id ? ({ ...el, ...patch } as PdfElement) : el
                  ),
                }
              : page
          ),
        coalesceKey ?? `el:${id}:${Object.keys(patch).sort().join(",")}`
      );
    },
    [activeIndex, mutatePages]
  );

  // Banyak elemen sekaligus dalam SATU langkah riwayat (geser grup,
  // rata/sebar). Kunci gesture yang sama menggabungkan satu tarikan.
  const patchElements = useCallback(
    (updates: { id: string; patch: Partial<PdfElement> }[], coalesceKey?: string) => {
      if (updates.length === 0) return;
      const byId = new Map(updates.map((u) => [u.id, u.patch]));
      mutatePages(
        (prev) =>
          prev.map((page, i) =>
            i === activeIndex
              ? {
                  ...page,
                  elements: page.elements.map((el) =>
                    byId.has(el.id) ? ({ ...el, ...byId.get(el.id) } as PdfElement) : el
                  ),
                }
              : page
          ),
        coalesceKey
      );
    },
    [activeIndex, mutatePages]
  );

  const deleteElements = useCallback(
    (ids: string[]) => {
      const existing = pagesRef.current[activeIndex]?.elements.filter((el) => ids.includes(el.id)) ?? [];
      if (existing.length === 0) return;
      mutatePages((prev) =>
        prev.map((page, i) =>
          i === activeIndex
            ? { ...page, elements: page.elements.filter((el) => !ids.includes(el.id)) }
            : page
        )
      );
      setSelectedIds([]);
      setUndoToast(existing.length === 1 ? "Elemen dihapus" : `${existing.length} elemen dihapus`);
    },
    [activeIndex, mutatePages]
  );
  const deleteElement = useCallback((id: string) => deleteElements([id]), [deleteElements]);
  const deleteSelected = useCallback(() => deleteElements(selectedIds), [deleteElements, selectedIds]);

  // Nyeleksi elemen di kanvas — di HP juga langsung buka sheet properti
  // (di tablet/desktop nggak perlu, panelnya kan sudah selalu kelihatan
  // di samping kanvas). Mode "Pilih banyak" tidak membuka sheet supaya
  // admin bisa terus mengetuk elemen berikutnya.
  const handleSelectElements = useCallback(
    (ids: string[]) => {
      setSelectedIds(ids);
      if (isPhone && ids.length === 1 && !multiSelectMode) setMobileSheet("inspector");
    },
    [isPhone, multiSelectMode]
  );

  const addElement = useCallback(
    (type: PdfElementType) => {
      const element = createElement(type);
      mutatePages((prev) =>
        prev.map((page, i) =>
          i === activeIndex ? { ...page, elements: [...page.elements, element] } : page
        )
      );
      // Langsung terpilih supaya admin bisa segera mengeditnya di panel kanan.
      setSelectedIds([element.id]);
    },
    [activeIndex, mutatePages]
  );

  // --- Salin / tempel / duplikat elemen ---
  // Papan klip internal (bukan clipboard sistem): cukup untuk memindahkan
  // elemen antar halaman template yang sama, dan tidak butuh izin browser.
  const clipboardRef = useRef<PdfElement[]>([]);

  // Menaruh salinan elemen di halaman aktif, bergeser 16px supaya tidak
  // menumpuk persis di atas aslinya. Grup digeser bersama (jarak antar
  // elemen tetap) dan tetap di dalam halaman.
  const insertCopies = useCallback(
    (sources: PdfElement[]) => {
      if (sources.length === 0) return [];
      const offset = GRID_SIZE * 2;
      const left = Math.min(...sources.map((el) => el.x));
      const top = Math.min(...sources.map((el) => el.y));
      const right = Math.max(...sources.map((el) => el.x + el.width));
      const bottom = Math.max(...sources.map((el) => el.y + el.height));
      const group = clampPosition({ x: left + offset, y: top + offset, width: right - left, height: bottom - top });
      const dx = group.x - left;
      const dy = group.y - top;
      const copies = sources.map(
        (source) =>
          ({
            ...structuredClone(source),
            x: source.x + dx,
            y: source.y + dy,
            id: generateElementId(),
          }) as PdfElement
      );
      mutatePages((prev) =>
        prev.map((page, i) =>
          i === activeIndex ? { ...page, elements: [...page.elements, ...copies] } : page
        )
      );
      setSelectedIds(copies.map((c) => c.id));
      return copies;
    },
    [activeIndex, mutatePages]
  );

  const selectedElements = useCallback(
    () => pagesRef.current[activeIndex]?.elements.filter((el) => selectedIds.includes(el.id)) ?? [],
    [activeIndex, selectedIds]
  );

  const duplicateElement = useCallback(
    (id: string) => {
      const source = pagesRef.current[activeIndex]?.elements.find((el) => el.id === id);
      if (source) insertCopies([source]);
    },
    [activeIndex, insertCopies]
  );
  const duplicateSelected = useCallback(() => insertCopies(selectedElements()), [insertCopies, selectedElements]);

  // Panah = geser 1px, Shift+panah = geser 8px (satu kotak grid). Seleksi
  // banyak bergeser bersama, berhenti di tepi halaman sebagai satu grup.
  // Tekanan beruntun digabung jadi satu langkah undo (coalesceKey sama).
  const nudgeSelected = useCallback(
    (dx: number, dy: number) => {
      const els = selectedElements();
      if (els.length === 0) return;
      const left = Math.min(...els.map((el) => el.x));
      const top = Math.min(...els.map((el) => el.y));
      const right = Math.max(...els.map((el) => el.x + el.width));
      const bottom = Math.max(...els.map((el) => el.y + el.height));
      const group = clampPosition({ x: left + dx, y: top + dy, width: right - left, height: bottom - top });
      const moveX = group.x - left;
      const moveY = group.y - top;
      if (moveX === 0 && moveY === 0) return;
      patchElements(
        els.map((el) => ({ id: el.id, patch: { x: el.x + moveX, y: el.y + moveY } })),
        `nudge:${els.map((el) => el.id).join(",")}`
      );
    },
    [selectedElements, patchElements]
  );

  // Shortcut elemen: panah (geser), Ctrl/⌘+D (duplikat), Ctrl/⌘+C / V
  // (salin/tempel). Delete, Escape, Enter & Ctrl/⌘+A ada di pdf-canvas.tsx.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === "v" && clipboardRef.current.length > 0) {
        event.preventDefault();
        // Tempel berkali-kali = tiap salinan bergeser lagi dari yang terakhir.
        clipboardRef.current = insertCopies(clipboardRef.current);
        return;
      }

      if (selectedIds.length === 0) return;

      if (mod && key === "c") {
        // Jangan bajak Ctrl+C kalau admin sedang menyorot teks biasa.
        if (window.getSelection()?.toString()) return;
        event.preventDefault();
        clipboardRef.current = structuredClone(selectedElements());
        return;
      }
      if (mod && key === "d") {
        event.preventDefault();
        duplicateSelected();
        return;
      }

      const step = event.shiftKey ? GRID_SIZE : 1;
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const delta = arrows[event.key];
      if (delta && !mod) {
        event.preventDefault();
        nudgeSelected(delta[0], delta[1]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIds.length, insertCopies, selectedElements, duplicateSelected, nudgeSelected]);

  // Rata & sebar: satu langkah undo per klik.
  const alignSelected = useCallback(
    (action: AlignAction) => patchElements(computeAlign(selectedElements(), action)),
    [patchElements, selectedElements]
  );
  const distributeSelected = useCallback(
    (axis: DistributeAxis) => patchElements(computeDistribute(selectedElements(), axis)),
    [patchElements, selectedElements]
  );

  // --- Layer (urutan tumpuk elemen) ---
  // Urutan tumpuk = urutan array `page.elements` itu sendiri (index
  // terakhir = paling depan, sama dengan urutan render PdfPageView) —
  // tidak ada field z-index terpisah, biar tidak pernah nyimpang dari
  // yang benar-benar dirender. Lihat components/pdf/pdf-layers-panel.tsx.

  // Reorder bebas (drag di panel Layer): pindahkan elemen dari index
  // manapun ke index manapun, pola splice yang sama dengan reorderPages.
  const reorderElements = useCallback(
    (fromIndex: number, toIndex: number) => {
      mutatePages((prev) =>
        prev.map((page, i) => {
          if (i !== activeIndex) return page;
          const elements = [...page.elements];
          const [moved] = elements.splice(fromIndex, 1);
          elements.splice(toIndex, 0, moved);
          return { ...page, elements };
        })
      );
    },
    [activeIndex, mutatePages]
  );

  // Tombol cepat naik/turun satu layer, atau langsung paling depan/belakang.
  const moveElement = useCallback(
    (id: string, direction: "up" | "down" | "front" | "back") => {
      mutatePages((prev) =>
        prev.map((page, i) => {
          if (i !== activeIndex) return page;
          const elements = [...page.elements];
          const fromIndex = elements.findIndex((el) => el.id === id);
          if (fromIndex === -1) return page;

          const lastIndex = elements.length - 1;
          const toIndex =
            direction === "up"
              ? Math.min(lastIndex, fromIndex + 1)
              : direction === "down"
                ? Math.max(0, fromIndex - 1)
                : direction === "front"
                  ? lastIndex
                  : 0;

          if (toIndex === fromIndex) return page;
          const [moved] = elements.splice(fromIndex, 1);
          elements.splice(toIndex, 0, moved);
          return { ...page, elements };
        })
      );
    },
    [activeIndex, mutatePages]
  );

  // Tombol "Gambar" di toolbar memanggil ini: buka file picker → upload
  // → baru elemen dibuat, LANGSUNG terisi gambarnya. Tidak ada lagi
  // kotak placeholder kosong yang harus dicari-cari tombol uploadnya.
  const handleAddImage = useCallback(() => {
    setImageError("");
    imageInputRef.current?.click();
  }, []);

  const handleImageFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = ""; // supaya memilih file yang sama 2x tetap memicu onChange

      if (!file) return;

      setIsUploadingImage(true);
      setImageError("");
      const res = await uploadPdfAsset(file);
      setIsUploadingImage(false);

      if (!res.success || !res.url) {
        setImageError(res.message || "Gagal mengunggah gambar.");
        return;
      }

      uploadedUrlsRef.current.add(res.url);
      const element = { ...createElement("image"), url: res.url } as PdfElement;
      mutatePages((prev) =>
        prev.map((page, i) =>
          i === activeIndex ? { ...page, elements: [...page.elements, element] } : page
        )
      );
      setSelectedIds([element.id]);
    },
    [activeIndex, mutatePages]
  );

  // --- Halaman ---

  const addPage = useCallback(() => {
    const newIndex = pagesRef.current.length;
    mutatePages((prev) => [...prev, createPage(templateId, prev.length)]);
    setActiveIndex(newIndex);
    setSelectedIds([]);
  }, [templateId, mutatePages]);

  const duplicatePage = useCallback(
    (index: number) => {
      mutatePages((prev) => {
        const source = prev[index];
        const copy: PdfTemplatePage = {
          ...createPage(templateId, index + 1),
          page_type: source.page_type,
          background_color: source.background_color,
          // Elemen disalin dengan id baru — id yang kembar akan membuat
          // seleksi & penghapusan mengenai elemen di halaman lain.
          elements: source.elements.map((el) => ({
            ...el,
            id: `${el.id}_c${Math.random().toString(36).slice(2, 6)}`,
          })),
        };
        return [...prev.slice(0, index + 1), copy, ...prev.slice(index + 1)];
      });
      setActiveIndex(index + 1);
      setSelectedIds([]);
    },
    [templateId, mutatePages]
  );

  const deletePage = useCallback(
    (index: number) => {
      // Halaman terakhir tidak boleh dihapus (template tanpa halaman).
      if (pagesRef.current.length <= 1) return;
      mutatePages((prev) => prev.filter((_, i) => i !== index));
      // Jaga activeIndex tetap valid setelah halaman hilang.
      setActiveIndex((prev) => Math.max(0, prev >= index ? prev - 1 : prev));
      setSelectedIds([]);
      // Tanpa dialog konfirmasi: hapus langsung + tawarkan Urungkan.
      // Dialog "Yakin?" yang muncul tiap kali cuma melatih orang menekan
      // OK tanpa membaca; tombol urungkan justru menolong saat salah tap.
      setUndoToast(`Halaman ${index + 1} dihapus`);
    },
    [mutatePages]
  );

  const reorderPages = useCallback(
    (from: number, to: number) => {
      mutatePages((prev) => {
        const next = [...prev];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      });
      setActiveIndex(to);
    },
    [mutatePages]
  );

  const handleSave = async () => {
    setIsSaving(true);
    setMessage("");
    const savingPages = pagesRef.current;
    const res = await saveTemplatePages(templateId, savingPages);
    if (res.success) {
      // Bersihkan file gambar yang sudah tidak dipakai: yang dulu ada di
      // versi tersimpan atau diunggah di sesi ini, tapi tidak ada di
      // versi yang baru disimpan DAN tidak ada di riwayat undo/redo
      // (supaya undo tidak memunculkan gambar rusak).
      const keep = new Set([
        ...collectImageUrls(savingPages),
        ...pastRef.current.flatMap((snap) => collectImageUrls(snap.pages)),
        ...futureRef.current.flatMap((snap) => collectImageUrls(snap.pages)),
      ]);
      const candidates = new Set([
        ...collectImageUrls(savedPagesRef.current),
        ...uploadedUrlsRef.current,
      ]);
      candidates.forEach((url) => {
        if (!keep.has(url)) {
          deletePdfAsset(url).catch(() => {});
          uploadedUrlsRef.current.delete(url);
        }
      });

      setMessage(res.message);
      // Muat ulang supaya id halaman di state jadi UUID asli dari
      // database — TAPI hanya kalau admin tidak mengedit apa-apa selama
      // proses simpan. Dulu hasil muat ulang selalu menimpa state, jadi
      // perubahan yang dibuat saat "Menyimpan..." hilang diam-diam.
      const fresh = await fetchTemplateWithPages(templateId);
      if (pagesRef.current === savingPages) {
        const nextPages = fresh?.pages.length ? fresh.pages : savingPages;
        pagesRef.current = nextPages;
        savedPagesRef.current = nextPages;
        setPages(nextPages);
        setIsDirty(false);
      } else {
        savedPagesRef.current = savingPages;
        setIsDirty(true);
      }
    } else {
      setMessage(res.message || "Gagal menyimpan.");
    }
    setIsSaving(false);
  };

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-white text-slate-400">
        <Loader2 className="animate-spin" size={22} />
      </div>
    );
  }

  return (
    // Layar penuh: editor keluar dari layout dashboard (navbar & judul
    // "Dashboard Admin" dulu memakan ±200px tinggi yang paling dibutuhkan
    // kanvas). Tombol kembali di kiri atas menutupnya.
    <div className="fixed inset-0 z-[60] flex flex-col bg-white">
      {/* --- Bar atas --- */}
      {/* flex-wrap: di HP grup kontrol (undo/redo/zoom/simpan) turun ke
          baris kedua, bukan mendorong judul & tombol Simpan keluar layar. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0 max-w-full">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            title="Kembali ke daftar template"
          >
            <ArrowLeft size={17} />
          </button>
          {!isPhone && (
            <button
              type="button"
              onClick={toggleLeft}
              aria-label={leftOpen ? "Ciutkan panel halaman" : "Buka panel halaman"}
              aria-pressed={leftOpen}
              title={leftOpen ? "Ciutkan panel halaman" : "Buka panel halaman"}
              className="size-9 pointer-coarse:size-11 inline-flex items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 aria-pressed:bg-slate-100"
            >
              {leftOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
            </button>
          )}
          <h3 className="font-bold text-sm truncate">{templateName}</h3>
          {isDirty && (
            <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] font-bold">
              BELUM DISIMPAN
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <div className="flex items-center">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              aria-label="Urungkan"
              title="Urungkan (Ctrl/⌘+Z)"
              className="size-9 pointer-coarse:size-11 inline-flex items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Undo2 size={16} />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              aria-label="Ulangi"
              title="Ulangi (Ctrl/⌘+Shift+Z)"
              className="size-9 pointer-coarse:size-11 inline-flex items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Redo2 size={16} />
            </button>
          </div>

          <select
            value={zoomMode === "fit" ? "fit" : String(zoomMode)}
            onChange={(e) =>
              setZoomMode(e.target.value === "fit" ? "fit" : Number(e.target.value))
            }
            aria-label="Zoom"
            className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 pointer-coarse:py-2.5 text-xs tabular-nums"
          >
            <option value="fit">Pas layar ({Math.round(fitZoom * 100)}%)</option>
            {ZOOM_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {Math.round(value * 100)}%
              </option>
            ))}
          </select>

          {!isPhone && (
            <button
              type="button"
              onClick={toggleRight}
              aria-label={rightOpen ? "Ciutkan panel properti" : "Buka panel properti"}
              aria-pressed={rightOpen}
              title={rightOpen ? "Ciutkan panel properti" : "Buka panel properti"}
              className="size-9 pointer-coarse:size-11 inline-flex items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 aria-pressed:bg-slate-100"
            >
              {rightOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || !isDirty}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold transition-colors hover:bg-primary/90 disabled:opacity-40"
          >
            {isSaving ? (
              <Loader2 size={13} className="animate-spin" />
            ) : isDirty ? (
              <Save size={13} />
            ) : (
              <CheckCircle2 size={13} />
            )}
            {isSaving ? "Menyimpan..." : isDirty ? "Simpan" : "Tersimpan"}
          </button>
        </div>
      </div>

      {message && (
        <div className="px-4 py-2 bg-emerald-50 text-emerald-700 text-xs font-medium">
          {message}
        </div>
      )}

      {imageError && (
        <div className="px-4 py-2 bg-red-50 text-red-700 text-xs font-medium">{imageError}</div>
      )}

      {/* --- Toolbar tambah elemen --- */}
      {/* SELALU tampil, termasuk di HP (dulu disembunyikan bareng kanvas
          yang juga diblokir di HP — sekarang kanvasnya kelihatan di semua
          ukuran layar, jadi toolbar-nya juga harus). overflow-x-auto
          jaga-jaga kalau lebar layar lebih sempit dari total tombolnya. */}
      <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-200 bg-slate-50 overflow-x-auto">
        <span className="text-[11px] font-semibold text-slate-400 mr-1 shrink-0">Tambah:</span>
        {TOOLS.map(({ type, label, icon: Icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => addElement(type)}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 transition-colors hover:border-primary hover:text-primary"
          >
            <Icon size={13} />
            {label}
          </button>
        ))}

        <span className="mx-1 h-5 w-px shrink-0 bg-slate-200" aria-hidden />
        {/* Untuk layar sentuh (tanpa tombol Shift): selama aktif, setiap
            ketukan menambah/mengurangi elemen dari pilihan. */}
        <button
          type="button"
          onClick={() => setMultiSelectMode((on) => !on)}
          aria-pressed={multiSelectMode}
          title="Pilih banyak elemen sekaligus (atau Shift+klik / tarik kotak di area kosong)"
          className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 pointer-coarse:py-2.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 transition-colors hover:border-primary hover:text-primary aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
        >
          <BoxSelect size={13} />
          Pilih banyak
        </button>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/svg+xml"
          className="hidden"
          onChange={handleImageFileChange}
        />
        <button
          type="button"
          onClick={handleAddImage}
          disabled={isUploadingImage}
          className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 transition-colors hover:border-primary hover:text-primary disabled:opacity-50"
        >
          {isUploadingImage ? (
            <Loader2 size={13} className="animate-spin" />
          ) : (
            <ImageIcon size={13} />
          )}
          {isUploadingImage ? "Mengunggah..." : "Gambar"}
        </button>
      </div>

      {/* --- Area kerja: daftar halaman | kanvas | properti --- */}
      {/* Kanvas SELALU kelihatan di semua ukuran layar (dulu diblokir
          total di HP dengan pesan "pakai layar lebih lebar" — ditolak
          eksplisit, harus beneran bisa diedit dari HP kayak Canva).
          Panel halaman & properti yang di tablet/desktop nempel permanen
          di samping kanvas (`hidden sm:block`) dipindah jadi bottom sheet
          di HP (PdfMobileSheet), dibuka lewat tombol mengambang di bawah
          kanvas — kanvasnya sendiri satu-satunya yang butuh ruang terus
          menerus, panel kontrol cukup muncul pas dibutuhkan. */}
      <div className="relative flex flex-1 min-h-0">
        {!isPhone && leftOpen && (
          <div
            className={
              isDocked
                ? "shrink-0 w-[164px] border-r border-slate-200"
                : "absolute inset-y-0 left-0 z-20 w-[164px] border-r border-slate-200 shadow-xl"
            }
          >
            <PdfPageStrip
              variant="panel"
              pages={pages}
              activeIndex={activeIndex}
              onSelectPage={(index) => {
                setActiveIndex(index);
                setSelectedIds([]);
                if (!isDocked) setTabletPanel("none");
              }}
              onAddPage={addPage}
              onDuplicatePage={duplicatePage}
              onDeletePage={deletePage}
              onReorderPages={reorderPages}
            />
          </div>
        )}

        <div
          ref={canvasAreaRef}
          // Tablet: menyentuh kanvas menutup laci panel yang sedang terbuka.
          onPointerDown={() => {
            if (!isDocked && tabletPanel !== "none") setTabletPanel("none");
          }}
          // justify-center-safe: kalau halaman lebih lebar dari layar (zoom
          // di HP), jatuh ke rata kiri — justify-center biasa memotong sisi
          // kiri halaman dan bagian itu tidak bisa digulir.
          className="flex-1 min-w-0 overflow-auto bg-slate-300 p-3 sm:p-8 flex justify-center-safe items-start"
        >
          {activePage && (
            <PdfCanvas
              page={activePage}
              scale={zoom}
              selectedIds={selectedIds}
              onSelect={handleSelectElements}
              onChangeElements={(updates, gesture) =>
                patchElements(
                  updates.map(({ id, box }) => ({ id, patch: box })),
                  `g:${gesture}`
                )
              }
              onDeleteSelected={deleteSelected}
              multiSelectMode={multiSelectMode}
              surfaceRef={canvasAreaRef}
              onChangeText={(id, content) => patchElement(id, { content })}
            />
          )}
        </div>

        {!isPhone && rightOpen && activePage && (
          <div
            className={
              isDocked
                ? "relative shrink-0 border-l border-slate-200"
                : "absolute inset-y-0 right-0 z-20 border-l border-slate-200 shadow-xl"
            }
            style={{ width: isDocked ? rightWidth : Math.min(rightWidth, 320) }}
          >
            {isDocked && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Ubah lebar panel properti"
                title="Tarik untuk mengubah lebar panel"
                onPointerDown={(event) => {
                  event.preventDefault();
                  (event.target as HTMLElement).setPointerCapture(event.pointerId);
                  resizeRef.current = { startX: event.clientX, startWidth: rightWidth };
                }}
                onPointerMove={(event) => {
                  const drag = resizeRef.current;
                  if (!drag) return;
                  const width = drag.startWidth + (drag.startX - event.clientX);
                  setLiveRightWidth(Math.min(RIGHT_MAX, Math.max(RIGHT_MIN, width)));
                }}
                onPointerUp={() => {
                  if (resizeRef.current && liveRightWidth !== null) {
                    updatePanelPrefs({ rightWidth: liveRightWidth });
                  }
                  resizeRef.current = null;
                  setLiveRightWidth(null);
                }}
                className="absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none transition-colors hover:bg-primary/20 active:bg-primary/30"
              />
            )}
            <PdfInspector
              variant="panel"
              page={activePage}
              element={selectedElement}
              onChangeElement={patchElement}
              onDeleteElement={deleteElement}
              onDuplicateElement={duplicateElement}
              onChangePage={patchActivePage}
              selectedId={selectedId}
              selectionCount={selectedIds.length}
              onAlign={alignSelected}
              onDistribute={distributeSelected}
              onDeleteSelection={deleteSelected}
              onDuplicateSelection={duplicateSelected}
              onSelectElement={setSelectedId}
              onReorderElements={reorderElements}
              onMoveElement={moveElement}
            />
          </div>
        )}
      </div>

      {/* --- Tombol mengambang: buka sheet halaman/properti (HP saja) --- */}
      <div className="sm:hidden flex items-center gap-2 px-4 py-2.5 border-t border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setMobileSheet("pages")}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700"
        >
          <Layers size={14} />
          Halaman {activeIndex + 1}/{pages.length}
        </button>
        <button
          type="button"
          onClick={() => setMobileSheet("inspector")}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700"
        >
          <Settings2 size={14} />
          Properti
        </button>
      </div>

      {undoToast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 pl-4 pr-2 py-2 rounded-xl bg-slate-900 text-white text-sm shadow-lg"
        >
          <span>{undoToast}</span>
          <button
            type="button"
            onClick={undo}
            className="min-h-9 pointer-coarse:min-h-11 px-3 rounded-lg font-semibold text-indigo-300 transition-colors hover:bg-white/10"
          >
            Urungkan
          </button>
        </div>
      )}

      {mobileSheet === "pages" && (
        <PdfMobileSheet title="Halaman" onClose={() => setMobileSheet("none")}>
          <PdfPageStrip
            variant="sheet"
            pages={pages}
            activeIndex={activeIndex}
            onSelectPage={(index) => {
              setActiveIndex(index);
              setSelectedIds([]);
              setMobileSheet("none");
            }}
            onAddPage={addPage}
            onDuplicatePage={duplicatePage}
            onDeletePage={deletePage}
            onReorderPages={reorderPages}
          />
        </PdfMobileSheet>
      )}

      {mobileSheet === "inspector" && activePage && (
        <PdfMobileSheet
          title="Properti"
          onClose={() => {
            setMobileSheet("none");
            setSelectedIds([]);
          }}
        >
          <PdfInspector
            variant="sheet"
            page={activePage}
            element={selectedElement}
            onChangeElement={patchElement}
            onDeleteElement={deleteElement}
            onDuplicateElement={duplicateElement}
            onChangePage={patchActivePage}
            selectedId={selectedId}
            selectionCount={selectedIds.length}
            onAlign={alignSelected}
            onDistribute={distributeSelected}
            onDeleteSelection={deleteSelected}
            onDuplicateSelection={duplicateSelected}
            onSelectElement={setSelectedId}
            onReorderElements={reorderElements}
            onMoveElement={moveElement}
          />
        </PdfMobileSheet>
      )}
    </div>
  );
}
