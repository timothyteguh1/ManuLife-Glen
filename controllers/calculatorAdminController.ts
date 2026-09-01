import { supabase } from "@/lib/supabase";
import type { InsuranceProduct, CoiRateRow, DiscountBandRow, InputFieldSchema } from "@/types";

// ============================================================
// PRODUK
// ============================================================

export async function fetchProducts(): Promise<InsuranceProduct[]> {
  const { data, error } = await supabase
    .from("insurance_products")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Gagal mengambil produk:", error.message);
    return [];
  }
  return (data || []) as InsuranceProduct[];
}

export async function createProduct(
  code: string,
  name: string,
  description: string,
  formulaType: string = "coi_up_ratio",
  inputSchema: InputFieldSchema[] = []
) {
  try {
    const { error } = await supabase.from("insurance_products").insert({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim() || null,
      formula_type: formulaType,
      input_schema: inputSchema,
    });
    if (error) throw new Error(error.message);
    return { success: true, message: "Produk berhasil ditambahkan." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menambahkan produk." };
  }
}

export async function updateProduct(
  id: string,
  data: { name?: string; description?: string; is_active?: boolean; input_schema?: InputFieldSchema[] }
) {
  try {
    const { error } = await supabase.from("insurance_products").update(data).eq("id", id);
    if (error) throw new Error(error.message);
    return { success: true, message: "Produk berhasil diperbarui." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal memperbarui produk." };
  }
}

export async function deleteProduct(id: string) {
  try {
    const { error } = await supabase.from("insurance_products").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return { success: true, message: "Produk berhasil dihapus." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menghapus produk. Pastikan tidak ada rate COI yang masih memakai produk ini." };
  }
}

// ============================================================
// RATE COI
// ============================================================

export interface CoiRateFilter {
  productId: string;
  plan?: string;
  gender?: string;
  usia?: number;
  masaSetor?: string;
  masaPertanggungan?: number;
}

export async function fetchCoiRates(filter: CoiRateFilter, page: number, pageSize: number) {
  let query = supabase
    .from("coi_rates")
    .select("*", { count: "exact" })
    .eq("product_id", filter.productId);

  if (filter.plan) query = query.eq("plan", filter.plan);
  if (filter.gender) query = query.eq("gender", filter.gender);
  if (filter.usia !== undefined) query = query.eq("usia", filter.usia);
  if (filter.masaSetor) query = query.eq("masa_setor", filter.masaSetor);
  if (filter.masaPertanggungan !== undefined) query = query.eq("masa_pertanggungan", filter.masaPertanggungan);

  const from = page * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await query
    .order("plan", { ascending: true })
    .order("gender", { ascending: true })
    .order("usia", { ascending: true })
    .range(from, to);

  if (error) {
    console.error("Gagal mengambil rate COI:", error.message);
    return { rows: [] as CoiRateRow[], total: 0 };
  }
  return { rows: (data || []) as CoiRateRow[], total: count || 0 };
}

export async function createCoiRate(row: Omit<CoiRateRow, "id">) {
  try {
    const { error } = await supabase.from("coi_rates").insert(row);
    if (error) throw new Error(error.message);
    return { success: true, message: "Rate COI berhasil ditambahkan." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menambahkan rate COI." };
  }
}

export async function updateCoiRate(id: number, row: Partial<Omit<CoiRateRow, "id">>) {
  try {
    const { error } = await supabase.from("coi_rates").update(row).eq("id", id);
    if (error) throw new Error(error.message);
    return { success: true, message: "Rate COI berhasil diperbarui." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal memperbarui rate COI." };
  }
}

export async function deleteCoiRate(id: number) {
  try {
    const { error } = await supabase.from("coi_rates").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return { success: true, message: "Rate COI berhasil dihapus." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menghapus rate COI." };
  }
}

// ============================================================
// BAND DISKON
// ============================================================

export async function fetchDiscountBands(productId: string): Promise<DiscountBandRow[]> {
  const { data, error } = await supabase
    .from("discount_bands")
    .select("*")
    .eq("product_id", productId)
    .order("plan", { ascending: true })
    .order("min_premi_bruto", { ascending: true });

  if (error) {
    console.error("Gagal mengambil band diskon:", error.message);
    return [];
  }
  return (data || []) as DiscountBandRow[];
}

export async function createDiscountBand(row: Omit<DiscountBandRow, "id">) {
  try {
    const { error } = await supabase.from("discount_bands").insert(row);
    if (error) throw new Error(error.message);
    return { success: true, message: "Band diskon berhasil ditambahkan." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menambahkan band diskon." };
  }
}

export async function updateDiscountBand(id: number, row: Partial<Omit<DiscountBandRow, "id">>) {
  try {
    const { error } = await supabase.from("discount_bands").update(row).eq("id", id);
    if (error) throw new Error(error.message);
    return { success: true, message: "Band diskon berhasil diperbarui." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal memperbarui band diskon." };
  }
}

export async function deleteDiscountBand(id: number) {
  try {
    const { error } = await supabase.from("discount_bands").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return { success: true, message: "Band diskon berhasil dihapus." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menghapus band diskon." };
  }
}

// ============================================================
// IMPORT EXCEL: commit hasil parsing (setelah direview admin)
// ============================================================

export interface ImportCoiRow {
  plan: string;
  gender: string;
  usia: number;
  masaSetor: string;
  masaPertanggungan: number;
  coiValue: number;
}

// Insert banyak baris rate COI sekaligus, dipecah per batch (chunk) supaya
// tidak melebihi batas ukuran satu request ke Supabase.
export async function bulkImportCoiRates(
  productId: string,
  rows: ImportCoiRow[],
  mode: "append" | "replace",
  onProgress?: (done: number, total: number) => void
): Promise<{ success: boolean; message: string; insertedCount: number }> {
  try {
    if (mode === "replace") {
      const { error: deleteError } = await supabase
        .from("coi_rates")
        .delete()
        .eq("product_id", productId);
      if (deleteError) throw new Error(`Gagal menghapus data lama: ${deleteError.message}`);
    }

    const CHUNK_SIZE = 500;
    let inserted = 0;

    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const chunk = rows.slice(i, i + CHUNK_SIZE).map((r) => ({
        product_id: productId,
        plan: r.plan,
        gender: r.gender,
        usia: r.usia,
        masa_setor: r.masaSetor,
        masa_pertanggungan: r.masaPertanggungan,
        coi_value: r.coiValue,
      }));

      const { error } = await supabase.from("coi_rates").insert(chunk);
      if (error) throw new Error(`Gagal menyimpan baris ${i + 1}-${i + chunk.length}: ${error.message}`);

      inserted += chunk.length;
      onProgress?.(inserted, rows.length);
    }

    return { success: true, message: `${inserted} baris rate COI berhasil diimpor.`, insertedCount: inserted };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal mengimpor rate COI.", insertedCount: 0 };
  }
}