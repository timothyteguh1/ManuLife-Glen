import { supabase } from "@/lib/supabase";
import type { Prospect, ProspectStatus, ProspectStatusHistoryRow, ProspectWithProduct } from "@/types";

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export interface CreateProspectInput {
  clientName: string;
  clientContact?: string;
  productId?: string;
  appointmentDate?: string;
  notes?: string;
}

// Ambil semua prospek milik agent yang login, terbaru diupdate duluan.
// Ikut join nama produk (kalau ada) biar nggak perlu fetch produk terpisah
// cuma buat nampilin nama di card.
export async function getMyProspects(): Promise<ProspectWithProduct[]> {
  const { data: userData } = await supabase.auth.getUser();
  const agentId = userData.user?.id;
  if (!agentId) return [];

  const { data, error } = await supabase
    .from("prospects")
    .select("*, insurance_products(name)")
    .eq("agent_id", agentId)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("Gagal mengambil daftar prospek:", error.message);
    return [];
  }

  type ProspectRow = Prospect & { insurance_products: { name: string } | null };
  return ((data || []) as unknown as ProspectRow[]).map((row) => {
    const { insurance_products, ...prospect } = row;
    return { ...prospect, productName: insurance_products?.name || null };
  });
}

// Buat prospek baru — status awal selalu "buat_janji_temu", langsung
// dicatat juga sebagai baris pertama di riwayat status. Dibungkus 1
// RPC (create_prospect_with_history) supaya 2 tulisan (prospek + riwayat)
// atomik -- kalau salah satu gagal, keduanya batal, bukan nyangkut
// setengah jalan.
export async function createProspect(input: CreateProspectInput) {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const agentId = userData.user?.id;
    if (!agentId) throw new Error("Sesi login tidak ditemukan.");

    if (!input.clientName.trim()) throw new Error("Nama klien wajib diisi.");

    const { data: prospect, error } = await supabase.rpc("create_prospect_with_history", {
      p_agent_id: agentId,
      p_client_name: input.clientName.trim(),
      p_client_contact: input.clientContact?.trim() || null,
      p_product_id: input.productId || null,
      p_appointment_date: input.appointmentDate || null,
      p_notes: input.notes?.trim() || null,
    });

    if (error) throw new Error(error.message);

    return { success: true, message: "Prospek berhasil ditambahkan.", prospect: prospect as Prospect };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal menambahkan prospek.") };
  }
}

export interface UpdateProspectStatusInput {
  status: ProspectStatus;
  appointmentDate?: string;
  note?: string;
}

// Ubah status prospek (termasuk reschedule) + catat sebagai baris baru
// di riwayat — dibungkus 1 RPC (update_prospect_status_with_history) biar
// atomik, sama alasannya kayak createProspect(). RPC-nya sendiri yang
// jaga supaya appointment_date lama nggak ketiban null kalau status baru
// nggak butuh tanggal (lihat COALESCE di SQL).
export async function updateProspectStatus(prospectId: string, input: UpdateProspectStatusInput) {
  try {
    const { error } = await supabase.rpc("update_prospect_status_with_history", {
      p_prospect_id: prospectId,
      p_status: input.status,
      p_appointment_date: input.appointmentDate || null,
      p_note: input.note?.trim() || null,
    });

    if (error) throw new Error(error.message);

    return { success: true, message: "Status prospek berhasil diperbarui." };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal memperbarui status prospek.") };
  }
}

export async function getProspectHistory(prospectId: string): Promise<ProspectStatusHistoryRow[]> {
  const { data, error } = await supabase
    .from("prospect_status_history")
    .select("*")
    .eq("prospect_id", prospectId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Gagal mengambil riwayat prospek:", error.message);
    return [];
  }
  return (data || []) as ProspectStatusHistoryRow[];
}

export async function deleteProspect(prospectId: string) {
  try {
    const { error } = await supabase.from("prospects").delete().eq("id", prospectId);
    if (error) throw new Error(error.message);
    return { success: true, message: "Prospek berhasil dihapus." };
  } catch (error) {
    return { success: false, message: errorMessage(error, "Gagal menghapus prospek.") };
  }
}
