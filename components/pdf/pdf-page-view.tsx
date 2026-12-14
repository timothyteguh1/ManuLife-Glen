"use client";

import type { CSSProperties } from "react";
import type { PdfElement, PdfExportContext, PdfTemplatePage, Plan } from "@/types";
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  resolvePlaceholders,
  buildCalculationTableRows,
  pdfFontCss,
  type CalculationCellValue,
  type CalculationTableRow,
} from "@/lib/pdfTemplate";

// ============================================================
// Renderer satu halaman A4 — SATU-SATUNYA tempat elemen digambar.
// ============================================================
// Dipakai di tiga tempat: kanvas editor admin, thumbnail daftar
// halaman, dan halaman print milik agent. Jangan bikin renderer kedua —
// begitu ada dua, tampilan editor dan hasil cetak pasti akan berbeda.
//
// Semua gaya ditulis sebagai inline style dengan warna hex literal dari
// data elemen, BUKAN class Tailwind / token oklch dari globals.css.
// Alasannya: oklch() belum konsisten dirender mesin cetak browser dan
// bisa berubah warna di PDF hasil.

interface PdfPageViewProps {
  page: PdfTemplatePage;
  // Data agent untuk mengisi placeholder & tabel kalkulasi. null saat
  // di editor admin (placeholder tampil apa adanya sebagai {{token}}).
  ctx?: PdfExportContext | null;
  // true HANYA di editor admin & thumbnail: tabel hasil kalkulasi diisi
  // angka contoh supaya admin bisa mengatur tata letaknya. Default false —
  // halaman cetak agent tidak pernah boleh menampilkan angka contoh.
  preview?: boolean;
  // Pengecilan tampilan (1 = ukuran cetak asli). Dipakai untuk zoom
  // editor & thumbnail. Tidak mengubah data, murni visual.
  scale?: number;
  className?: string;
  // Editor saja: elemen yang sedang diedit langsung di kanvas tidak
  // digambar di sini (kotak ketiknya yang menggantikan), supaya teks
  // tidak tampil dobel. Tidak pernah dipakai di halaman cetak.
  hiddenElementId?: string | null;
}

export function PdfPageView({
  page,
  ctx = null,
  preview = false,
  scale = 1,
  className,
  hiddenElementId = null,
}: PdfPageViewProps) {
  return (
    // Pembungkus luar mengambil ruang layout sesuai ukuran TERSKALA,
    // supaya halaman yang di-zoom tidak menyisakan ruang kosong.
    <div
      className={className}
      style={{
        width: PAGE_WIDTH * scale,
        height: PAGE_HEIGHT * scale,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: PAGE_WIDTH,
          height: PAGE_HEIGHT,
          position: "relative",
          overflow: "hidden",
          backgroundColor: page.background_color || "#FFFFFF",
          transform: scale === 1 ? undefined : `scale(${scale})`,
          transformOrigin: "top left",
          // Pastikan warna latar & blok warna ikut tercetak, tidak
          // dihilangkan browser demi hemat tinta.
          printColorAdjust: "exact",
          WebkitPrintColorAdjust: "exact",
        } as CSSProperties}
      >
        {page.elements.map((element) =>
          element.id === hiddenElementId ? null : (
            <PdfElementView key={element.id} element={element} ctx={ctx} preview={preview} />
          )
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Satu elemen. Posisi & ukuran selalu absolut terhadap halaman.
// ------------------------------------------------------------
function PdfElementView({
  element,
  ctx,
  preview,
}: {
  element: PdfElement;
  ctx: PdfExportContext | null;
  preview: boolean;
}) {
  const box: CSSProperties = {
    position: "absolute",
    left: element.x,
    top: element.y,
    width: element.width,
    height: element.height,
    opacity: element.opacity ?? 1,
  };

  switch (element.type) {
    case "text":
      return (
        <div
          style={{
            ...box,
            fontFamily: pdfFontCss(element.fontFamily),
            fontSize: element.fontSize,
            fontWeight: element.fontWeight,
            fontStyle: element.fontStyle,
            color: element.color,
            textAlign: element.align,
            lineHeight: element.lineHeight,
            // Hormati enter yang diketik admin, dan pastikan kata panjang
            // tetap terbungkus di dalam kotaknya, tidak meluber.
            whiteSpace: "pre-wrap",
            overflowWrap: "break-word",
          }}
        >
          {resolvePlaceholders(element.content, ctx)}
        </div>
      );

    case "image":
      // Elemen gambar yang belum dipilih file-nya tampil sebagai kotak
      // putus-putus di editor, dan TIDAK menyisakan kotak aneh di hasil
      // cetak (border-nya ikut, tapi ini kondisi yang jelas terlihat
      // admin sebelum menyimpan).
      if (!element.url) {
        return (
          <div
            style={{
              ...box,
              border: "1px dashed #CBD5E1",
              borderRadius: element.radius,
              backgroundColor: "#F8FAFC",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#94A3B8",
              fontSize: 12,
            }}
          >
            Belum ada gambar
          </div>
        );
      }
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={element.url}
          alt=""
          style={{
            ...box,
            objectFit: element.objectFit,
            borderRadius: element.radius,
          }}
        />
      );

    case "shape": {
      if (element.shape === "line") {
        // Garis: dirender sebagai batang setinggi borderWidth (minimal 1px)
        // yang dipusatkan vertikal di dalam kotak elemen, supaya tetap
        // gampang diseleksi & digeser walau visualnya tipis.
        const thickness = Math.max(1, element.borderWidth);
        return (
          <div style={{ ...box, display: "flex", alignItems: "center" }}>
            <div
              style={{
                width: "100%",
                height: thickness,
                backgroundColor: element.fill,
              }}
            />
          </div>
        );
      }
      return (
        <div
          style={{
            ...box,
            backgroundColor: element.fill,
            borderRadius: element.shape === "circle" ? "50%" : element.radius,
            border:
              element.borderWidth > 0
                ? `${element.borderWidth}px solid ${element.borderColor}`
                : undefined,
            // Border digambar ke dalam supaya ukuran visual sama persis
            // dengan angka width/height yang diatur admin di inspector.
            boxSizing: "border-box",
          }}
        />
      );
    }

    case "table": {
      if (element.dataSource === "calculation") {
        // TINGGI SENGAJA TIDAK DIPAKAI (height: "auto"). Jumlah baris
        // hasil kalkulasi tergantung data klien (usia, dsb) — bisa 2
        // baris, bisa 8 baris — jadi tidak pernah ada satu angka Tinggi
        // yang selalu pas. Kalau tingginya dikunci & di-overflow:hidden
        // seperti tabel manual, baris yang lebih banyak dari perkiraan
        // admin akan ke-crop DIAM-DIAM tanpa peringatan apapun — itu
        // yang sempat kejadian pas testing. Lebar tetap dari element.width.
        return (
          <div style={{ ...box, height: "auto" }}>
            <CalculationResultTable fontSize={element.fontSize} ctx={ctx} preview={preview} />
          </div>
        );
      }

      const rows = element.rows;
      const bodyStart = element.headerRow ? 1 : 0;

      return (
        <div style={{ ...box, overflow: "hidden" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: element.fontSize,
              color: element.color,
              // Angka rata rapi antar baris — sesuai standar project
              // untuk semua angka yang bisa berubah nilainya.
              fontVariantNumeric: "tabular-nums",
              // "fixed" dipertahankan (kolom dibagi rata) — dipasangkan
              // dengan maxWidth:0 + ellipsis di tiap sel (lihat di bawah)
              // supaya kalau ada kolom yang kesempitan, teksnya dipotong
              // rapi dengan "…" DI DALAM kolomnya sendiri, bukan meluber
              // nembus ke kolom sebelah seperti sebelumnya. "auto" tidak
              // dipakai karena trik ellipsis ini cuma bekerja pas dengan
              // "fixed" — dengan "auto" tabel malah bisa melebar sendiri
              // melewati batas kotaknya.
              tableLayout: "fixed",
            }}
          >
            {element.headerRow && rows.length > 0 && (
              <thead>
                <tr>
                  {rows[0].map((cell, colIndex) => (
                    <th
                      key={colIndex}
                      style={{
                        backgroundColor: element.headerFill,
                        color: element.headerColor,
                        border: `1px solid ${element.borderColor}`,
                        padding: "6px 8px",
                        textAlign: colIndex === 0 ? "left" : "right",
                        fontWeight: "bold",
                        // Angka rupiah punya spasi tak-terpisah (non-breaking)
                        // setelah "Rp" sehingga TIDAK BISA dipotong baris.
                        // Kalau kolomnya kebetulan lebih sempit dari teksnya,
                        // ini memotong rapi dengan "…" — daripada meluber
                        // nembus ke sel sebelah dan kelihatan tabrakan.
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        textOverflow: "ellipsis",
                        maxWidth: 0, // paksa overflow dihitung dari lebar kolom asli, bukan lebar konten
                      }}
                    >
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rows.slice(bodyStart).map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, colIndex) => (
                    <td
                      key={colIndex}
                      style={{
                        border: `1px solid ${element.borderColor}`,
                        padding: "6px 8px",
                        textAlign: colIndex === 0 ? "left" : "right",
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        textOverflow: "ellipsis",
                        maxWidth: 0,
                      }}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  }
}

// ============================================================
// Tabel hasil kalkulasi — TAMPILAN TERKUNCI
// ============================================================
// Niru persis tabel "Perbandingan Plan A, B, C" di kalkulator agent
// (app/(agent)/agent/calculator/page.tsx, ~baris 334-385): header 2
// tingkat, warna per-Plan (biru/ungu/hijau), Netto ditebalkan. Sengaja
// tidak dibuat bisa dikustom warnanya lewat inspector — tujuannya sama
// persis dengan aslinya, bukan tabel generik dengan data kalkulasi.
const PLAN_STYLES: Record<Plan, { header: string; subBg: string; subText: string; rowBg: string }> = {
  A: { header: "#2563EB", subBg: "#DBEAFE", subText: "#1E40AF", rowBg: "#EFF6FF" },
  B: { header: "#7C3AED", subBg: "#EDE9FE", subText: "#5B21B6", rowBg: "#F5F3FF" },
  C: { header: "#059669", subBg: "#D1FAE5", subText: "#065F46", rowBg: "#ECFDF5" },
};
const PLANS: Plan[] = ["A", "B", "C"];
const TABLE_BORDER = "#E2E8F0";

// Kolom MP dapat jatah tetap, sisanya (88%) DIBAGI SESUAI PANJANG ISI
// tiap kolom — BUKAN rata 6 kolom sama besar. Alasannya: angka Plan C
// (mis. "Rp345.150.000") jauh lebih panjang dari Plan A (mis.
// "Rp9.200.000"), jadi kalau dibagi rata, kolom Plan C selalu kesempitan
// dan kepotong "…" walau kolom Plan A masih longgar — persis bug yang
// kelihatan di testing. Bobot dihitung dari panjang teks TERPANJANG di
// tiap kolom (termasuk label header "Bruto"/"Netto").
const MP_COL_PERCENT = 12;
const VALUE_AREA_PERCENT = 100 - MP_COL_PERCENT;

// Kolom Netto dicetak TEBAL (fontWeight bold) — angka digit yang sama
// tetap lebih LEBAR secara visual saat tebal dibanding yang normal.
// Tanpa bobot ekstra ini, kolom Netto tetap paling gampang kepotong
// walau jumlah karakternya sama persis dengan kolom Bruto sebelahnya.
const BOLD_WIDTH_BONUS = 1.12;

function cellTextLength(cell: CalculationCellValue, isBold: boolean): number {
  const len =
    cell.kind === "value" ? cell.text.length : cell.kind === "na" ? "N/A".length : "—".length;
  return isBold ? len * BOLD_WIDTH_BONUS : len;
}

// Kembalikan lebar (dalam %) untuk tiap kolom nilai (kunci "A-bruto",
// dst), proporsional terhadap kebutuhan ruangnya masing-masing.
function computeValueColumnWidths(rows: CalculationTableRow[]): Record<string, number> {
  const maxLen: Record<string, number> = {};
  let totalLen = 0;

  PLANS.forEach((plan) => {
    (["bruto", "netto"] as const).forEach((key) => {
      const isBold = key === "netto"; // samakan dengan fontWeight sel Netto di bawah
      const headerLabel = key === "bruto" ? "Bruto" : "Netto";
      const longest = Math.max(
        cellTextLength({ kind: "value", text: headerLabel }, isBold),
        ...rows.map((row) => cellTextLength(row.perPlan[plan][key], isBold))
      );
      maxLen[`${plan}-${key}`] = longest;
      totalLen += longest;
    });
  });

  const widths: Record<string, number> = {};
  Object.entries(maxLen).forEach(([key, len]) => {
    widths[key] = (len / totalLen) * VALUE_AREA_PERCENT;
  });
  return widths;
}

// Sel yang aman dari overflow: kalau kolomnya kebetulan kesempitan,
// dipotong rapi dengan "…" di dalam kolomnya sendiri — bukan meluber ke
// kolom sebelah seperti bug yang pernah terjadi di tabel generik.
const safeCellStyle: CSSProperties = {
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
  maxWidth: 0,
};

function CalculationCell({ value }: { value: CalculationCellValue }) {
  if (value.kind === "empty") return <span style={{ color: "#CBD5E1" }}>—</span>;
  if (value.kind === "na")
    return (
      <span
        style={{
          display: "inline-block",
          padding: "1px 6px",
          borderRadius: 4,
          backgroundColor: "#FEF3C7",
          color: "#B45309",
          fontSize: "0.85em",
          fontWeight: "bold",
        }}
      >
        N/A
      </span>
    );
  return <>{value.text}</>;
}

function CalculationResultTable({
  fontSize,
  ctx,
  preview,
}: {
  fontSize: number;
  ctx: PdfExportContext | null;
  preview: boolean;
}) {
  const rows = buildCalculationTableRows(ctx?.result ?? null, { preview });
  const colWidths = computeValueColumnWidths(rows);

  return (
    <table
      style={{
        width: "100%",
        // Tinggi SENGAJA tidak diset — biar tabel setinggi kontennya
        // sendiri (jumlah baris berbeda tiap klien), lihat catatan di
        // pemanggilnya (PdfElementView, cabang dataSource: "calculation").
        borderCollapse: "collapse",
        tableLayout: "fixed",
        fontSize,
        fontVariantNumeric: "tabular-nums",
        color: "#0F172A",
      }}
    >
      <colgroup>
        <col style={{ width: `${MP_COL_PERCENT}%` }} />
        {PLANS.flatMap((plan) => [
          <col key={`${plan}-bruto`} style={{ width: `${colWidths[`${plan}-bruto`]}%` }} />,
          <col key={`${plan}-netto`} style={{ width: `${colWidths[`${plan}-netto`]}%` }} />,
        ])}
      </colgroup>
      <thead>
        <tr>
          <th
            rowSpan={2}
            style={{
              ...safeCellStyle,
              backgroundColor: "#F1F5F9",
              border: `1px solid ${TABLE_BORDER}`,
              padding: "5px 6px",
              textAlign: "left",
              fontWeight: "bold",
            }}
          >
            MP
          </th>
          {PLANS.map((plan) => (
            <th
              key={plan}
              colSpan={2}
              style={{
                backgroundColor: PLAN_STYLES[plan].header,
                color: "#FFFFFF",
                border: `1px solid ${PLAN_STYLES[plan].header}`,
                padding: "5px 6px",
                textAlign: "center",
                fontWeight: "bold",
              }}
            >
              Plan {plan}
            </th>
          ))}
        </tr>
        <tr>
          {PLANS.flatMap((plan) => [
            <th
              key={`${plan}-bruto`}
              style={{
                ...safeCellStyle,
                backgroundColor: PLAN_STYLES[plan].subBg,
                color: PLAN_STYLES[plan].subText,
                border: `1px solid ${TABLE_BORDER}`,
                padding: "4px 6px",
                textAlign: "right",
                fontWeight: "bold",
              }}
            >
              Bruto
            </th>,
            <th
              key={`${plan}-netto`}
              style={{
                ...safeCellStyle,
                backgroundColor: PLAN_STYLES[plan].subBg,
                color: PLAN_STYLES[plan].subText,
                border: `1px solid ${TABLE_BORDER}`,
                padding: "4px 6px",
                textAlign: "right",
                fontWeight: "bold",
              }}
            >
              Netto
            </th>,
          ])}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.mp}>
            <td
              style={{
                ...safeCellStyle,
                backgroundColor: "#F8FAFC",
                border: `1px solid ${TABLE_BORDER}`,
                padding: "5px 6px",
                fontWeight: "bold",
                textAlign: "left",
              }}
            >
              {row.mp} Thn
            </td>
            {PLANS.flatMap((plan) => [
              <td
                key={`${plan}-bruto`}
                style={{
                  ...safeCellStyle,
                  backgroundColor: PLAN_STYLES[plan].rowBg,
                  border: `1px solid ${TABLE_BORDER}`,
                  padding: "5px 6px",
                  textAlign: "right",
                }}
              >
                <CalculationCell value={row.perPlan[plan].bruto} />
              </td>,
              <td
                key={`${plan}-netto`}
                style={{
                  ...safeCellStyle,
                  backgroundColor: PLAN_STYLES[plan].rowBg,
                  border: `1px solid ${TABLE_BORDER}`,
                  padding: "5px 6px",
                  textAlign: "right",
                  fontWeight: "bold",
                }}
              >
                <CalculationCell value={row.perPlan[plan].netto} />
              </td>,
            ])}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
