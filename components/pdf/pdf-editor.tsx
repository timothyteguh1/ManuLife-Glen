"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Save,
  Settings2,
  Square,
  Table as TableIcon,
  Type,
} from "lucide-react";
import type { PdfElement, PdfElementType, PdfTemplatePage } from "@/types";
import { collectImageUrls, createElement, createPage, PAGE_WIDTH } from "@/lib/pdfTemplate";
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

// ============================================================
// Editor template PDF
// ============================================================
// Seluruh perubahan ditahan di state lokal dan baru ditulis ke database
// saat admin menekan Simpan (satu kali tulis "replace all", lihat
// saveTemplatePages). Menyimpan tiap kali elemen digeser akan
// menghasilkan puluhan request per detik.

const ZOOM_OPTIONS = [0.4, 0.5, 0.65, 0.8, 1];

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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.65);

  // Mode HP: panel halaman & properti (permanen di tablet/desktop) jadi
  // bottom sheet yang muncul cuma pas dibutuhkan — lihat blok render di
  // bawah. `isPhone` dipakai buat mutuskan APAKAH nyeleksi elemen di
  // kanvas otomatis buka sheet properti (di tablet/desktop nggak perlu,
  // panelnya kan sudah selalu kelihatan).
  const [mobileSheet, setMobileSheet] = useState<"none" | "pages" | "inspector">("none");
  const [isPhone, setIsPhone] = useState(false);

  useEffect(() => {
    const check = () => setIsPhone(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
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
      setPages(data?.pages.length ? data.pages : [createPage(templateId, 0)]);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [templateId]);

  // Zoom awal otomatis nyesuain lebar layar (sekali pas dibuka, bukan
  // tiap resize — biar nggak "melawan" zoom manual yang udah dipilih
  // admin pas lagi kerja) supaya di tablet/laptop kecil kanvas nggak
  // kepotong/kesempit gara-gara default 65% kefiksasi buat layar besar.
  // Lebar panel di sini HARUS cocok sama breakpoint Tailwind panel
  // beneran (lg=1024px: PdfInspector w-56 vs w-64).
  //
  // KHUSUS HP (<640px): SENGAJA TIDAK ikut logika "cari zoom yang muat
  // tanpa scroll" di bawah — kalau dipaksa muat, isinya (teks/gambar/
  // tabel) jadi kekecilan dan susah dibaca/diedit. Mending kanvas
  // di-scroll (sudah bisa, wrapper-nya overflow-auto) daripada semua
  // konten ikut menyusut — jadi tetap pakai default 65% yang sama kayak
  // tablet/desktop, bukan dihitung ulang.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth < 640) return;

    const isLarge = window.innerWidth >= 1024;
    const pageStripWidth = 164;
    const inspectorWidth = isLarge ? 256 : 224;
    const canvasPadding = 64; // p-8 kiri+kanan
    const safetyMargin = 32; // ruang buat scrollbar/napas visual
    const available = window.innerWidth - pageStripWidth - inspectorWidth - canvasPadding - safetyMargin;

    const bestFit = [...ZOOM_OPTIONS].reverse().find((z) => PAGE_WIDTH * z <= available);
    if (bestFit) setZoom(bestFit);
  }, []);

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
  const mutatePages = useCallback(
    (updater: (prev: PdfTemplatePage[]) => PdfTemplatePage[]) => {
      setPages(updater);
      setIsDirty(true);
      setMessage("");
    },
    []
  );

  const patchActivePage = useCallback(
    (patch: Partial<PdfTemplatePage>) => {
      mutatePages((prev) =>
        prev.map((page, i) => (i === activeIndex ? { ...page, ...patch } : page))
      );
    },
    [activeIndex, mutatePages]
  );

  // File storage hanya dihapus kalau BENAR-BENAR sudah tidak dipakai
  // elemen manapun lagi di template ini — "Duplikat Halaman" bisa
  // menyalin URL gambar yang sama ke halaman lain, jadi tidak boleh
  // asal hapus begitu satu elemen diganti/dihapus. Kegagalan hapus
  // storage sengaja tidak mengganggu alur edit (paling buruk file lama
  // nyangkut yatim, admin masih bisa lanjut kerja).
  const cleanupUnusedAsset = useCallback((url: string, nextPages: PdfTemplatePage[]) => {
    if (!collectImageUrls(nextPages).includes(url)) {
      deletePdfAsset(url).catch(() => {});
    }
  }, []);

  const patchElement = useCallback(
    (id: string, patch: Partial<PdfElement>) => {
      mutatePages((prev) => {
        const next = prev.map((page, i) =>
          i === activeIndex
            ? {
                ...page,
                elements: page.elements.map((el) =>
                  el.id === id ? ({ ...el, ...patch } as PdfElement) : el
                ),
              }
            : page
        );

        // "url" in patch: berarti ini ganti gambar (Ganti Gambar di
        // panel kanan), bukan sekadar geser/resize (drag hanya
        // mengirim x/y/width/height, tidak pernah "url").
        if ("url" in patch) {
          const oldElement = prev[activeIndex]?.elements.find((el) => el.id === id);
          const oldUrl = oldElement?.type === "image" ? oldElement.url : undefined;
          const newUrl = (patch as { url?: string }).url;
          if (oldUrl && oldUrl !== newUrl) cleanupUnusedAsset(oldUrl, next);
        }

        return next;
      });
    },
    [activeIndex, mutatePages, cleanupUnusedAsset]
  );

  const deleteElement = useCallback(
    (id: string) => {
      mutatePages((prev) => {
        const oldElement = prev[activeIndex]?.elements.find((el) => el.id === id);
        const next = prev.map((page, i) =>
          i === activeIndex
            ? { ...page, elements: page.elements.filter((el) => el.id !== id) }
            : page
        );
        if (oldElement?.type === "image" && oldElement.url) {
          cleanupUnusedAsset(oldElement.url, next);
        }
        return next;
      });
      setSelectedId(null);
    },
    [activeIndex, mutatePages, cleanupUnusedAsset]
  );

  // Nyeleksi elemen di kanvas — di HP juga langsung buka sheet properti
  // (di tablet/desktop nggak perlu, panelnya kan sudah selalu kelihatan
  // di samping kanvas).
  const handleSelectElement = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      if (isPhone && id) setMobileSheet("inspector");
    },
    [isPhone]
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
      setSelectedId(element.id);
    },
    [activeIndex, mutatePages]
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

      const element = { ...createElement("image"), url: res.url } as PdfElement;
      mutatePages((prev) =>
        prev.map((page, i) =>
          i === activeIndex ? { ...page, elements: [...page.elements, element] } : page
        )
      );
      setSelectedId(element.id);
    },
    [activeIndex, mutatePages]
  );

  // --- Halaman ---

  const addPage = useCallback(() => {
    mutatePages((prev) => [...prev, createPage(templateId, prev.length)]);
    setActiveIndex(pages.length);
    setSelectedId(null);
  }, [templateId, pages.length, mutatePages]);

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
      setSelectedId(null);
    },
    [templateId, mutatePages]
  );

  const deletePage = useCallback(
    (index: number) => {
      mutatePages((prev) => {
        const removedUrls = collectImageUrls([prev[index]]);
        const next = prev.filter((_, i) => i !== index);
        removedUrls.forEach((url) => cleanupUnusedAsset(url, next));
        return next;
      });
      // Jaga activeIndex tetap valid setelah halaman hilang.
      setActiveIndex((prev) => Math.max(0, prev >= index ? prev - 1 : prev));
      setSelectedId(null);
    },
    [mutatePages, cleanupUnusedAsset]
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
    const res = await saveTemplatePages(templateId, pages);
    if (res.success) {
      setIsDirty(false);
      setMessage(res.message);
      // Muat ulang supaya id halaman di state jadi UUID asli dari
      // database, bukan id sementara buatan klien.
      const fresh = await fetchTemplateWithPages(templateId);
      if (fresh?.pages.length) setPages(fresh.pages);
    } else {
      setMessage(res.message || "Gagal menyimpan.");
    }
    setIsSaving(false);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-400">
        <Loader2 className="animate-spin" size={22} />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-border overflow-hidden">
      {/* --- Bar atas --- */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            title="Kembali ke daftar template"
          >
            <ArrowLeft size={17} />
          </button>
          <h3 className="font-bold text-sm truncate">{templateName}</h3>
          {isDirty && (
            <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] font-bold">
              BELUM DISIMPAN
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs tabular-nums"
          >
            {ZOOM_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {Math.round(value * 100)}%
              </option>
            ))}
          </select>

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
      <div className="flex" style={{ height: "70vh" }}>
        <div className="hidden sm:block">
          <PdfPageStrip
            pages={pages}
            activeIndex={activeIndex}
            onSelectPage={(index) => {
              setActiveIndex(index);
              setSelectedId(null);
            }}
            onAddPage={addPage}
            onDuplicatePage={duplicatePage}
            onDeletePage={deletePage}
            onReorderPages={reorderPages}
          />
        </div>

        <div className="flex-1 overflow-auto bg-slate-300 p-3 sm:p-8 flex justify-center items-start">
          {activePage && (
            <PdfCanvas
              page={activePage}
              scale={zoom}
              selectedId={selectedId}
              onSelect={handleSelectElement}
              onChangeElement={(id, box) => patchElement(id, box)}
              onDeleteElement={deleteElement}
            />
          )}
        </div>

        {activePage && (
          <div className="hidden sm:block">
            <PdfInspector
              page={activePage}
              element={selectedElement}
              onChangeElement={patchElement}
              onDeleteElement={deleteElement}
              onChangePage={patchActivePage}
              selectedId={selectedId}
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

      {mobileSheet === "pages" && (
        <PdfMobileSheet title="Halaman" onClose={() => setMobileSheet("none")}>
          <PdfPageStrip
            variant="sheet"
            pages={pages}
            activeIndex={activeIndex}
            onSelectPage={(index) => {
              setActiveIndex(index);
              setSelectedId(null);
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
            setSelectedId(null);
          }}
        >
          <PdfInspector
            variant="sheet"
            page={activePage}
            element={selectedElement}
            onChangeElement={patchElement}
            onDeleteElement={deleteElement}
            onChangePage={patchActivePage}
            selectedId={selectedId}
            onSelectElement={setSelectedId}
            onReorderElements={reorderElements}
            onMoveElement={moveElement}
          />
        </PdfMobileSheet>
      )}
    </div>
  );
}
