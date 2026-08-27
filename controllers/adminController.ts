"use server";

import { createClient } from "@supabase/supabase-js";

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

export async function registerNewAgent(email: string, password: string, fullName: string) {
  try {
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
    // 1. Ambil semua agen
    const { data: agents, error: agentsError } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('role', 'agent');
    if (agentsError) throw agentsError;

    // 2. Ambil semua riwayat perhitungan (sebagai representasi "Pertemuan/Meeting")
    const { data: meetings, error: meetError } = await supabaseAdmin
      .from('calculation_history')
      .select('agent_id, created_at');
    if (meetError) throw meetError;

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    // Hitung Metrik Utama
    const totalAgen = agents.length;
    const totalPertemuan = meetings.length;
    
    const pertemuanBulanIni = meetings.filter(m => {
      const date = new Date(m.created_at);
      return date.getMonth() === currentMonth && date.getFullYear() === currentYear;
    }).length;

    const agenAktifBulanIni = new Set(meetings
      .filter(m => {
        const date = new Date(m.created_at);
        return date.getMonth() === currentMonth && date.getFullYear() === currentYear;
      })
      .map(m => m.agent_id)
    ).size;

    // Hitung Grafik (12 Bulan di Tahun Ini)
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthlyCounts = new Array(12).fill(0);
    
    meetings.forEach(m => {
      const date = new Date(m.created_at);
      if (date.getFullYear() === currentYear) {
        monthlyCounts[date.getMonth()]++;
      }
    });
    
    const maxMtg = Math.max(...monthlyCounts, 1); // Hindari pembagian dengan 0
    const grafikPertemuan = monthlyCounts.map((count, index) => ({
      label: months[index],
      persentase: Math.round((count / maxMtg) * 100)
    }));

    // Hitung Ranking Agen Top 5
    const agentMtgCounts: Record<string, number> = {};
    meetings.forEach(m => {
      if (m.agent_id) agentMtgCounts[m.agent_id] = (agentMtgCounts[m.agent_id] || 0) + 1;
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

export async function getAgentsList() {
  try {
    // Ambil agen
    const { data: agents, error: agentsError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, agency_team')
      .eq('role', 'agent');
    if (agentsError) throw agentsError;

    // Ambil total modul training
    const { count: totalModules, error: modError } = await supabaseAdmin
      .from('training_modules')
      .select('*', { count: 'exact', head: true });
    if (modError) throw modError;

    // Ambil progress yang sudah selesai
    const { data: progress, error: progError } = await supabaseAdmin
      .from('agent_progress')
      .select('agent_id')
      .eq('is_completed', true);
    if (progError) throw progError;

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
        progress_percentage: percentage
      };
    });

    return { success: true, data: agentsList };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}