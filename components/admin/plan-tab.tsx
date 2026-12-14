"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Search, Target, Clock, Tag, Users } from "lucide-react";
import { getAllProspects } from "@/controllers/adminController";
import { getProspectHistory } from "@/controllers/planController";
import { PROSPECT_STATUS_LABELS, PROSPECT_STATUS_ORDER, type ProspectStatus, type ProspectStatusHistoryRow, type ProspectWithAgent } from "@/types";
import { PROSPECT_STATUS_META } from "@/lib/prospectStatus";

function StatusBadge({ status }: { status: ProspectStatus }) {
  const meta = PROSPECT_STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${meta.badge}`}>
      <Icon className="w-3.5 h-3.5" strokeWidth={2} />
      {PROSPECT_STATUS_LABELS[status]}
    </span>
  );
}

export function PlanTab() {
  const [isLoading, setIsLoading] = useState(true);
  const [prospects, setProspects] = useState<ProspectWithAgent[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProspectStatus | "all">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, ProspectStatusHistoryRow[]>>({});
  const [historyLoadingId, setHistoryLoadingId] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      const res = await getAllProspects();
      if (res.success) setProspects(res.data || []);
      setIsLoading(false);
    }
    fetchData();
  }, []);

  // Ringkasan per agent: berapa prospek yang di-set, berapa yang udah
  // "selesai" (presentasi/closing), berapa batal — biar admin nggak perlu
  // buka satu-satu buat tau progress tiap agent.
  const agentSummaries = useMemo(() => {
    const map = new Map<string, { agentName: string; total: number; presentasi: number; closing: number; batal: number }>();
    for (const p of prospects) {
      const entry = map.get(p.agent_id) || { agentName: p.agentName, total: 0, presentasi: 0, closing: 0, batal: 0 };
      entry.total += 1;
      if (p.status === "berhasil_presentasi") entry.presentasi += 1;
      if (p.status === "berhasil_closing") entry.closing += 1;
      if (p.status === "batal") entry.batal += 1;
      map.set(p.agent_id, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [prospects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prospects.filter((p) => {
      const matchStatus = statusFilter === "all" || p.status === statusFilter;
      const matchSearch =
        !q || p.client_name.toLowerCase().includes(q) || p.agentName.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [prospects, search, statusFilter]);

  const toggleExpand = async (prospect: ProspectWithAgent) => {
    if (expandedId === prospect.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(prospect.id);
    if (!history[prospect.id]) {
      setHistoryLoadingId(prospect.id);
      const rows = await getProspectHistory(prospect.id);
      setHistory((cur) => ({ ...cur, [prospect.id]: rows }));
      setHistoryLoadingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
      {agentSummaries.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Users className="w-4 h-4 text-primary" strokeWidth={2} />
            Ringkasan per Agen
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {agentSummaries.map((a) => (
              <div key={a.agentName} className="bg-white rounded-2xl shadow-border p-4 space-y-3">
                <p className="text-sm font-semibold text-slate-900 truncate">{a.agentName}</p>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div>
                    <p className="text-lg font-bold text-slate-900 tabular-nums">{a.total}</p>
                    <p className="text-[11px] text-slate-400">Total</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-blue-600 tabular-nums">{a.presentasi}</p>
                    <p className="text-[11px] text-slate-400">Presentasi</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-emerald-600 tabular-nums">{a.closing}</p>
                    <p className="text-[11px] text-slate-400">Closing</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-red-500 tabular-nums">{a.batal}</p>
                    <p className="text-[11px] text-slate-400">Batal</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {prospects.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama klien atau agen..."
              className="w-full bg-white border border-slate-200 rounded-full pl-10 pr-4 py-2.5 text-sm shadow-border focus:ring-2 focus:ring-primary outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ProspectStatus | "all")}
            className="bg-white border border-slate-200 rounded-full px-4 py-2.5 text-sm shadow-border focus:ring-2 focus:ring-primary outline-none"
          >
            <option value="all">Semua Status</option>
            {PROSPECT_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>{PROSPECT_STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
      )}

      {prospects.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 bg-white rounded-2xl shadow-border">
          <div className="p-3 bg-primary/10 text-primary rounded-full">
            <Target className="w-6 h-6" strokeWidth={2} />
          </div>
          <p className="text-sm text-muted-foreground">Belum ada data prospek dari agent manapun.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16 bg-white rounded-2xl shadow-border">
          <Search className="w-6 h-6 text-slate-300" />
          <p className="text-sm text-slate-400">Nggak ada prospek yang cocok.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filtered.map((p) => {
            const isExpanded = expandedId === p.id;
            return (
              <div key={p.id} className="bg-white rounded-2xl shadow-border overflow-hidden">
                <button
                  onClick={() => toggleExpand(p)}
                  className="w-full flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 p-4 sm:p-5 text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 sm:w-56 shrink-0">
                    <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                      {p.client_name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{p.client_name}</p>
                      <p className="text-xs text-slate-500 truncate">Agen: {p.agentName}</p>
                    </div>
                  </div>

                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 w-36 shrink-0">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    {p.appointment_date
                      ? new Date(p.appointment_date).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
                      : <span className="text-slate-300">Belum dijadwalkan</span>}
                  </div>

                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 flex-1 min-w-0">
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{p.productName || <span className="text-slate-300">Produk belum ditentukan</span>}</span>
                  </div>

                  <div className="sm:ml-auto shrink-0">
                    <StatusBadge status={p.status} />
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-slate-100 space-y-4">
                    {(p.client_contact || p.notes) && (
                      <div className="space-y-1 pt-3">
                        {p.client_contact && <p className="text-xs text-slate-500">Kontak: {p.client_contact}</p>}
                        <p className="text-xs text-slate-500">
                          Catatan: {p.notes ? p.notes : <span className="italic text-slate-300">Tidak ada catatan</span>}
                        </p>
                      </div>
                    )}

                    <div>
                      <p className="text-xs font-semibold text-slate-900 mb-3">Riwayat</p>
                      {historyLoadingId === p.id ? (
                        <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                      ) : (
                        <ol className="relative space-y-4 before:absolute before:left-1.75 before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200">
                          {(history[p.id] || []).map((h) => {
                            const meta = PROSPECT_STATUS_META[h.status];
                            const Icon = meta.icon;
                            return (
                              <li key={h.id} className="relative pl-6">
                                <span className={`absolute left-0 top-0.5 w-3.5 h-3.5 rounded-full ring-4 ring-white ${meta.dot}`} />
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                  <Icon className="w-3.5 h-3.5" strokeWidth={2} />
                                  {PROSPECT_STATUS_LABELS[h.status]}
                                </div>
                                <p className="text-xs text-slate-400 mt-0.5">{new Date(h.created_at).toLocaleString("id-ID")}</p>
                                {h.note && <p className="text-xs text-slate-600 mt-1">{h.note}</p>}
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </div>

                    <p className="text-xs text-slate-400">
                      Terakhir diperbarui: {new Date(p.updated_at).toLocaleString("id-ID")}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
