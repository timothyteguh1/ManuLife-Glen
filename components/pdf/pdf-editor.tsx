"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Image as ImageIcon,
  Laptop,
  Loader2,
  Save,
  Square,
  Table as TableIcon,
  Type,
} from "lucide-react";
import type { PdfElement, PdfElementType, PdfTemplatePage } from "@/types";
import { collectImageUrls, createElement, createPage } from "@/lib/pdfTemplate";
import {
  deletePdfAsset,
  fetchTemplateWithPages,
  saveTemplatePages,
  uploadPdfAsset,
} from "@/controllers/pdfTemplateController";
import { PdfCanvas } from "./pdf-canvas";
import { PdfInspector } from "./pdf-inspector";
import { PdfPageStrip } from "./pdf-page-strip";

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
      {/* Disembunyikan di mobile bareng kanvas — tombolnya nambah elemen
          ke halaman yang aktif, percuma diklik kalau kanvasnya sendiri
          nggak kelihatan (guard di bawah header). */}
      <div className="hidden sm:flex items-center gap-1.5 px-4 py-2 border-b border-slate-200 bg-slate-50">
        <span className="text-[11px] font-semibold text-slate-400 mr-1">Tambah:</span>
        {TOOLS.map(({ type, label, icon: Icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => addElement(type)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 transition-colors hover:border-primary hover:text-primary"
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
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 transition-colors hover:border-primary hover:text-primary disabled:opacity-50"
        >
          {isUploadingImage ? (
            <Loader2 size={13} className="animate-spin" />
          ) : (
            <ImageIcon size={13} />
          )}
          {isUploadingImage ? "Mengunggah..." : "Gambar"}
        </button>
      </div>

      {/* Kanvas 3-panel (halaman | kanvas | properti) butuh lebar layar
          yang cukup lebar — di bawah breakpoint sm (640px) panelnya
          numpuk/kepotong dan nggak kepakai. Batas 640px sengaja di
          bawah lebar iPad manapun (Mini 744px ke atas) supaya admin
          yang desain dari iPad tidak kena guard ini, cuma HP. */}
      <div className="sm:hidden flex flex-col items-center justify-center gap-3 py-20 px-6 text-center">
        <Laptop size={28} className="text-slate-300" />
        <p className="text-sm font-medium text-slate-600">
          Editor ini butuh layar lebih lebar
        </p>
        <p className="text-xs text-slate-400 max-w-xs">
          Buka dari tablet (mode lanskap) atau laptop untuk menyusun halaman
          template. Aman dilihat di HP, cuma belum bisa diedit di sini.
        </p>
      </div>

      {/* --- Area kerja: daftar halaman | kanvas | properti --- */}
      <div className="hidden sm:flex" style={{ height: "70vh" }}>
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

        <div className="flex-1 overflow-auto bg-slate-300 p-8 flex justify-center items-start">
          {activePage && (
            <PdfCanvas
              page={activePage}
              scale={zoom}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChangeElement={(id, box) => patchElement(id, box)}
              onDeleteElement={deleteElement}
            />
          )}
        </div>

        {activePage && (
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
        )}
      </div>
    </div>
  );
}
