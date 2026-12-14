"use server";

import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/requireAdmin";
import type { Prospect, ProspectWithAgent } from "@/types";

// Menggunakan Service Role Key agar Admin bisa membuat user tanpa ter-logout
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

// Target reset/edit/hapus HARUS akun berperan agent. Tanpa ini, admin yang
// salah klik (atau ID yang dimanipulasi di request) bisa mereset password
// atau menghapus akun ADMIN lain — termasuk dirinya sendiri, lalu terkunci
// di luar portal. Sengaja TIDAK di-export: fungsi yang tidak di-export di
// file "use server" tidak menjadi endpoint yang bisa dipanggil dari luar.
async function assertTargetIsAgent(agentId: string) {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", agentId)
    .single();
  if (error || !data) throw new Error("Akun agent tidak ditemukan.");
  if (data.role !== "agent") throw new Error("Aksi ini hanya untuk akun agent.");
}

export async function registerNewAgent(email: string, password: string, fullName: string) {
  try {
    await requireAdmin();
    // 1. Buat User Authentication di Supabase
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email,
      password: password,
      email_confirm: true,
    });

    if (authError) throw new Error(authError.message);
    if (!authData.user) throw new Error("Gagal membuat user baru di sistem.");

    // 2. Update nama lengkap di tabel 'profiles' (Role otomatis 'agent' dari Trigger Supabase)
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .update({ full_name: fullName })
      .eq("id", authData.user.id);

    if (profileError) throw new Error("User terbuat, tapi gagal menyimpan nama ke database.");

    return { 
      success: true, 
      message: `Berhasil! Akun agen untuk ${fullName} telah aktif.` 
    };

  } catch (error: any) {
    return { 
      success: false, 
      message: error.message || "Terjadi kesalahan sistem saat mendaftarkan agen." 
    };
  }
}

export async function getOverviewData() {
  try {
    await requireAdmin();
    // 1. Ambil semua agen
    const { data: agents, error: agentsError } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('role', 'agent');
    if (agentsError) throw agentsError;

    // 2. Ambil semua riwayat perubahan status prospek (sumber "Pertemuan/
    // Aktivitas" yang benar — dulu ini keliru dihitung dari calculation_history,
    // riwayat kalkulasi premi, yang nggak ada hubungannya sama meeting beneran.
    // prospect_status_history sendiri nggak simpan agent_id, jadi di-join ke
    // prospects buat tahu ini histori milik agent yang mana.
    const { data: historyRaw, error: historyErr } = await supabaseAdmin
      .from('prospect_status_history')
      .select('status, created_at, prospects(agent_id)');
    if (historyErr) throw historyErr;

    interface HistoryJoinRow {
      status: string;
      created_at: string;
      prospects: { agent_id: string } | null;
    }
    const history = (historyRaw || []) as unknown as HistoryJoinRow[];

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    const isThisMonth = (dateStr: string) => {
      const date = new Date(dateStr);
      return date.getMonth() === currentMonth && date.getFullYear() === currentYear;
    };

    // "Pertemuan" = prospek yang beneran sampai status Berhasil Presentasi
    // (meeting yang benar-benar terjadi), bukan sekadar janji dibuat.
    const meetings = history.filter((h) => h.status === 'berhasil_presentasi');

    const totalAgen = agents.length;
    const totalPertemuan = meetings.length;
    const pertemuanBulanIni = meetings.filter((m) => isThisMonth(m.created_at)).length;

    // "Aktif" = agent dengan perubahan status APAPUN bulan ini (janji baru,
    // reschedule, presentasi, dst) — lebih luas dari sekadar yang presentasi.
    const agenAktifBulanIni = new Set(
      history
        .filter((h) => isThisMonth(h.created_at) && h.prospects?.agent_id)
        .map((h) => h.prospects!.agent_id)
    ).size;

    // Hitung Grafik (12 Bulan di Tahun Ini) — total SEMUA perubahan status
    // per bulan, representasi aktivitas pipeline keseluruhan.
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthlyCounts = new Array(12).fill(0);

    history.forEach((h) => {
      const date = new Date(h.created_at);
      if (date.getFullYear() === currentYear) {
        monthlyCounts[date.getMonth()]++;
      }
    });

    const maxAct = Math.max(...monthlyCounts, 1); // Hindari pembagian dengan 0
    const grafikPertemuan = monthlyCounts.map((count, index) => ({
      label: months[index],
      persentase: Math.round((count / maxAct) * 100)
    }));

    // Hitung Ranking Agen Top 5 (jumlah Berhasil Presentasi)
    const agentMtgCounts: Record<string, number> = {};
    meetings.forEach((m) => {
      const agentId = m.prospects?.agent_id;
      if (agentId) agentMtgCounts[agentId] = (agentMtgCounts[agentId] || 0) + 1;
    });

    const rankingAgen = agents
      .map(a => ({
        nama: a.full_name || "Tanpa Nama",
        peran: a.agency_team || "Agent",
        totalMeeting: agentMtgCounts[a.id] || 0
      }))
      .sort((a, b) => b.totalMeeting - a.totalMeeting)
      .slice(0, 5);

    return {
      success: true,
      metrics: { totalPertemuan, totalAgen, pertemuanBulanIni, agenAktif: agenAktifBulanIni },
      grafikPertemuan,
      rankingAgen
    };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

// ------------------------------------------------------------
// Ambil semua prospek dari SEMUA agent (Tab Plan admin) — read-only,
// admin cuma memantau progress pipeline tiap agent, bukan mengedit.
// ------------------------------------------------------------
export async function getAllProspects(): Promise<{ success: boolean; data?: ProspectWithAgent[]; message?: string }> {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('prospects')
      .select('*, profiles(full_name), insurance_products(name)')
      .order('updated_at', { ascending: false });
    if (error) throw error;

    type ProspectRow = Prospect & {
      profiles: { full_name: string | null } | null;
      insurance_products: { name: string } | null;
    };
    const prospects: ProspectWithAgent[] = ((data || []) as unknown as ProspectRow[]).map((row) => {
      const { profiles, insurance_products, ...prospect } = row;
      return { ...prospect, agentName: profiles?.full_name || 'Tanpa Nama', productName: insurance_products?.name || null };
    });

    return { success: true, data: prospects };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal mengambil data prospek.';
    return { success: false, message };
  }
}

export async function getAgentsList() {
  try {
    await requireAdmin();
    // Ambil agen
    const { data: agents, error: agentsError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, agency_team, avatar_url')
      .eq('role', 'agent');
    if (agentsError) throw agentsError;

    // Ambil total modul training
    const { count: totalModules, error: modError } = await supabaseAdmin
      .from('training_modules')
      .select('*', { count: 'exact', head: true })
      .eq('is_published', true); // draft belum bisa dikerjakan agent
    if (modError) throw modError;

    // Ambil progress yang sudah selesai
    const { data: progress, error: progError } = await supabaseAdmin
      .from('agent_progress')
      .select('agent_id')
      .eq('is_completed', true);
    if (progError) throw progError;

    // Ambil email dari auth.users (tidak ada di tabel profiles)
    const { data: authList, error: authListError } = await supabaseAdmin.auth.admin.listUsers();
    if (authListError) throw authListError;
    const emailMap: Record<string, string> = {};
    authList.users.forEach((u) => {
      emailMap[u.id] = u.email || '';
    });

    // Gabungkan data
    const agentsList = agents.map(agent => {
      const completedModules = progress.filter(p => p.agent_id === agent.id).length;
      const percentage = (totalModules && totalModules > 0) 
        ? Math.round((completedModules / totalModules) * 100) 
        : 0;

      return {
        id: agent.id,
        full_name: agent.full_name || 'Tanpa Nama',
        agency_team: agent.agency_team || 'Belum masuk tim',
        avatar_url: agent.avatar_url || null,
        email: emailMap[agent.id] || '',
        progress_percentage: percentage
      };
    });

    return { success: true, data: agentsList };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

// ------------------------------------------------------------
// Reset password agent (dipakai saat agent lupa password).
// Admin input password baru secara manual, langsung berlaku.
// ------------------------------------------------------------
export async function resetAgentPassword(agentId: string, newPassword: string) {
  try {
    await requireAdmin();
    await assertTargetIsAgent(agentId);
    if (newPassword.length < 8) {
      throw new Error("Password baru minimal 8 karakter.");
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(agentId, {
      password: newPassword,
    });

    if (error) throw new Error(error.message);

    return { success: true, message: "Password agent berhasil direset." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal mereset password." };
  }
}

// ------------------------------------------------------------
// Edit data dasar agent (nama, tim) oleh admin.
// ------------------------------------------------------------
export async function updateAgentProfile(
  agentId: string,
  data: { full_name?: string; agency_team?: string; phone_number?: string }
) {
  try {
    await requireAdmin();
    await assertTargetIsAgent(agentId);
    const { error } = await supabaseAdmin.from("profiles").update(data).eq("id", agentId);
    if (error) throw error;

    return { success: true, message: "Data agent berhasil diperbarui." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal memperbarui data agent." };
  }
}

// ------------------------------------------------------------
// Hapus akun agent secara permanen (auth.users + profiles via cascade).
// ------------------------------------------------------------
export async function deleteAgent(agentId: string) {
  try {
    await requireAdmin();
    await assertTargetIsAgent(agentId);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(agentId);
    if (error) throw new Error(error.message);

    return { success: true, message: "Akun agent berhasil dihapus." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal menghapus akun agent." };
  }
}