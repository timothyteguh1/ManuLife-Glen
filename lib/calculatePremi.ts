import { supabase } from "@/lib/supabase";
import type {
  PremiCalculatorResult,
  PremiResultRow,
  FormulaType,
  DynamicFormValues,
  Gender,
  MasaSetor,
} from "@/types";

// ============================================================
// Router formula: setiap produk punya formula_type sendiri.
// Untuk menambah rumus baru: tambah nilai baru ke FormulaType (di
// types/index.ts), tulis fungsi calculate...() baru di bawah, lalu
// daftarkan di switch pada calculatePremi().
// JANGAN mengubah calculatePremiCoiUpRatio() untuk mengakomodasi
// rumus produk lain — itu akan mencampur logika MDLA dengan produk
// lain. Rumus tiap produk harus berdiri sendiri, dan masing-masing
// bertanggung jawab meng-extract & memvalidasi field yang dia
// butuhkan dari objek `values` generik (asalnya dari input_schema
// produk terkait — lihat migration_input_schema.sql).
// ============================================================

export async function calculatePremi(
  productId: string,
  values: DynamicFormValues
): Promise<PremiCalculatorResult> {
  const { data: product, error: productError } = await supabase
    .from("insurance_products")
    .select("formula_type")
    .eq("id", productId)
    .single();

  if (productError || !product) {
    throw new Error("Produk tidak ditemukan.");
  }

  const formulaType = product.formula_type as FormulaType;

  switch (formulaType) {
    case "coi_up_ratio":
      return calculatePremiCoiUpRatio(productId, values);
    default:
      // Formula belum diimplementasikan untuk produk ini
      throw new Error(
        `Formula perhitungan untuk produk ini ("${formulaType}") belum tersedia. Hubungi pengembang untuk menambahkan rumusnya.`
      );
  }
}

// ============================================================
// FORMULA: coi_up_ratio (MDLA)
// Premi Bruto = COI x Uang Pertanggungan / 1000
// Premi Netto = terapkan band diskon (discount_bands) ke Premi Bruto
// ============================================================

interface DiscountBand {
  plan: string;
  discount_percentage: number | null;
  min_premi_bruto: number;
  max_premi_bruto: number | null;
  fixed_netto: number | null;
}

function applyDiscount(premiBruto: number, bands: DiscountBand[]): number | "N/A" {
  if (premiBruto < 5_000_000) return "N/A";

  for (const band of bands) {
    const inRange =
      premiBruto >= band.min_premi_bruto &&
      (band.max_premi_bruto === null || premiBruto < band.max_premi_bruto);
    if (inRange) {
      if (band.fixed_netto !== null) return band.fixed_netto;
      if (band.discount_percentage !== null) return premiBruto * band.discount_percentage;
    }
  }

  // Tidak ada band yang cocok (mis. di atas band tertinggi) -> tidak ada diskon diketahui
  return premiBruto;
}

async function calculatePremiCoiUpRatio(
  productId: string,
  values: DynamicFormValues
): Promise<PremiCalculatorResult> {
  // Extract & validasi field yang dibutuhkan formula ini. Key harus
  // cocok dengan yang didefinisikan di input_schema produk MDLA
  // (migration_input_schema.sql).
  const clientAge = Number(values.clientAge);
  const clientGender = String(values.clientGender) as Gender;
  const masaSetor = String(values.masaSetor) as MasaSetor;
  const uangPertanggungan = Number(values.uangPertanggungan);

  if (!clientAge || clientAge < 1 || clientAge > 70) {
    throw new Error("Usia harus di antara 1-70 tahun.");
  }
  if (clientGender !== "P" && clientGender !== "W") {
    throw new Error("Jenis kelamin tidak valid.");
  }
  if (!uangPertanggungan || uangPertanggungan < 100_000_000) {
    throw new Error("Uang Pertanggungan minimal Rp 100.000.000.");
  }

  // Semua masa setor diambil sekaligus: baris tabel (plan × masa
  // pertanggungan) mengikuti kombinasi yang ADA untuk usia & gender ini,
  // walau tarifnya tidak tersedia untuk masa setor yang dipilih. Contoh:
  // Plan C tidak punya tarif setor RP — di Excel Glenn tertulis "PREMI N/A",
  // jadi barisnya tetap tampil dengan Netto "N/A", bukan hilang.
  const { data: allRows, error: coiError } = await supabase
    .from("coi_rates")
    .select("plan, masa_pertanggungan, masa_setor, coi_value")
    .eq("product_id", productId)
    .eq("usia", clientAge)
    .eq("gender", clientGender);

  if (coiError) {
    throw new Error(`Gagal mengambil data COI: ${coiError.message}`);
  }
  const availableRows = allRows || [];
  const coiRows = availableRows.filter((r) => String(r.masa_setor) === masaSetor);

  const { data: bandsRaw, error: bandsError } = await supabase
    .from("discount_bands")
    .select("plan, discount_percentage, min_premi_bruto, max_premi_bruto, fixed_netto")
    .eq("product_id", productId)
    .order("min_premi_bruto", { ascending: true });

  if (bandsError) {
    throw new Error(`Gagal mengambil data band diskon: ${bandsError.message}`);
  }

  const allBands = (bandsRaw || []) as DiscountBand[];
  const rows = coiRows;

  const plansPresent = Array.from(new Set(availableRows.map((r) => r.plan))).sort();

  const plans: PremiCalculatorResult["plans"] = plansPresent.map((plan) => {
    const mpList = Array.from(
      new Set(availableRows.filter((r) => r.plan === plan).map((r) => r.masa_pertanggungan))
    ).sort((a, b) => a - b);

    const bandsForPlan = allBands.filter((b) => b.plan === plan);

    const planRows: PremiResultRow[] = mpList.map((mp) => {
      const match = rows.find((r) => r.plan === plan && r.masa_pertanggungan === mp);

      if (!match) {
        // Tarif untuk masa setor ini tidak ada di tabel produk.
        return {
          plan: plan as PremiResultRow["plan"],
          masaPertanggungan: mp,
          coiValue: null,
          premiBruto: null,
          premiNetto: "N/A",
        };
      }

      const coiValue = match.coi_value as number;
      const premiBruto = (uangPertanggungan / 1000) * coiValue;
      const premiNetto = applyDiscount(premiBruto, bandsForPlan);

      return {
        plan: plan as PremiResultRow["plan"],
        masaPertanggungan: mp,
        coiValue,
        premiBruto,
        premiNetto,
      };
    });

    return { plan: plan as PremiResultRow["plan"], rows: planRows };
  });

  return { input: values, plans };
}