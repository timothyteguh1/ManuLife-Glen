import { supabase } from "@/lib/supabase";
import type {
  PremiCalculatorInput,
  PremiCalculatorResult,
  PremiResultRow,
  FormulaType,
} from "@/types";

// ============================================================
// Router formula: setiap produk punya formula_type sendiri.
// Untuk menambah rumus baru: tambah nilai baru ke FormulaType (di
// types/index.ts), tulis fungsi calculate...() baru di bawah, lalu
// daftarkan di switch pada calculatePremi().
// JANGAN mengubah calculatePremiCoiUpRatio() untuk mengakomodasi
// rumus produk lain — itu akan mencampur logika MDLA dengan produk
// lain. Rumus tiap produk harus berdiri sendiri.
// ============================================================

export async function calculatePremi(
  productId: string,
  input: PremiCalculatorInput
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
      return calculatePremiCoiUpRatio(productId, input);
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
  input: PremiCalculatorInput
): Promise<PremiCalculatorResult> {
  const { clientAge, clientGender, uangPertanggungan, masaSetor } = input;

  const { data: coiRows, error: coiError } = await supabase
    .from("coi_rates")
    .select("plan, masa_pertanggungan, coi_value")
    .eq("product_id", productId)
    .eq("usia", clientAge)
    .eq("gender", clientGender)
    .eq("masa_setor", masaSetor);

  if (coiError) {
    throw new Error(`Gagal mengambil data COI: ${coiError.message}`);
  }

  const { data: bandsRaw, error: bandsError } = await supabase
    .from("discount_bands")
    .select("plan, discount_percentage, min_premi_bruto, max_premi_bruto, fixed_netto")
    .eq("product_id", productId)
    .order("min_premi_bruto", { ascending: true });

  if (bandsError) {
    throw new Error(`Gagal mengambil data band diskon: ${bandsError.message}`);
  }

  const allBands = (bandsRaw || []) as DiscountBand[];
  const rows = coiRows || [];

  const plansPresent = Array.from(new Set(rows.map((r) => r.plan))).sort();

  const plans: PremiCalculatorResult["plans"] = plansPresent.map((plan) => {
    const mpList = Array.from(
      new Set(rows.filter((r) => r.plan === plan).map((r) => r.masa_pertanggungan))
    ).sort((a, b) => a - b);

    const bandsForPlan = allBands.filter((b) => b.plan === plan);

    const planRows: PremiResultRow[] = mpList.map((mp) => {
      const match = rows.find((r) => r.plan === plan && r.masa_pertanggungan === mp);

      if (!match) {
        return {
          plan: plan as PremiResultRow["plan"],
          masaPertanggungan: mp,
          coiValue: null,
          premiBruto: null,
          premiNetto: null,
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

  return { input, plans };
}