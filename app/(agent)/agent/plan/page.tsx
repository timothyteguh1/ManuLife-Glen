"use client";

import { confirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "sonner";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Loader2, CheckCircle2, AlertCircle, ChevronDown, Trash2, Clock, Search, Target, Tag } from "lucide-react";
import {
  getMyProspects,
  createProspect,
  updateProspectStatus,
  getProspectHistory,
  deleteProspect,
} from "@/controllers/planController";
import { fetchProducts } from "@/controllers/calculatorAdminController";
import {
  PROSPECT_STATUS_LABELS,
  PROSPECT_STATUS_ORDER,
  type ProspectStatus,
  type ProspectStatusHistoryRow,
  type ProspectWithProduct,
  type InsuranceProduct,
} from "@/types";
import { PROSPECT_STATUS_META } from "@/lib/prospectStatus";

const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.23, 1, 0.32, 1] as const } },
};

// Status yang butuh tanggal janji temu (baru/reschedule) saat dipilih —
// status lain (presentasi, follow up, closing, batal) tidak perlu tanggal.
const DATE_RELEVANT_STATUSES: ProspectStatus[] = ["buat_janji_temu", "reschedule_janji_temu"];

interface StatusDraft {
  status: ProspectStatus;
  appointmentDate: string;
  note: string;
}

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

export default function PlanPage() {
  const [prospects, setProspects] = useState<ProspectWithProduct[]>([]);
  const [products, setProducts] = useState<InsuranceProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProspectStatus | "all">("all");

  const [showAddForm, setShowAddForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [clientName, setClientName] = useState("");
  const [clientContact, setClientContact] = useState("");
  const [productId, setProductId] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [notes, setNotes] = useState("");

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, ProspectStatusHistoryRow[]>>({});
  const [historyLoadingId, setHistoryLoadingId] = useState<string | null>(null);

  const [statusDraft, setStatusDraft] = useState<Record<string, StatusDraft>>({});
  const [statusSavingId, setStatusSavingId] = useState<string | null>(null);

  // Sengaja tidak setIsLoading(true) di sini — dipanggil juga setelah
  // create/update/delete buat refresh list, dan spinner full-page tiap
  // refresh cuma bikin flicker (state loading awal cukup dari useState(true)).
  const loadData = async () => {
    const [prospectsData, productsData] = await Promise.all([getMyProspects(), fetchProducts()]);
    setProspects(prospectsData);
    setProducts(productsData);
    setIsLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prospects.filter((p) => {
      const matchStatus = statusFilter === "all" || p.status === statusFilter;
      const matchSearch = !q || p.client_name.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [prospects, search, statusFilter]);

  const resetForm = () => {
    setClientName("");
    setClientContact("");
    setProductId("");
    setAppointmentDate("");
    setNotes("");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    const res = await createProspect({
      clientName,
      clientContact: clientContact || undefined,
      productId: productId || undefined,
      appointmentDate: appointmentDate || undefined,
      notes: notes || undefined,
    });

    setIsSaving(false);
    if (res.success) {
      toast.success(`Prospek ${clientName} ditambahkan`, {
        description: appointmentDate
          ? "Email pengingat dikirim sehari sebelum janji temu."
          : "Atur tanggal janji temu kapan saja dari daftar prospek.",
      });
      resetForm();
      setShowAddForm(false);
      loadData();
    } else {
      toast.error(res.message || "Gagal menambahkan prospek.");
    }
  };

  const toggleExpand = async (prospect: ProspectWithProduct) => {
    if (expandedId === prospect.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(prospect.id);
    setStatusDraft((cur) => ({
      ...cur,
      [prospect.id]: cur[prospect.id] || {
        status: prospect.status,
        appointmentDate: prospect.appointment_date || "",
        note: "",
      },
    }));

    if (!history[prospect.id]) {
      setHistoryLoadingId(prospect.id);
      const rows = await getProspectHistory(prospect.id);
      setHistory((cur) => ({ ...cur, [prospect.id]: rows }));
      setHistoryLoadingId(null);
    }
  };

  const handleUpdateStatus = async (prospectId: string) => {
    const draft = statusDraft[prospectId];
    if (!draft) return;

    setStatusSavingId(prospectId);
    const res = await updateProspectStatus(prospectId, {
      status: draft.status,
      appointmentDate: DATE_RELEVANT_STATUSES.includes(draft.status) ? draft.appointmentDate || undefined : undefined,
      note: draft.note || undefined,
    });
    setStatusSavingId(null);

    if (!res.success) {
      toast.error("Status belum tersimpan", { description: res.message || "Coba lagi sebentar lagi." });
      return;
    }
    toast.success("Status prospek diperbarui");
    if (res.success) {
      const rows = await getProspectHistory(prospectId);
      setHistory((cur) => ({ ...cur, [prospectId]: rows }));
      setStatusDraft((cur) => ({ ...cur, [prospectId]: { ...cur[prospectId], note: "" } }));
      loadData();
    }
  };

  const handleDelete = async (prospectId: string) => {
    const ok = await confirmDialog({
      title: "Hapus prospek ini?",
      description: "Riwayat status dan janji temunya juga ikut terhapus. Tindakan ini tidak bisa dibatalkan.",
      confirmLabel: "Hapus prospek",
      tone: "danger",
    });
    if (!ok) return;
    const res = await deleteProspect(prospectId);
    if (res && res.success === false) {
      toast.error("Prospek belum terhapus", { description: res.message || "Coba lagi sebentar lagi." });
      return;
    }
    toast.success("Prospek dihapus");
    setExpandedId(null);
    loadData();
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Aktivitas</h1>
          <p className="text-sm text-muted-foreground">Pantau progress prospek dan janji temu kamu.</p>
        </div>
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={() => setShowAddForm((v) => !v)}
          className="flex items-center gap-2 bg-primary text-primary-foreground text-sm font-semibold rounded-full pl-4 pr-4.5 py-2.5 hover:bg-primary/90 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={2.5} /> <span className="hidden sm:inline">Tambah Prospek</span>
        </motion.button>
      </div>

      <AnimatePresence initial={false}>
        {showAddForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden"
          >
            <form onSubmit={handleCreate} className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 shadow-border space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
                  <Target className="w-5 h-5" strokeWidth={2} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-foreground">Prospek Baru</h2>
                  <p className="text-xs text-muted-foreground">Catat calon nasabah yang mau kamu follow up.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Nama Klien</label>
                  <input
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                    placeholder="Nama calon nasabah"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Kontak (opsional)</label>
                  <input
                    value={clientContact}
                    onChange={(e) => setClientContact(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                    placeholder="No. HP / email"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Produk Diminati (opsional)</label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                  >
                    <option value="">Belum ditentukan</option>
                    {/* Produk nonaktif tidak ditawarkan untuk prospek baru —
                        kecuali sudah terpilih di prospek yang sedang diedit,
                        supaya pilihannya tidak hilang diam-diam. */}
                    {products
                      .filter((p) => p.is_active || p.id === productId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {!p.is_active ? " (nonaktif)" : ""}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Tanggal Janji Temu (opsional)</label>
                  <input
                    type="date"
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Catatan (opsional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none resize-none"
                  placeholder="Catatan tambahan..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => { setShowAddForm(false); resetForm(); }}
                  className="text-sm font-medium text-muted-foreground px-4 py-2.5 hover:text-foreground transition-colors"
                >
                  Batal
                </button>
                <motion.button
                  whileTap={{ scale: isSaving ? 1 : 0.96 }}
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-2 bg-primary text-primary-foreground text-sm font-semibold rounded-full px-5 py-2.5 hover:bg-primary/90 disabled:opacity-70 transition-colors"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Simpan Prospek"}
                </motion.button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {prospects.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama klien..."
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full pl-10 pr-4 py-2.5 text-sm shadow-border focus:ring-2 focus:ring-primary outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ProspectStatus | "all")}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full px-4 py-2.5 text-sm shadow-border focus:ring-2 focus:ring-primary outline-none"
          >
            <option value="all">Semua Status</option>
            {PROSPECT_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>{PROSPECT_STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
      )}

      {prospects.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground bg-white dark:bg-slate-900 rounded-2xl shadow-border">
          <div className="p-3 bg-primary/10 text-primary rounded-full">
            <Target className="w-6 h-6" strokeWidth={2} />
          </div>
          <p className="text-sm">Belum ada prospek. Tambahkan yang pertama!</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground bg-white dark:bg-slate-900 rounded-2xl shadow-border">
          <Search className="w-6 h-6 text-slate-300" />
          <p className="text-sm">Nggak ada prospek yang cocok.</p>
        </div>
      ) : (
        <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 gap-3">
          {filtered.map((p) => {
            const draft = statusDraft[p.id];
            const isExpanded = expandedId === p.id;
            return (
              <motion.div key={p.id} variants={cardVariants} className="bg-white dark:bg-slate-900 rounded-2xl shadow-border overflow-hidden">
                <button
                  onClick={() => toggleExpand(p)}
                  className="w-full flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 p-4 sm:p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 sm:w-52 shrink-0">
                    <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                      {p.client_name.slice(0, 1).toUpperCase()}
                    </div>
                    <p className="text-sm font-semibold text-foreground truncate">{p.client_name}</p>
                  </div>

                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground w-36 shrink-0">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    {p.appointment_date
                      ? new Date(p.appointment_date).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
                      : <span className="text-slate-300 dark:text-slate-700">Belum dijadwalkan</span>}
                  </div>

                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground flex-1 min-w-0">
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{p.productName || <span className="text-slate-300 dark:text-slate-700">Produk belum ditentukan</span>}</span>
                  </div>

                  <div className="flex items-center gap-2 sm:ml-auto shrink-0">
                    <StatusBadge status={p.status} />
                    <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                      className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
                    >
                      <div className="p-4 sm:p-5 space-y-5">
                        {(p.client_contact || p.notes) && (
                          <div className="space-y-1">
                            {p.client_contact && <p className="text-xs text-muted-foreground">Kontak: {p.client_contact}</p>}
                            {p.notes && <p className="text-xs text-muted-foreground">Catatan awal: {p.notes}</p>}
                          </div>
                        )}

                        {draft && (
                          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 space-y-3">
                            <p className="text-xs font-semibold text-foreground">Update Status</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <select
                                value={draft.status}
                                onChange={(e) =>
                                  setStatusDraft((cur) => ({ ...cur, [p.id]: { ...cur[p.id], status: e.target.value as ProspectStatus } }))
                                }
                                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                              >
                                {PROSPECT_STATUS_ORDER.map((s) => (
                                  <option key={s} value={s}>{PROSPECT_STATUS_LABELS[s]}</option>
                                ))}
                              </select>
                              {DATE_RELEVANT_STATUSES.includes(draft.status) && (
                                <input
                                  type="date"
                                  value={draft.appointmentDate}
                                  onChange={(e) =>
                                    setStatusDraft((cur) => ({ ...cur, [p.id]: { ...cur[p.id], appointmentDate: e.target.value } }))
                                  }
                                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                                />
                              )}
                            </div>
                            <input
                              value={draft.note}
                              onChange={(e) => setStatusDraft((cur) => ({ ...cur, [p.id]: { ...cur[p.id], note: e.target.value } }))}
                              placeholder="Catatan perubahan ini (opsional)"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                            />
                            <div className="flex justify-between items-center pt-1">
                              <button
                                onClick={() => handleDelete(p.id)}
                                className="flex items-center gap-1.5 text-xs font-medium text-red-500 hover:text-red-600 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Hapus Prospek
                              </button>
                              <motion.button
                                whileTap={{ scale: statusSavingId === p.id ? 1 : 0.96 }}
                                onClick={() => handleUpdateStatus(p.id)}
                                disabled={statusSavingId === p.id}
                                className="flex items-center gap-2 bg-primary text-primary-foreground text-xs font-semibold rounded-full px-4 py-2 hover:bg-primary/90 disabled:opacity-70 transition-colors"
                              >
                                {statusSavingId === p.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                Simpan Status
                              </motion.button>
                            </div>
                          </div>
                        )}

                        <div>
                          <p className="text-xs font-semibold text-foreground mb-3">Riwayat</p>
                          {historyLoadingId === p.id ? (
                            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                          ) : (
                            <ol className="relative space-y-4 before:absolute before:left-1.75 before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200 dark:before:bg-slate-700">
                              {(history[p.id] || []).map((h) => {
                                const meta = PROSPECT_STATUS_META[h.status];
                                const Icon = meta.icon;
                                return (
                                  <li key={h.id} className="relative pl-6">
                                    <span className={`absolute left-0 top-0.5 w-3.5 h-3.5 rounded-full ring-4 ring-white dark:ring-slate-900 ${meta.dot}`} />
                                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                      <Icon className="w-3.5 h-3.5" strokeWidth={2} />
                                      {PROSPECT_STATUS_LABELS[h.status]}
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-0.5">{new Date(h.created_at).toLocaleString("id-ID")}</p>
                                    {h.note && <p className="text-xs text-foreground/80 mt-1">{h.note}</p>}
                                  </li>
                                );
                              })}
                            </ol>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}
