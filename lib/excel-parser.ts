import * as XLSX from "xlsx";

export interface ParsedCoiRow {
  plan: string;
  gender: string;
  usia: number;
  masaSetor: string;
  masaPertanggungan: number;
  coiValue: number;
}

export interface SheetParseResult {
  sheetName: string;
  detectedPlan: string | null;
  detectedGender: string | null;
  rows: ParsedCoiRow[];
  warning: string | null; // diisi kalau parsing sheet ini gagal/tidak yakin
}

export interface ExcelParseResult {
  sheets: SheetParseResult[];
  totalRows: number;
}

// Cocokkan nama sheet dengan pola "COI MDLA [PLAN] [GENDER]", fleksibel spasi/kapital.
// Contoh yang cocok: "COI MDLA A PRIA", "coi mdla b wanita", "COI  MDLA  C  PRIA"
function detectPlanGenderFromSheetName(name: string): { plan: string; gender: string } | null {
  const normalized = name.trim().toUpperCase().replace(/\s+/g, " ");
  const match = normalized.match(/COI\s+MDLA\s+([ABC])\s+(PRIA|WANITA)/);
  if (!match) return null;
  return { plan: match[1], gender: match[2] === "PRIA" ? "P" : "W" };
}

// Parser untuk struktur Plan A: baris usia di kolom B, kolom C-L berisi
// kombinasi (masa_pertanggungan 20/30) x (masa_setor 5/10/15/20/RP).
// Header baris 4 = label "MASA PERTANGGUNGAN 20/30", baris 5 = masa_setor.
function parsePlanAStyle(
  ws: XLSX.WorkSheet,
  plan: string,
  gender: string
): ParsedCoiRow[] {
  const rows: ParsedCoiRow[] = [];
  const range = XLSX.utils.decode_range(ws["!ref"] || "A1");

  const cell = (r: number, c: number) => {
    const addr = XLSX.utils.encode_cell({ r, c });
    return ws[addr]?.v;
  };

  // Cari baris header "MASA PERTANGGUNGAN" (biasanya baris index 3, 0-based)
  let mpHeaderRow = -1;
  for (let r = 0; r <= Math.min(range.e.r, 10); r++) {
    for (let c = 0; c <= range.e.c; c++) {
      const v = cell(r, c);
      if (typeof v === "string" && v.toUpperCase().includes("MASA PERTANGGUNGAN")) {
        mpHeaderRow = r;
        break;
      }
    }
    if (mpHeaderRow >= 0) break;
  }
  if (mpHeaderRow < 0) return rows;

  const setorHeaderRow = mpHeaderRow + 1;
  const dataStartRow = mpHeaderRow + 2;

  // Forward-fill label MP (merged cells kosong di antara)
  const mpMap: Record<number, number> = {};
  let lastMp: number | null = null;
  for (let c = 0; c <= range.e.c; c++) {
    const v = cell(mpHeaderRow, c);
    if (typeof v === "string") {
      const m = v.match(/(\d+)/);
      if (m) lastMp = parseInt(m[1], 10);
    }
    if (lastMp !== null) mpMap[c] = lastMp;
  }

  for (let r = dataStartRow; r <= range.e.r; r++) {
    const usia = cell(r, 1); // kolom B
    if (typeof usia !== "number") continue;

    for (let c = 2; c <= range.e.c; c++) {
      const setorVal = cell(setorHeaderRow, c);
      const mp = mpMap[c];
      const coi = cell(r, c);
      if (setorVal === undefined || mp === undefined || typeof coi !== "number") continue;

      const setorStr = String(setorVal).toUpperCase();
      const masaSetor = setorStr.includes("RP") ? "RP" : setorStr.replace(/\D/g, "");
      if (!masaSetor) continue;

      rows.push({ plan, gender, usia, masaSetor, masaPertanggungan: mp, coiValue: coi });
    }
  }

  return rows;
}

// Parser untuk struktur Plan B/C: baris usia di kolom B, header baris 4 =
// label "SETORAN X THN" (forward-fill per grup kolom), baris 5 = angka masa_pertanggungan.
function parsePlanBCStyle(
  ws: XLSX.WorkSheet,
  plan: string,
  gender: string
): ParsedCoiRow[] {
  const rows: ParsedCoiRow[] = [];
  const range = XLSX.utils.decode_range(ws["!ref"] || "A1");

  const cell = (r: number, c: number) => {
    const addr = XLSX.utils.encode_cell({ r, c });
    return ws[addr]?.v;
  };

  let setoranHeaderRow = -1;
  for (let r = 0; r <= Math.min(range.e.r, 10); r++) {
    for (let c = 0; c <= range.e.c; c++) {
      const v = cell(r, c);
      if (typeof v === "string" && v.toUpperCase().includes("SETORAN")) {
        setoranHeaderRow = r;
        break;
      }
    }
    if (setoranHeaderRow >= 0) break;
  }
  if (setoranHeaderRow < 0) return rows;

  const mpHeaderRow = setoranHeaderRow + 1;
  const dataStartRow = setoranHeaderRow + 2;

  const setoranMap: Record<number, string> = {};
  let lastSetoran: string | null = null;
  for (let c = 0; c <= range.e.c; c++) {
    const v = cell(setoranHeaderRow, c);
    if (typeof v === "string") {
      const up = v.toUpperCase();
      if (up.includes("RP")) lastSetoran = "RP";
      else {
        const m = up.match(/(\d+)/);
        if (m) lastSetoran = m[1];
      }
    }
    if (lastSetoran !== null) setoranMap[c] = lastSetoran;
  }

  for (let r = dataStartRow; r <= range.e.r; r++) {
    const usia = cell(r, 1);
    if (typeof usia !== "number") continue;

    for (let c = 2; c <= range.e.c; c++) {
      const mp = cell(mpHeaderRow, c);
      const setoran = setoranMap[c];
      const coi = cell(r, c);
      if (typeof mp !== "number" || !setoran || typeof coi !== "number") continue;

      rows.push({ plan, gender, usia, masaSetor: setoran, masaPertanggungan: mp, coiValue: coi });
    }
  }

  return rows;
}

export async function parseExcelFile(file: File): Promise<ExcelParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  const sheets: SheetParseResult[] = [];

  for (const sheetName of workbook.SheetNames) {
    const detected = detectPlanGenderFromSheetName(sheetName);
    if (!detected) continue; // sheet lain (mis. "DASHBOARD", "PREMI MDLA") dilewati

    const ws = workbook.Sheets[sheetName];
    let rows: ParsedCoiRow[] = [];
    let warning: string | null = null;

    try {
      // Coba format Plan A dulu (ada label "MASA PERTANGGUNGAN"), kalau tidak
      // ketemu coba format Plan B/C (label "SETORAN").
      rows = parsePlanAStyle(ws, detected.plan, detected.gender);
      if (rows.length === 0) {
        rows = parsePlanBCStyle(ws, detected.plan, detected.gender);
      }
      if (rows.length === 0) {
        warning = "Tidak dapat mendeteksi struktur tabel pada sheet ini. Periksa manual.";
      }
    } catch (err: any) {
      warning = `Gagal membaca sheet: ${err.message}`;
    }

    sheets.push({
      sheetName,
      detectedPlan: detected.plan,
      detectedGender: detected.gender,
      rows,
      warning,
    });
  }

  const totalRows = sheets.reduce((sum, s) => sum + s.rows.length, 0);

  return { sheets, totalRows };
}