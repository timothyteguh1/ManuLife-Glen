// ============================================================
// Edge Function: reminder email H-1 janji temu (Tab Plan)
// ============================================================
// Dipanggil tiap hari lewat pg_cron + pg_net (lihat
// sql/migration_appointment_reminders_cron.sql) — bukan dipanggil
// langsung dari app Next.js. SQL murni nggak bisa kirim email, jadi
// bagian "beneran kirim lewat SMTP" ada di sini (Deno runtime Supabase).
//
// Kredensial SMTP (Gmail App Password yang sama dipakai di setting Auth
// Supabase) HARUS diisi sebagai secret function ini (Dashboard → Edge
// Functions → Secrets), BUKAN di .env.local app Next.js — function ini
// jalan terpisah dari app, jadi env Next.js nggak kebaca di sini.
//
// SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY otomatis tersedia sebagai env
// di semua Edge Function (nggak perlu diisi manual), dipakai persis
// seperti supabaseAdmin di controllers/adminController.ts.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

interface ProspectRow {
  id: string;
  agent_id: string;
  client_name: string;
  client_contact: string | null;
  notes: string | null;
  appointment_date: string;
  insurance_products: { name: string } | null;
}

// Semua nilai yang berasal dari input user (nama klien, kontak, catatan,
// nama produk) WAJIB di-escape sebelum ditempel ke HTML email — kalau
// nggak, seseorang bisa isi "client_name" dengan markup HTML dan
// mengubah tampilan/struktur email yang dikirim ke inbox agent.
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// "Besok" dihitung di timezone Asia/Jakarta (WIB) — appointment_date
// disimpan sebagai tanggal kalender murni (tanpa jam), dan cron-nya
// sendiri dijadwalkan jam 00:00 UTC = 07:00 WIB (lihat migrasi SQL).
function getTomorrowJakarta(): string {
  const jakartaNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" }));
  jakartaNow.setDate(jakartaNow.getDate() + 1);
  return jakartaNow.toISOString().slice(0, 10); // YYYY-MM-DD
}

Deno.serve(async () => {
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const tomorrow = getTomorrowJakarta();

    // Cuma prospek dengan status aktif (janji beneran masih berlaku) yang
    // diingatkan — bukan yang sudah closing/batal walau tanggalnya masih
    // kesimpen sebagai appointment_date terakhir.
    const { data: prospects, error } = await supabase
      .from("prospects")
      .select("id, agent_id, client_name, client_contact, notes, appointment_date, insurance_products(name)")
      .eq("appointment_date", tomorrow)
      .in("status", ["buat_janji_temu", "reschedule_janji_temu"]);

    if (error) throw error;

    if (!prospects || prospects.length === 0) {
      return new Response(JSON.stringify({ success: true, sent: 0, message: "Tidak ada janji temu besok." }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Kelompokkan per agent — 1 agent bisa punya beberapa janji besok,
    // kirim 1 email berisi daftar, bukan spam banyak email terpisah.
    const byAgent = new Map<string, ProspectRow[]>();
    for (const p of prospects as unknown as ProspectRow[]) {
      const list = byAgent.get(p.agent_id) || [];
      list.push(p);
      byAgent.set(p.agent_id, list);
    }

    // Ambil email per-agent yang relevan hari ini (bukan listUsers() borongan
    // semua user project) -- listUsers() cuma balikin 1 halaman pertama, jadi
    // agent yang urutannya di luar halaman itu bakal diam-diam nggak dapet
    // reminder begitu jumlah user project ini bertambah banyak.
    const emailByAgentId = new Map<string, string>();
    for (const agentId of byAgent.keys()) {
      const { data: userData, error: userError } = await supabase.auth.admin.getUserById(agentId);
      if (userError || !userData.user?.email) continue;
      emailByAgentId.set(agentId, userData.user.email);
    }

    const smtpUser = Deno.env.get("SMTP_USER")!;
    const smtpPort = Number(Deno.env.get("SMTP_PORT") || "465");
    const client = new SMTPClient({
      connection: {
        hostname: Deno.env.get("SMTP_HOST")!,
        port: smtpPort,
        // Port 465 = TLS langsung (implicit). Port lain (mis. 587) = konek
        // polos dulu, lalu STARTTLS — denomailer otomatis upgrade kalau
        // server mendukungnya. Hardcode tls:true bikin gagal konek kalau
        // SMTP_PORT di-set ke 587.
        tls: smtpPort === 465,
        auth: { username: smtpUser, password: Deno.env.get("SMTP_PASSWORD")! },
      },
    });

    let sent = 0;
    for (const [agentId, list] of byAgent) {
      const email = emailByAgentId.get(agentId);
      if (!email) continue;

      const itemsHtml = list
        .map((p) => {
          const product = p.insurance_products?.name ? ` &mdash; ${escapeHtml(p.insurance_products.name)}` : "";
          const contact = p.client_contact ? `<br/>Kontak: ${escapeHtml(p.client_contact)}` : "";
          const note = p.notes ? `<br/>Catatan: ${escapeHtml(p.notes)}` : "";
          return `<li style="margin-bottom:12px;"><strong>${escapeHtml(p.client_name)}</strong>${product}${contact}${note}</li>`;
        })
        .join("");

      await client.send({
        from: smtpUser,
        to: email,
        subject: "Pengingat: Janji Temu Besok",
        html: `<p>Halo,</p><p>Kamu punya ${list.length} janji temu besok:</p><ul>${itemsHtml}</ul><p>&mdash; MDLA Portal</p>`,
      });
      sent++;
    }

    await client.close();

    return new Response(JSON.stringify({ success: true, sent }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ success: false, message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
