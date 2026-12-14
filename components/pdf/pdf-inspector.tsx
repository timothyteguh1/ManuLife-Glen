"use client";

import { useRef, useState } from "react";
import { Copy, Loader2, Trash2, Upload } from "lucide-react";
import type { PdfElement, PdfPageType, PdfTemplatePage } from "@/types";
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  PDF_FONTS,
  PLACEHOLDER_TOKENS,
  clampPosition,
  clampSize,
  pdfFontCss,
} from "@/lib/pdfTemplate";
import { uploadPdfAsset } from "@/controllers/pdfTemplateController";
import { PdfLayersPanel, type LayerMoveDirection } from "./pdf-layers-panel";
import { PdfAlignBar, type AlignAction, type DistributeAxis } from "./pdf-align-bar";

// ============================================================
// Panel properti elemen terpilih (sisi kanan editor)
// ============================================================
// Memakai native input/select + Tailwind, mengikuti pola form admin
// padat yang sudah ada di components/calculator/schema-editor.tsx.

// Tabel hasil kalkulasi selalu 7 kolom (MP + Bruto/Netto x Plan A/B/C)
// dengan angka rupiah yang bisa sampai belasan karakter — kotak tabel
// manual biasa (default 480px, cocok buat tabel 2 kolom) kepasang gitu
// aja bakal langsung kesempitan dan teksnya kepotong/numpuk.
// 680 sempat dicoba tapi masih kepotong buat angka Plan C (bisa ratusan
// juta, mis. "Rp345.150.000") — dinaikkan mendekati lebar penuh halaman
// A4 (794px) supaya cukup ruang bahkan untuk kolom Netto yang tebal.
const CALCULATION_TABLE_MIN_WIDTH = 740;

const inputClass =
  "w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs transition-colors focus:border-primary outline-none";
const labelClass = "text-[11px] font-semibold text-slate-500 block mb-1";
const numberClass = `${inputClass} tabular-nums`;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      {children}
    </div>
  );
}

// Input warna: kotak warna + kolom hex, supaya admin bisa menempel
// kode warna brand secara persis, bukan hanya main-main color picker.
function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-9 shrink-0 rounded border border-slate-200 bg-white p-0.5"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} font-mono uppercase`}
        />
      </div>
    </Field>
  );
}

interface PdfInspectorProps {
  page: PdfTemplatePage;
  element: PdfElement | null;
  onChangeElement: (id: string, patch: Partial<PdfElement>) => void;
  onDeleteElement: (id: string) => void;
  onDuplicateElement?: (id: string) => void;
  onChangePage: (patch: Partial<PdfTemplatePage>) => void;
  selectedId: string | null;
  onSelectElement: (id: string) => void;
  onReorderElements: (fromIndex: number, toIndex: number) => void;
  onMoveElement: (id: string, direction: LayerMoveDirection) => void;
  // Jumlah elemen terpilih. >1 = panel "N elemen dipilih" menggantikan
  // panel properti satu elemen.
  selectionCount?: number;
  onAlign?: (action: AlignAction) => void;
  onDistribute?: (axis: DistributeAxis) => void;
  onDeleteSelection?: () => void;
  onDuplicateSelection?: () => void;
  // "sidebar" (default): panel kanan permanen di editor tablet/desktop.
  // "sheet": dipakai di dalam PdfMobileSheet (mode HP) — isi/logic sama
  // persis, cuma pembungkus terluarnya full-width tanpa lebar/border tetap.
  variant?: "sidebar" | "sheet" | "panel";
}

export function PdfInspector({
  page,
  element,
  onChangeElement,
  onDeleteElement,
  onDuplicateElement,
  onChangePage,
  selectedId,
  onSelectElement,
  onReorderElements,
  onMoveElement,
  selectionCount = 0,
  onAlign,
  onDistribute,
  onDeleteSelection,
  onDuplicateSelection,
  variant = "sidebar",
}: PdfInspectorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  // `patch` sengaja longgar tipenya: pemanggilnya sudah tahu elemen apa
  // yang sedang diedit (dijaga oleh cabang switch di bawah).
  const patch = (data: Record<string, unknown>) => {
    if (element) onChangeElement(element.id, data as Partial<PdfElement>);
  };

  // Mengosongkan kolom angka menghasilkan Number("") = 0, dan mengetik
  // "-" menghasilkan NaN — NaN membuat elemen hilang dari halaman dan
  // tersimpan sebagai null di JSONB. Jatuhkan ke 0 supaya tidak terjadi.
  const num = (raw: string) => {
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
  };

  const handleUpload = async (file: File) => {
    setIsUploading(true);
    setUploadError("");
    const res = await uploadPdfAsset(file);
    if (res.success && res.url) {
      patch({ url: res.url });
    } else {
      setUploadError(res.message || "Gagal mengunggah gambar.");
    }
    setIsUploading(false);
  };

  return (
    <aside
      className={
        variant === "sheet"
          ? "w-full bg-white"
          : variant === "panel"
            ? "w-full h-full bg-slate-50 overflow-y-auto"
            : "w-56 lg:w-64 shrink-0 bg-slate-50 border-l border-slate-200 overflow-y-auto"
      }
    >
      {/* --- Properti halaman: selalu tampil, tidak tergantung seleksi --- */}
      <div className="p-3 border-b border-slate-200 space-y-2.5">
        <h4 className="text-xs font-bold text-slate-700">Halaman</h4>

        <Field label="Jenis Halaman">
          <select
            value={page.page_type}
            onChange={(e) => onChangePage({ page_type: e.target.value as PdfPageType })}
            className={inputClass}
          >
            <option value="design">Desain biasa</option>
            <option value="calculation_result">Hasil kalkulasi</option>
          </select>
        </Field>

        <ColorField
          label="Warna Latar"
          value={page.background_color}
          onChange={(background_color) => onChangePage({ background_color })}
        />
      </div>

      <PdfLayersPanel
        elements={page.elements}
        selectedId={selectedId}
        onSelect={onSelectElement}
        onReorder={onReorderElements}
        onMove={onMoveElement}
      />

      {/* --- Properti elemen terpilih --- */}
      {selectionCount > 1 ? (
        <div className="p-3 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-700">{selectionCount} elemen dipilih</h4>
            <div className="flex items-center gap-0.5">
              {onDuplicateSelection && (
                <button
                  type="button"
                  onClick={onDuplicateSelection}
                  aria-label="Duplikat elemen terpilih"
                  title="Duplikat (Ctrl/⌘+D)"
                  className="p-1 pointer-coarse:p-2.5 text-slate-400 hover:text-primary transition-colors"
                >
                  <Copy size={14} />
                </button>
              )}
              {onDeleteSelection && (
                <button
                  type="button"
                  onClick={onDeleteSelection}
                  aria-label="Hapus elemen terpilih"
                  title="Hapus (Delete)"
                  className="p-1 pointer-coarse:p-2.5 text-slate-400 hover:text-red-500 transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
          {onAlign && onDistribute && (
            <PdfAlignBar count={selectionCount} onAlign={onAlign} onDistribute={onDistribute} />
          )}
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Geser salah satunya untuk memindahkan semuanya. Shift+klik untuk menambah atau
            mengurangi pilihan.
          </p>
        </div>
      ) : !element ? (
        <p className="p-3 text-xs text-slate-400 leading-relaxed">
          Klik salah satu elemen di halaman untuk mengubah isi, warna, posisi, dan ukurannya.
        </p>
      ) : (
        <div className="p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-700">
              {element.type === "text"
                ? "Teks"
                : element.type === "image"
                  ? "Gambar"
                  : element.type === "shape"
                    ? "Bentuk"
                    : "Tabel"}
            </h4>
            <div className="flex items-center gap-0.5">
              {onDuplicateElement && (
                <button
                  type="button"
                  onClick={() => onDuplicateElement(element.id)}
                  aria-label="Duplikat elemen"
                  title="Duplikat elemen (Ctrl/⌘+D)"
                  className="p-1 pointer-coarse:p-2.5 text-slate-400 hover:text-primary transition-colors"
                >
                  <Copy size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onDeleteElement(element.id)}
                aria-label="Hapus elemen"
                className="p-1 pointer-coarse:p-2.5 text-slate-400 hover:text-red-500 transition-colors"
                title="Hapus elemen (Delete)"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {onAlign && onDistribute && (
            <PdfAlignBar count={1} onAlign={onAlign} onDistribute={onDistribute} />
          )}

          {/* Posisi & ukuran — sama untuk semua jenis elemen. X/Y lewat
              clampPosition() (ukuran tetap, posisi yang mengalah), Lebar/
              Tinggi lewat clampSize() (posisi tetap, ukuran yang mengalah)
              — DUA fungsi beda, bukan satu, supaya ganti Lebar tidak
              diam-diam menggeser X yang tidak disentuh sama sekali. Atribut
              HTML `max` di bawah cuma penanda visual untuk spinner, TIDAK
              mencegah pengetikan manual melebihi batas — makanya tetap
              perlu clamp di JS. */}
          <div className="grid grid-cols-2 gap-2">
            <Field label="X">
              <input
                type="number"
                value={Math.round(element.x)}
                onChange={(e) =>
                  patch(
                    clampPosition({
                      x: num(e.target.value),
                      y: element.y,
                      width: element.width,
                      height: element.height,
                    })
                  )
                }
                max={PAGE_WIDTH}
                className={numberClass}
              />
            </Field>
            <Field label="Y">
              <input
                type="number"
                value={Math.round(element.y)}
                onChange={(e) =>
                  patch(
                    clampPosition({
                      x: element.x,
                      y: num(e.target.value),
                      width: element.width,
                      height: element.height,
                    })
                  )
                }
                max={PAGE_HEIGHT}
                className={numberClass}
              />
            </Field>
            <Field label="Lebar">
              <input
                type="number"
                value={Math.round(element.width)}
                onChange={(e) =>
                  patch(
                    clampSize({
                      x: element.x,
                      y: element.y,
                      width: num(e.target.value),
                      height: element.height,
                    })
                  )
                }
                max={PAGE_WIDTH - element.x}
                className={numberClass}
              />
            </Field>
            <Field label="Tinggi">
              <input
                type="number"
                value={Math.round(element.height)}
                onChange={(e) =>
                  patch(
                    clampSize({
                      x: element.x,
                      y: element.y,
                      width: element.width,
                      height: num(e.target.value),
                    })
                  )
                }
                className={numberClass}
              />
            </Field>
          </div>

          {/* Transparansi — berlaku untuk semua jenis elemen (mis. gambar
              latar dipudarkan supaya teks di atasnya terbaca). */}
          <Field label={`Transparansi (${Math.round((element.opacity ?? 1) * 100)}%)`}>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round((element.opacity ?? 1) * 100)}
              onChange={(e) => patch({ opacity: Number(e.target.value) / 100 })}
              aria-label="Transparansi elemen"
              className="w-full accent-primary pointer-coarse:h-8"
            />
          </Field>

          {element.type === "text" && (
            <>
              <Field label="Isi Teks">
                <textarea
                  value={element.content}
                  onChange={(e) => patch({ content: e.target.value })}
                  rows={3}
                  className={`${inputClass} resize-y`}
                />
              </Field>

              {/* Placeholder tinggal diklik, tidak perlu hafal namanya. */}
              <div>
                <span className={labelClass}>Sisipkan data otomatis</span>
                <div className="flex flex-wrap gap-1">
                  {PLACEHOLDER_TOKENS.map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => patch({ content: `${element.content}{{${token}}}` })}
                      className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-mono transition-colors hover:bg-primary/20"
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </div>

              <Field label="Font">
                <select
                  value={element.fontFamily ?? "jakarta"}
                  onChange={(e) => patch({ fontFamily: e.target.value })}
                  className={inputClass}
                  style={{ fontFamily: pdfFontCss(element.fontFamily) }}
                >
                  {PDF_FONTS.map((font) => (
                    <option key={font.key} value={font.key} style={{ fontFamily: font.css }}>
                      {font.label}
                    </option>
                  ))}
                </select>
              </Field>

              <div className="grid grid-cols-2 gap-2">
                <Field label="Ukuran">
                  <input
                    type="number"
                    value={element.fontSize}
                    onChange={(e) => patch({ fontSize: num(e.target.value) })}
                    min={6}
                    className={numberClass}
                  />
                </Field>
                <Field label="Perataan">
                  <select
                    value={element.align}
                    onChange={(e) => patch({ align: e.target.value })}
                    className={inputClass}
                  >
                    <option value="left">Kiri</option>
                    <option value="center">Tengah</option>
                    <option value="right">Kanan</option>
                  </select>
                </Field>
                <Field label="Ketebalan">
                  <select
                    value={element.fontWeight}
                    onChange={(e) => patch({ fontWeight: e.target.value })}
                    className={inputClass}
                  >
                    <option value="normal">Normal</option>
                    <option value="bold">Tebal</option>
                  </select>
                </Field>
                <Field label="Gaya">
                  <select
                    value={element.fontStyle}
                    onChange={(e) => patch({ fontStyle: e.target.value })}
                    className={inputClass}
                  >
                    <option value="normal">Normal</option>
                    <option value="italic">Miring</option>
                  </select>
                </Field>
              </div>

              <ColorField
                label="Warna Teks"
                value={element.color}
                onChange={(color) => patch({ color })}
              />
            </>
          )}

          {element.type === "image" && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUpload(file);
                  // Reset supaya memilih file yang sama dua kali tetap memicu onChange.
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={isUploading}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-primary/10 text-primary text-xs font-semibold transition-colors hover:bg-primary/20 disabled:opacity-50"
              >
                {isUploading ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Upload size={13} />
                )}
                {element.url ? "Ganti Gambar" : "Unggah Gambar"}
              </button>
              {uploadError && (
                <p className="text-[11px] font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg p-2 leading-relaxed">
                  {uploadError}
                </p>
              )}

              <Field label="Penyesuaian">
                <select
                  value={element.objectFit}
                  onChange={(e) => patch({ objectFit: e.target.value })}
                  className={inputClass}
                >
                  <option value="cover">Penuhi kotak (crop)</option>
                  <option value="contain">Muat seluruhnya</option>
                </select>
              </Field>
              <Field label="Sudut Melengkung">
                <input
                  type="number"
                  value={element.radius}
                  onChange={(e) => patch({ radius: num(e.target.value) })}
                  min={0}
                  className={numberClass}
                />
              </Field>
            </>
          )}

          {element.type === "shape" && (
            <>
              <Field label="Jenis Bentuk">
                <select
                  value={element.shape}
                  onChange={(e) => patch({ shape: e.target.value })}
                  className={inputClass}
                >
                  <option value="rect">Kotak</option>
                  <option value="circle">Lingkaran</option>
                  <option value="line">Garis</option>
                </select>
              </Field>

              <ColorField
                label={element.shape === "line" ? "Warna Garis" : "Warna Isi"}
                value={element.fill}
                onChange={(fill) => patch({ fill })}
              />

              {element.shape === "rect" && (
                <Field label="Sudut Melengkung">
                  <input
                    type="number"
                    value={element.radius}
                    onChange={(e) => patch({ radius: num(e.target.value) })}
                    min={0}
                    className={numberClass}
                  />
                </Field>
              )}

              <Field label={element.shape === "line" ? "Tebal Garis" : "Tebal Garis Tepi"}>
                <input
                  type="number"
                  value={element.borderWidth}
                  onChange={(e) => patch({ borderWidth: num(e.target.value) })}
                  min={0}
                  className={numberClass}
                />
              </Field>

              {element.shape !== "line" && element.borderWidth > 0 && (
                <ColorField
                  label="Warna Garis Tepi"
                  value={element.borderColor}
                  onChange={(borderColor) => patch({ borderColor })}
                />
              )}
            </>
          )}

          {element.type === "table" && (
            <>
              <Field label="Sumber Data">
                <select
                  value={element.dataSource}
                  onChange={(e) => {
                    const dataSource = e.target.value;
                    const patchData: Record<string, unknown> = { dataSource };
                    // Baru dipindah ke "calculation" dan masih sempit?
                    // Lebarkan otomatis biar nggak langsung mepet —
                    // admin tetap bebas menyesuaikan lagi lewat kolom Lebar.
                    if (dataSource === "calculation" && element.width < CALCULATION_TABLE_MIN_WIDTH) {
                      patchData.width = Math.min(CALCULATION_TABLE_MIN_WIDTH, PAGE_WIDTH - element.x);
                    }
                    patch(patchData);
                  }}
                  className={inputClass}
                >
                  <option value="manual">Diketik manual</option>
                  <option value="calculation">Hasil kalkulasi agent</option>
                </select>
              </Field>

              {element.dataSource === "calculation" ? (
                <>
                  {/* Tampilan tabel kalkulasi TERKUNCI — niru persis tabel
                      "Perbandingan Plan A, B, C" di kalkulator agent (header
                      2 tingkat, warna per-Plan, Netto tebal). Karena itu
                      kontrol warna/isi manual di bawah disembunyikan —
                      semuanya sudah otomatis, tidak perlu (dan tidak bisa)
                      diubah lagi lewat sini. */}
                  <p className="text-[11px] text-slate-500 leading-relaxed bg-amber-50 border border-amber-200 rounded-lg p-2">
                    Tampilan ikut format baku (header Plan A/B/C berwarna,
                    sama seperti di kalkulator agent). Saat agent export PDF,
                    isinya otomatis diisi hasil hitungannya.
                    <br />
                    <strong>Tinggi cuma perkiraan</strong> — jumlah baris beda-beda
                    tergantung data klien agent (bisa 2, bisa 8 baris), jadi
                    tabel akan otomatis lebih tinggi/pendek dari kotak yang
                    kelihatan di sini. Sisakan ruang kosong di bawahnya supaya
                    tidak menabrak elemen lain kalau barisnya ternyata lebih
                    banyak. Lebar tetap dikunci sesuai yang diatur di atas.
                  </p>

                  <Field label="Ukuran Font">
                    <input
                      type="number"
                      value={element.fontSize}
                      onChange={(e) => patch({ fontSize: num(e.target.value) })}
                      min={6}
                      className={numberClass}
                    />
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Isi Tabel">
                    {/* Diedit sebagai teks: satu baris per baris tabel, antar
                        kolom dipisah tanda "|". Jauh lebih cepat daripada
                        grid sel-per-sel untuk tabel sederhana. */}
                    <textarea
                      value={element.rows.map((row) => row.join(" | ")).join("\n")}
                      onChange={(e) =>
                        patch({
                          rows: e.target.value
                            .split("\n")
                            .map((line) => line.split("|").map((cell) => cell.trim())),
                        })
                      }
                      rows={5}
                      className={`${inputClass} font-mono resize-y`}
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Satu baris = satu baris tabel, pisahkan kolom dengan tanda |
                    </p>
                  </Field>

                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={element.headerRow}
                      onChange={(e) => patch({ headerRow: e.target.checked })}
                      className="accent-primary"
                    />
                    Baris pertama jadi header
                  </label>

                  <Field label="Ukuran Font">
                    <input
                      type="number"
                      value={element.fontSize}
                      onChange={(e) => patch({ fontSize: num(e.target.value) })}
                      min={6}
                      className={numberClass}
                    />
                  </Field>

                  <ColorField
                    label="Warna Teks"
                    value={element.color}
                    onChange={(color) => patch({ color })}
                  />
                  <ColorField
                    label="Latar Header"
                    value={element.headerFill}
                    onChange={(headerFill) => patch({ headerFill })}
                  />
                  <ColorField
                    label="Teks Header"
                    value={element.headerColor}
                    onChange={(headerColor) => patch({ headerColor })}
                  />
                  <ColorField
                    label="Warna Garis"
                    value={element.borderColor}
                    onChange={(borderColor) => patch({ borderColor })}
                  />
                </>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
