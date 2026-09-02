import { supabase } from "@/lib/supabase";
import type { Plan, Gender, DynamicFormValues, PremiCalculatorResult } from "@/types";

// Generator UUID v4 sederhana tanpa bergantung ke crypto.randomUUID()
// (yang hanya tersedia di secure context: HTTPS atau localhost).
// Cukup untuk mengelompokkan baris riwayat per sesi, bukan untuk keamanan.
function generateSessionId(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface SaveCalculationInput {
  productId?: string;
  clientName: string;
  clientAge: number;
  clientGender?: Gender;
  planChosen: Plan;
  masaSetor: string;
  masaPertanggungan: number;
  targetUp: number;
  premiBruto: number;
  premiNetto: number;
}

export async function saveCalculationHistory(input: SaveCalculationInput) {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const agentId = userData.user?.id;
    if (!agentId) throw new Error("Sesi login tidak ditemukan.");

    const { error } = await supabase.from("calculation_history").insert({
      agent_id: agentId,
      product_id: input.productId,
      client_name: input.clientName,
      client_age: input.clientAge,
      client_gender: input.clientGender,
      plan_chosen: input.planChosen,
      masa_setor: isNaN(Number(input.masaSetor)) ? null : Number(input.masaSetor),
      masa_pertanggungan: input.masaPertanggungan,
      target_up: input.targetUp,
      premi_bruto: input.premiBruto,
      premi_netto: input.premiNetto,
    });

    if (error) throw new Error(error.message);

    return { success: true, message: "Hasil perhitungan berhasil disimpan." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menyimpan riwayat." };
  }
}

// ------------------------------------------------------------
// Simpan banyak baris hasil sekaligus (mis. semua Plan A/B/C x MP)
// dalam satu request insert — lebih ringan daripada memanggil
// saveCalculationHistory() berkali-kali secara terpisah.
// ------------------------------------------------------------
export async function saveCalculationHistoryBulk(inputs: SaveCalculationInput[]) {
  try {
    if (inputs.length === 0) {
      return { success: true, message: "Tidak ada data untuk disimpan.", savedCount: 0 };
    }

    const { data: userData } = await supabase.auth.getUser();
    const agentId = userData.user?.id;
    if (!agentId) throw new Error("Sesi login tidak ditemukan.");

    // Satu session_id untuk seluruh baris dalam sesi hitung ini, supaya
    // nanti bisa dikelompokkan jadi satu baris ringkas di tampilan riwayat.
    // Tidak pakai crypto.randomUUID() karena itu butuh secure context
    // (HTTPS/localhost) dan akan error saat diakses lewat IP biasa (http://192.168.x.x).
    const sessionId = generateSessionId();

    const rows = inputs.map((input) => ({
      agent_id: agentId,
      session_id: sessionId,
      product_id: input.productId,
      client_name: input.clientName,
      client_age: input.clientAge,
      client_gender: input.clientGender,
      plan_chosen: input.planChosen,
      masa_setor: isNaN(Number(input.masaSetor)) ? null : Number(input.masaSetor),
      masa_pertanggungan: input.masaPertanggungan,
      target_up: input.targetUp,
      premi_bruto: input.premiBruto,
      premi_netto: input.premiNetto,
    }));

    const { error } = await supabase.from("calculation_history").insert(rows);

    if (error) throw new Error(error.message);

    return {
      success: true,
      message: `${rows.length} hasil perhitungan berhasil disimpan.`,
      savedCount: rows.length,
    };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menyimpan riwayat.", savedCount: 0 };
  }
}

export interface CalculationHistoryRow {
  id: string;
  session_id: string | null;
  product_id: string | null;
  client_name: string;
  client_age: number;
  client_gender: string | null;
  plan_chosen: string;
  masa_setor: number | null;
  masa_pertanggungan: number | null;
  target_up: number;
  premi_bruto: number;
  premi_netto: number;
  created_at: string;
}

export interface CalculationSession {
  sessionId: string;
  productId: string | null;
  clientName: string;
  clientAge: number;
  clientGender: string | null;
  createdAt: string;
  rows: CalculationHistoryRow[];
}

// Ambil riwayat mentah (flat, tidak dikelompokkan) — dipakai kalau butuh data per baris
export async function fetchMyCalculationHistory(): Promise<CalculationHistoryRow[]> {
  const { data: userData } = await supabase.auth.getUser();
  const agentId = userData.user?.id;
  if (!agentId) return [];

  const { data, error } = await supabase
    .from("calculation_history")
    .select("*")
    .eq("agent_id", agentId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("Gagal mengambil riwayat:", error.message);
    return [];
  }
  return (data || []) as CalculationHistoryRow[];
}

// Ambil riwayat dan kelompokkan per sesi "Simpan Semua Hasil" (session_id sama
// = satu kali klik simpan), supaya tampilannya ringkas satu baris per sesi.
// Baris lama sebelum kolom session_id ditambahkan (session_id null) tetap
// ditampilkan masing-masing sebagai sesi tersendiri, dikelompokkan per id-nya.
export async function fetchMyCalculationSessions(): Promise<CalculationSession[]> {
  const rows = await fetchMyCalculationHistory();

  const sessionMap = new Map<string, CalculationHistoryRow[]>();
  rows.forEach((row) => {
    const key = row.session_id || `legacy-${row.id}`;
    if (!sessionMap.has(key)) sessionMap.set(key, []);
    sessionMap.get(key)!.push(row);
  });

  const sessions: CalculationSession[] = Array.from(sessionMap.entries()).map(([sessionId, sRows]) => {
    // Baris dalam satu sesi sudah urut created_at desc dari query,
    // ambil yang terbaru sebagai representasi waktu sesi.
    const first = sRows[0];
    return {
      sessionId,
      productId: first.product_id,
      clientName: first.client_name,
      clientAge: first.client_age,
      clientGender: first.client_gender,
      createdAt: first.created_at,
      rows: sRows,
    };
  });

  // Urutkan sesi terbaru dulu
  sessions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return sessions;
}

// ============================================================
// Rekonstruksi sesi riwayat → bentuk yang sama dipakai Export PDF
// ============================================================
// Supaya membuka riwayat lama dan meng-export hasil baru lewat jalur
// yang PERSIS SAMA (satu mekanisme, bukan tampilan modal terpisah).
//
// Baris dengan premiBruto null (kombinasi rate tidak ditemukan) TIDAK
// pernah disimpan ke calculation_history sejak awal (lihat handleSaveAll
// di kalkulator agent) — itu sudah konsisten dengan buildCalculationTableRows()
// di lib/pdfTemplate.ts yang menampilkan "—" untuk kombinasi yang tidak
// ada di data, jadi tidak perlu penanganan khusus di sini.
//
// premiNetto disimpan sebagai 0 untuk kasus "N/A" (premi < 5 juta) karena
// kolomnya NOT NULL — dihitung ulang jadi "N/A" di sini berdasarkan
// ambang yang sama persis dengan lib/calculatePremi.ts.
const NETTO_NA_THRESHOLD = 5_000_000;

export function sessionToExportContext(session: CalculationSession): {
  values: DynamicFormValues;
  result: PremiCalculatorResult;
  productId: string | null;
} {
  const first = session.rows[0];

  const values: DynamicFormValues = {
    clientName: session.clientName,
    clientAge: session.clientAge,
    ...(session.clientGender ? { clientGender: session.clientGender } : {}),
    uangPertanggungan: first?.target_up ?? 0,
    ...(first?.masa_setor !== null && first?.masa_setor !== undefined
      ? { masaSetor: String(first.masa_setor) }
      : {}),
  };

  const plans: Plan[] = ["A", "B", "C"];
  const result: PremiCalculatorResult = {
    input: values,
    plans: plans.map((plan) => ({
      plan,
      rows: session.rows
        .filter((row) => row.plan_chosen === plan)
        .map((row) => ({
          plan,
          masaPertanggungan: row.masa_pertanggungan ?? 0,
          coiValue: null, // tidak disimpan di riwayat, tidak dibutuhkan buildCalculationTableRows
          premiBruto: row.premi_bruto,
          premiNetto: row.premi_bruto < NETTO_NA_THRESHOLD ? "N/A" : row.premi_netto,
        })),
    })),
  };

  return { values, result, productId: session.productId };
}