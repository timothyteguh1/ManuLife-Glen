"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { createPortal } from "react-dom";
import {
  Calculator,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Save,
  History,
  X,
  ChevronRight,
} from "lucide-react";

import { calculatePremi } from "@/lib/calculatePremi";
import {
  saveCalculationHistoryBulk,
  fetchMyCalculationSessions,
  type CalculationSession,
} from "@/controllers/calculatorController";
import { fetchProducts } from "@/controllers/calculatorAdminController";
import type {
  Gender,
  MasaSetor,
  PremiCalculatorResult,
  Plan,
  InsuranceProduct,
} from "@/types";

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export default function CalculatorPage() {
  const [products, setProducts] = useState<InsuranceProduct[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);

  const [clientName, setClientName] = useState("");
  const [clientAge, setClientAge] = useState("");
  const [clientGender, setClientGender] = useState<Gender>("P");
  const [uangPertanggungan, setUangPertanggungan] = useState("");
  const [masaSetor, setMasaSetor] = useState<MasaSetor>("10");

  const [isCalculating, setIsCalculating] = useState(false);
  const [result, setResult] = useState<PremiCalculatorResult | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const [isSavingAll, setIsSavingAll] = useState(false);
  const [allSaved, setAllSaved] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  const [sessions, setSessions] = useState<CalculationSession[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [openSession, setOpenSession] = useState<CalculationSession | null>(null);

  const loadHistory = useCallback(async () => {
    setIsHistoryLoading(true);
    const data = await fetchMyCalculationSessions();
    setSessions(data);
    setIsHistoryLoading(false);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    (async () => {
      setIsLoadingProducts(true);
      const data = await fetchProducts();
      const active = data.filter((p) => p.is_active);
      setProducts(active);
      if (active.length > 0) setSelectedProductId(active[0].id);
      setIsLoadingProducts(false);
    })();
  }, []);

  // Pesan otomatis hilang setelah beberapa detik
  useEffect(() => {
    if (!errorMsg) return;
    const t = setTimeout(() => setErrorMsg(""), 4000);
    return () => clearTimeout(t);
  }, [errorMsg]);

  useEffect(() => {
    if (!saveMsg) return;
    const t = setTimeout(() => setSaveMsg(""), 4000);
    return () => clearTimeout(t);
  }, [saveMsg]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const age = parseInt(clientAge, 10);
    const up = parseInt(uangPertanggungan, 10);

    if (!selectedProductId) return setErrorMsg("Pilih produk terlebih dahulu.");
    if (!clientName.trim()) return setErrorMsg("Nama nasabah wajib diisi.");
    if (isNaN(age) || age < 1 || age > 70) return setErrorMsg("Usia harus di antara 1-70 tahun.");
    if (isNaN(up) || up < 100_000_000) return setErrorMsg("Uang Pertanggungan minimal Rp 100.000.000.");

    setIsCalculating(true);
    setResult(null);
    setAllSaved(false);

    try {
      const res = await calculatePremi(selectedProductId, {
        clientName: clientName.trim(),
        clientAge: age,
        clientGender,
        uangPertanggungan: up,
        masaSetor,
      });
      setResult(res);
    } catch (err: any) {
      setErrorMsg(err.message || "Gagal menghitung premi.");
    } finally {
      setIsCalculating(false);
    }
  };

  const handleSaveAll = async () => {
    if (!result) return;
    setIsSavingAll(true);
    setSaveMsg("");

    const inputs = result.plans.flatMap(({ plan, rows }) =>
      rows
        .filter((row) => row.premiBruto !== null && row.premiNetto !== null)
        .map((row) => ({
          productId: selectedProductId,
          clientName: result.input.clientName,
          clientAge: result.input.clientAge,
          clientGender: result.input.clientGender,
          planChosen: plan,
          masaSetor: result.input.masaSetor,
          masaPertanggungan: row.masaPertanggungan,
          targetUp: result.input.uangPertanggungan,
          premiBruto: row.premiBruto as number,
          premiNetto: row.premiNetto === "N/A" ? 0 : (row.premiNetto as number),
        }))
    );

    const res = await saveCalculationHistoryBulk(inputs);

    if (res.success) {
      setAllSaved(true);
      setSaveMsg(res.message);
      loadHistory();
    } else {
      setErrorMsg(res.message || "Gagal menyimpan.");
    }
    setIsSavingAll(false);
  };

  // Susun hasil per-plan menjadi map { mp: row } supaya mudah dicocokkan
  // ke baris tabel gabungan (baris = MP, kolom = plan).
  const rowsByPlan: Record<Plan, Map<number, PremiCalculatorResult["plans"][number]["rows"][number]>> = {
    A: new Map(),
    B: new Map(),
    C: new Map(),
  };
  if (result) {
    result.plans.forEach(({ plan, rows }) => {
      rows.forEach((row) => rowsByPlan[plan].set(row.masaPertanggungan, row));
    });
  }

  const activeMps = Array.from(
    new Set<number>([...rowsByPlan.A.keys(), ...rowsByPlan.B.keys(), ...rowsByPlan.C.keys()])
  ).sort((a, b) => a - b);

  return (
    <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="bg-white dark:bg-zinc-900 rounded-2xl p-6 md:p-8 shadow-sm border border-border"
      >
        <div className="flex items-center gap-3 mb-1">
          <Calculator className="text-primary" size={26} />
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Kalkulator Premi MDLA</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Masukkan data nasabah untuk membandingkan Premi Bruto & Premi Netto Plan A, B, dan C sekaligus.
        </p>
      </motion.div>

      <motion.form
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05 }}
        onSubmit={handleSubmit}
        className="bg-white dark:bg-zinc-900 rounded-2xl p-5 sm:p-6 border border-border shadow-sm space-y-4"
      >
        {products.length > 1 && (
          <div className="space-y-1.5">
            <label className="text-sm font-semibold">Produk</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full bg-slate-50 dark:bg-zinc-800 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-semibold">Nama Nasabah</label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Cth: Mr Andalan"
              className="w-full bg-slate-50 dark:bg-zinc-800 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold">Usia (1-70 tahun)</label>
            <input
              type="number"
              min={1}
              max={70}
              value={clientAge}
              onChange={(e) => setClientAge(e.target.value)}
              placeholder="Cth: 30"
              className="w-full bg-slate-50 dark:bg-zinc-800 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold">Jenis Kelamin</label>
            <div className="flex gap-2">
              {(["P", "W"] as Gender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setClientGender(g)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                    clientGender === g
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-slate-50 dark:bg-zinc-800 border-border text-muted-foreground hover:border-primary/50"
                  }`}
                >
                  {g === "P" ? "Pria" : "Wanita"}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold">Masa Setor Premi</label>
            <div className="flex gap-2 flex-wrap">
              {(["5", "10", "15", "20", "RP"] as MasaSetor[]).map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => setMasaSetor(ms)}
                  className={`px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                    masaSetor === ms
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-slate-50 dark:bg-zinc-800 border-border text-muted-foreground hover:border-primary/50"
                  }`}
                >
                  {ms === "RP" ? "RP" : `${ms} Thn`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-sm font-semibold">Uang Pertanggungan (min. Rp 100.000.000)</label>
            <input
              type="number"
              min={100000000}
              value={uangPertanggungan}
              onChange={(e) => setUangPertanggungan(e.target.value)}
              placeholder="Cth: 5000000000"
              className="w-full bg-slate-50 dark:bg-zinc-800 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <AnimatePresence>
          {errorMsg && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-2 p-3.5 rounded-xl bg-red-50 text-red-700 text-sm overflow-hidden"
            >
              <AlertCircle size={16} className="shrink-0" /> {errorMsg}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          whileHover={{ scale: isCalculating ? 1 : 1.01 }}
          whileTap={{ scale: isCalculating ? 1 : 0.98 }}
          type="submit"
          disabled={isCalculating}
          className="w-full bg-primary text-primary-foreground font-bold py-3.5 rounded-xl shadow-md flex items-center justify-center gap-2 disabled:opacity-70"
        >
          {isCalculating ? <Loader2 className="animate-spin" size={20} /> : "Hitung Premi"}
        </motion.button>
      </motion.form>

      {/* Tabel hasil gabungan: baris = Masa Pertanggungan, kolom = Plan A/B/C berdampingan */}
      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="bg-white dark:bg-zinc-900 rounded-2xl border border-border shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-50 dark:bg-zinc-800 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm sm:text-base">Perbandingan Plan A, B, C</h3>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-900 text-white text-xs font-semibold">
                    {result.input.clientName}
                  </span>
                  <span className="text-xs text-muted-foreground">{result.input.clientAge} tahun</span>
                  <span className="text-muted-foreground/40">·</span>
                  <span className="text-xs text-muted-foreground">
                    {result.input.clientGender === "P" ? "Pria" : "Wanita"}
                  </span>
                  <span className="text-muted-foreground/40">·</span>
                  <span className="text-xs text-muted-foreground">
                    Setor {result.input.masaSetor === "RP" ? "RP" : `${result.input.masaSetor} thn`}
                  </span>
                </div>
              </div>
              <motion.button
                whileHover={{ scale: allSaved ? 1 : 1.02 }}
                whileTap={{ scale: allSaved ? 1 : 0.97 }}
                onClick={handleSaveAll}
                disabled={isSavingAll || allSaved}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors shrink-0 ${
                  allSaved
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-primary/10 text-primary hover:bg-primary/20"
                }`}
              >
                {isSavingAll ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : allSaved ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <Save size={16} />
                )}
                {allSaved ? "Semua Tersimpan" : "Simpan Semua Hasil"}
              </motion.button>
            </div>

            <AnimatePresence>
              {saveMsg && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="px-5 py-2.5 bg-emerald-50 text-emerald-700 text-xs font-medium overflow-hidden"
                >
                  {saveMsg}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[760px] border-separate border-spacing-0">
                <thead>
                  <tr className="text-left text-xs">
                    <th className="px-5 py-3 font-semibold sticky left-0 bg-slate-100 dark:bg-zinc-800 border-b border-border z-10">MP</th>
                    <th className="px-4 py-3 font-bold text-center text-white bg-blue-600" colSpan={2}>Plan A</th>
                    <th className="px-4 py-3 font-bold text-center text-white bg-violet-600" colSpan={2}>Plan B</th>
                    <th className="px-4 py-3 font-bold text-center text-white bg-emerald-600" colSpan={2}>Plan C</th>
                  </tr>
                  <tr className="text-left text-[11px]">
                    <th className="px-5 py-2 sticky left-0 bg-slate-100 dark:bg-zinc-800 border-b border-border z-10"></th>
                    <th className="px-4 py-2 font-bold text-blue-800 bg-blue-100 dark:bg-blue-950/40 border-b border-l border-blue-200 dark:border-blue-900/40">Bruto</th>
                    <th className="px-4 py-2 font-bold text-blue-800 bg-blue-100 dark:bg-blue-950/40 border-b border-r border-blue-200 dark:border-blue-900/40">Netto</th>
                    <th className="px-4 py-2 font-bold text-violet-800 bg-violet-100 dark:bg-violet-950/40 border-b border-l border-violet-200 dark:border-violet-900/40">Bruto</th>
                    <th className="px-4 py-2 font-bold text-violet-800 bg-violet-100 dark:bg-violet-950/40 border-b border-r border-violet-200 dark:border-violet-900/40">Netto</th>
                    <th className="px-4 py-2 font-bold text-emerald-800 bg-emerald-100 dark:bg-emerald-950/40 border-b border-l border-emerald-200 dark:border-emerald-900/40">Bruto</th>
                    <th className="px-4 py-2 font-bold text-emerald-800 bg-emerald-100 dark:bg-emerald-950/40 border-b border-r border-emerald-200 dark:border-emerald-900/40">Netto</th>
                  </tr>
                </thead>
                <tbody>
                  {activeMps.map((mp) => {
                    const a = rowsByPlan.A.get(mp);
                    const b = rowsByPlan.B.get(mp);
                    const c = rowsByPlan.C.get(mp);

                    const cell = (row: typeof a, key: "premiBruto" | "premiNetto") => {
                      if (!row) return <span className="text-muted-foreground/25">—</span>;
                      const val = row[key];
                      if (val === "N/A")
                        return (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700">
                            N/A
                          </span>
                        );
                      if (val === null) return <span className="text-muted-foreground/25">—</span>;
                      return formatRupiah(val as number);
                    };

                    return (
                      <tr key={mp} className="transition-colors">
                        <td className="px-5 py-3.5 font-bold sticky left-0 bg-slate-50 dark:bg-zinc-800 border-b border-border z-10">{mp} Thn</td>
                        <td className="px-4 py-3.5 bg-blue-50/50 dark:bg-blue-950/10 border-b border-l border-blue-100 dark:border-blue-900/20">{cell(a, "premiBruto")}</td>
                        <td className="px-4 py-3.5 font-semibold bg-blue-50/50 dark:bg-blue-950/10 border-b border-r border-blue-100 dark:border-blue-900/20">{cell(a, "premiNetto")}</td>
                        <td className="px-4 py-3.5 bg-violet-50/50 dark:bg-violet-950/10 border-b border-l border-violet-100 dark:border-violet-900/20">{cell(b, "premiBruto")}</td>
                        <td className="px-4 py-3.5 font-semibold bg-violet-50/50 dark:bg-violet-950/10 border-b border-r border-violet-100 dark:border-violet-900/20">{cell(b, "premiNetto")}</td>
                        <td className="px-4 py-3.5 bg-emerald-50/50 dark:bg-emerald-950/10 border-b border-l border-emerald-100 dark:border-emerald-900/20">{cell(c, "premiBruto")}</td>
                        <td className="px-4 py-3.5 font-semibold bg-emerald-50/50 dark:bg-emerald-950/10 border-b border-r border-emerald-100 dark:border-emerald-900/20">{cell(c, "premiNetto")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Riwayat perhitungan agent */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-white dark:bg-zinc-900 rounded-2xl border border-border shadow-sm overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-50 dark:bg-zinc-800 border-b border-border flex items-center gap-2">
          <History size={18} className="text-muted-foreground" />
          <h3 className="font-bold text-sm sm:text-base">Riwayat Perhitungan Saya</h3>
        </div>

        {isHistoryLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground text-sm py-8 justify-center">
            <Loader2 className="w-4 h-4 animate-spin" /> Memuat riwayat...
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            Belum ada riwayat perhitungan yang tersimpan.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {sessions.map((session) => (
              <motion.button
                key={session.sessionId}
                onClick={() => setOpenSession(session)}
                whileHover={{ backgroundColor: "rgba(0,0,0,0.02)" }}
                whileTap={{ scale: 0.995 }}
                className="w-full flex items-center gap-4 px-5 py-4 text-left transition-colors group"
              >
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-white font-bold text-base shrink-0 shadow-sm">
                  {session.clientName.charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-5 gap-y-1">
                  <p className="text-sm">
                    <span className="text-muted-foreground">Nama: </span>
                    <span className="font-bold">{session.clientName}</span>
                  </p>
                  <p className="text-sm">
                    <span className="text-muted-foreground">Usia: </span>
                    <span className="font-semibold">{session.clientAge} thn</span>
                  </p>
                  <p className="text-sm">
                    <span className="text-muted-foreground">Kelamin: </span>
                    <span className="font-semibold">
                      {session.clientGender === "P" ? "Pria" : session.clientGender === "W" ? "Wanita" : "-"}
                    </span>
                  </p>
                  <p className="text-sm">
                    <span className="text-muted-foreground">Tgl: </span>
                    <span className="font-semibold">{formatDate(session.createdAt)}</span>
                  </p>
                </div>

                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">
                  {session.rows.length} hasil
                </span>

                <ChevronRight size={20} className="text-muted-foreground shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </motion.button>
            ))}
          </div>
        )}
      </motion.div>

      {/* Modal detail sesi riwayat */}
      <SessionDetailModal session={openSession} onClose={() => setOpenSession(null)} />
    </div>
  );
}

// ============================================================
// Modal popup: detail satu sesi riwayat (semua plan+MP yang disimpan
// dalam satu kali klik "Simpan Semua Hasil")
// ============================================================
function SessionDetailModal({
  session,
  onClose,
}: {
  session: CalculationSession | null;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {session && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-md p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-zinc-900 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-auto max-h-[85vh] flex flex-col"
          >
            <div className="flex items-center gap-3 px-5 sm:px-6 py-5 border-b border-border shrink-0 bg-slate-50 dark:bg-zinc-800">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-white font-bold text-base shrink-0 shadow-sm">
                {session.clientName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold truncate">{session.clientName}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {session.clientAge} thn · {formatDate(session.createdAt)}
                </p>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-muted-foreground hover:bg-white dark:hover:bg-zinc-700 transition-colors shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto">
              {(["A", "B", "C"] as const).map((plan) => {
                const planRows = session.rows.filter((r) => r.plan_chosen === plan);
                if (planRows.length === 0) return null;

                const style =
                  plan === "A"
                    ? { header: "bg-blue-600", sub: "bg-blue-50 dark:bg-blue-950/30 text-blue-800" }
                    : plan === "B"
                    ? { header: "bg-violet-600", sub: "bg-violet-50 dark:bg-violet-950/30 text-violet-800" }
                    : { header: "bg-emerald-600", sub: "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800" };

                return (
                  <div key={plan}>
                    <div className={`px-5 sm:px-6 py-2.5 text-center text-white font-bold text-sm ${style.header}`}>
                      Plan {plan}
                    </div>
                    <div className={`grid grid-cols-3 px-5 sm:px-6 py-2 text-xs font-bold ${style.sub}`}>
                      <span>MP</span>
                      <span className="text-right">Bruto</span>
                      <span className="text-right">Netto</span>
                    </div>
                    {planRows.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-3 px-5 sm:px-6 py-3 text-sm border-b border-border last:border-0"
                      >
                        <span className="font-bold">
                          {row.masa_pertanggungan ? `${row.masa_pertanggungan} Thn` : "-"}
                        </span>
                        <span className="text-right text-muted-foreground">{formatRupiah(row.premi_bruto)}</span>
                        <span className="text-right font-bold">{formatRupiah(row.premi_netto)}</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}