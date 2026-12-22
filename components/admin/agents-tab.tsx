"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  UserPlus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  MoreVertical,
  KeyRound,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import {
  registerNewAgent,
  getAgentsList,
  resetAgentPassword,
  updateAgentProfile,
  deleteAgent,
} from "@/controllers/adminController";
import { PasswordInput } from "@/components/ui/password-input";

interface AgentData {
  id: string;
  full_name: string;
  agency_team: string;
  avatar_url: string | null;
  email: string;
  progress_percentage: number;
}

export function AgentsTab() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isListLoading, setIsListLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });
  const [agentsList, setAgentsList] = useState<AgentData[]>([]);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<
    { type: "reset" | "edit" | "delete"; agent: AgentData } | null
  >(null);

  const fetchAgents = async () => {
    setIsListLoading(true);
    const res = await getAgentsList();
    if (res.success) setAgentsList(res.data!);
    setIsListLoading(false);
  };

  useEffect(() => {
    fetchAgents();
  }, []);

  const handleRegisterAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setStatusMsg({ type: "error", text: "Kata sandi belum memenuhi syarat keamanan." });
      return;
    }
    setIsLoading(true);
    setStatusMsg({ type: "", text: "" });

    const result = await registerNewAgent(email, password, fullName);

    if (result.success) {
      setStatusMsg({ type: "success", text: result.message! });
      setFullName(""); setEmail(""); setPassword("");
      fetchAgents();
    } else {
      setStatusMsg({ type: "error", text: result.message! });
    }
    setIsLoading(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 animate-in fade-in slide-in-from-right-8 duration-300">
      {/* Kolom Kiri: Form */}
      <div className="lg:col-span-1">
        <div className="bg-white rounded-2xl p-5 sm:p-6 md:p-8 border border-slate-200 shadow-sm lg:sticky lg:top-24">
          <div className="flex items-center gap-4 mb-6 pb-4 border-b border-slate-100">
            <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0"><UserPlus className="w-5 h-5" /></div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Daftarkan Agen</h2>
              <p className="text-xs text-slate-500">Tambahkan akun ke sistem.</p>
            </div>
          </div>
          <form onSubmit={handleRegisterAgent} autoComplete="off" className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nama Lengkap</label>
              <input type="text" required autoComplete="off" name="agent-full-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none" placeholder="Masukkan nama..." />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Alamat Email</label>
              <input type="email" required autoComplete="off" name="agent-email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none" placeholder="agen@onevision.com" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kata Sandi Awal</label>
              <PasswordInput value={password} onChange={setPassword} />
            </div>
            {statusMsg.text && (
              <div className={`p-3 rounded-lg flex items-start gap-2 ${statusMsg.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                {statusMsg.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                <p className="text-xs font-medium">{statusMsg.text}</p>
              </div>
            )}
            <button type="submit" disabled={isLoading} className="w-full bg-primary text-primary-foreground text-sm font-medium rounded-lg py-2.5 hover:bg-primary/90 flex justify-center items-center disabled:opacity-70 mt-2">
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : "Buat Akun Sekarang"}
            </button>
          </form>
        </div>
      </div>

      {/* Kolom Kanan: List */}
      <div className="lg:col-span-2">
        <div className="bg-white rounded-2xl p-4 sm:p-6 md:p-8 border border-slate-200 shadow-sm min-h-[500px]">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl shrink-0"><BookOpen className="w-5 h-5" /></div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">Status Pelatihan Agen</h2>
                <p className="text-xs text-slate-500 hidden sm:block">Pantau progres penyelesaian modul pelatihan.</p>
              </div>
            </div>
            <span className="bg-slate-100 text-slate-600 text-xs font-bold px-3 py-1 rounded-full shrink-0">{agentsList.length} Agen</span>
          </div>

          <div className="space-y-4 sm:space-y-6">
            {isListLoading ? (
              <div className="space-y-4">
                {[...Array(3)].map((_, i) => (
                  <AgentRowSkeleton key={i} delay={i * 0.08} />
                ))}
              </div>
            ) : agentsList.length === 0 ? (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-sm text-slate-500 text-center py-10"
              >
                Belum ada agen terdaftar di sistem.
              </motion.p>
            ) : (
              <motion.div
                initial="hidden"
                animate="show"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}
                className="space-y-4 sm:space-y-6"
              >
              <AnimatePresence>
              {agentsList.map((agent) => (
                <motion.div
                  key={agent.id}
                  layout
                  variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
                  exit={{ opacity: 0, x: -20, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                  className="relative p-4 rounded-xl border border-slate-100 hover:shadow-md transition-shadow bg-slate-50/50"
                >
                  <div className="flex justify-between items-start mb-3 gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {agent.avatar_url ? (
                        <img
                          src={agent.avatar_url}
                          alt={agent.full_name}
                          className="w-10 h-10 rounded-full object-cover border border-primary/20 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary border border-primary/20 shrink-0">
                          {agent.full_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{agent.full_name}</h3>
                        <p className="text-xs text-slate-500 truncate">{agent.agency_team}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap tabular-nums ${agent.progress_percentage === 100 ? "bg-emerald-100 text-emerald-700" : agent.progress_percentage > 0 ? "bg-blue-100 text-blue-700" : "bg-slate-200 text-slate-600"}`}>
                        {agent.progress_percentage}%
                      </span>

                      <div className="relative">
                        <button
                          onClick={() => setOpenMenuId(openMenuId === agent.id ? null : agent.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition-colors"
                        >
                          <MoreVertical size={16} />
                        </button>

                        <AnimatePresence>
                        {openMenuId === agent.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setOpenMenuId(null)} />
                            <motion.div
                              initial={{ opacity: 0, y: -6, scale: 0.97 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: -6, scale: 0.97 }}
                              transition={{ duration: 0.15 }}
                              className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl border border-slate-200 shadow-lg z-20 py-1.5 overflow-hidden"
                            >
                              <button
                                onClick={() => { setActiveModal({ type: "reset", agent }); setOpenMenuId(null); }}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                              >
                                <KeyRound size={15} className="text-slate-400" /> Reset Password
                              </button>
                              <button
                                onClick={() => { setActiveModal({ type: "edit", agent }); setOpenMenuId(null); }}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                              >
                                <Pencil size={15} className="text-slate-400" /> Edit Data
                              </button>
                              <button
                                onClick={() => { setActiveModal({ type: "delete", agent }); setOpenMenuId(null); }}
                                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                              >
                                <Trash2 size={15} /> Hapus Akun
                              </button>
                            </motion.div>
                          </>
                        )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                    {/* scaleX, bukan width — width memicu reflow tiap frame,
                        scaleX cuma compositor (GPU), hasil visualnya identik. */}
                    <motion.div
                      className={`h-full w-full rounded-full ${agent.progress_percentage === 100 ? "bg-emerald-500" : "bg-primary"}`}
                      style={{ transformOrigin: "left" }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: agent.progress_percentage / 100 }}
                      transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1], delay: 0.15 }}
                    ></motion.div>
                  </div>
                </motion.div>
              ))}
              </AnimatePresence>
              </motion.div>
            )}
          </div>
        </div>
      </div>

      {activeModal?.type === "reset" && (
        <ResetPasswordModal agent={activeModal.agent} onClose={() => setActiveModal(null)} />
      )}
      {activeModal?.type === "edit" && (
        <EditAgentModal agent={activeModal.agent} onClose={() => setActiveModal(null)} onSaved={fetchAgents} />
      )}
      {activeModal?.type === "delete" && (
        <DeleteAgentModal agent={activeModal.agent} onClose={() => setActiveModal(null)} onDeleted={fetchAgents} />
      )}
    </div>
  );
}

// ============================================================
// Modal: Reset Password
// ============================================================
function ResetPasswordModal({ agent, onClose }: { agent: AgentData; onClose: () => void }) {
  const [newPassword, setNewPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  useEffect(() => {
    if (!msg.text) return;
    const t = setTimeout(() => setMsg({ type: "", text: "" }), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMsg({ type: "", text: "" });
    const result = await resetAgentPassword(agent.id, newPassword);
    if (result.success) {
      setMsg({ type: "success", text: result.message! });
      setTimeout(onClose, 1200);
    } else {
      setMsg({ type: "error", text: result.message! });
    }
    setIsSubmitting(false);
  };

  return (
    <ModalShell onClose={onClose} title="Reset Password Agen">
      <p className="text-sm text-slate-500 mb-4">
        Atur ulang password untuk <span className="font-semibold text-slate-800">{agent.full_name}</span>. Password baru berlaku langsung.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <PasswordInput value={newPassword} onChange={setNewPassword} />
        {msg.text && (
          <div className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${msg.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
            {msg.type === "success" ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />} {msg.text}
          </div>
        )}
        <button
          type="submit"
          disabled={isSubmitting || newPassword.length < 8}
          className="w-full bg-primary text-primary-foreground text-sm font-medium rounded-lg py-2.5 hover:bg-primary/90 flex justify-center items-center disabled:opacity-50"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Simpan Password Baru"}
        </button>
      </form>
    </ModalShell>
  );
}

// ============================================================
// Modal: Edit Data Agent
// ============================================================
function EditAgentModal({
  agent,
  onClose,
  onSaved,
}: {
  agent: AgentData;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState(agent.full_name);
  const [agencyTeam, setAgencyTeam] = useState(agent.agency_team === "Belum masuk tim" ? "" : agent.agency_team);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  useEffect(() => {
    if (!msg.text) return;
    const t = setTimeout(() => setMsg({ type: "", text: "" }), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMsg({ type: "", text: "" });
    const result = await updateAgentProfile(agent.id, { full_name: fullName, agency_team: agencyTeam });
    if (result.success) {
      setMsg({ type: "success", text: result.message! });
      onSaved();
      setTimeout(onClose, 900);
    } else {
      setMsg({ type: "error", text: result.message! });
    }
    setIsSubmitting(false);
  };

  return (
    <ModalShell onClose={onClose} title="Edit Data Agen">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nama Lengkap</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tim / Kelompok Agen</label>
          <input
            type="text"
            value={agencyTeam}
            onChange={(e) => setAgencyTeam(e.target.value)}
            placeholder="Cth: Tim Surabaya Timur"
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
          />
        </div>
        {msg.text && (
          <div className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${msg.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
            {msg.type === "success" ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />} {msg.text}
          </div>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-primary text-primary-foreground text-sm font-medium rounded-lg py-2.5 hover:bg-primary/90 flex justify-center items-center disabled:opacity-50"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Simpan Perubahan"}
        </button>
      </form>
    </ModalShell>
  );
}

// ============================================================
// Modal: Hapus Akun (konfirmasi ketik nama)
// ============================================================
function DeleteAgentModal({
  agent,
  onClose,
  onDeleted,
}: {
  agent: AgentData;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [confirmText, setConfirmText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  useEffect(() => {
    if (!msg.text) return;
    const t = setTimeout(() => setMsg({ type: "", text: "" }), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  const canDelete = confirmText.trim() === agent.full_name.trim();

  const handleDelete = async () => {
    setIsSubmitting(true);
    setMsg({ type: "", text: "" });
    const result = await deleteAgent(agent.id);
    if (result.success) {
      onDeleted();
      onClose();
    } else {
      setMsg({ type: "error", text: result.message! });
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell onClose={onClose} title="Hapus Akun Agen">
      <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs font-medium mb-4">
        Tindakan ini permanen dan tidak dapat dibatalkan. Semua data progres pelatihan {agent.full_name} akan ikut terhapus.
      </div>
      <p className="text-sm text-slate-600 mb-2">
        Ketik <span className="font-bold text-slate-900">{agent.full_name}</span> untuk konfirmasi:
      </p>
      <input
        type="text"
        value={confirmText}
        onChange={(e) => setConfirmText(e.target.value)}
        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-400 outline-none mb-4"
        placeholder={agent.full_name}
      />
      {msg.text && (
        <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs font-medium mb-4 flex items-center gap-2">
          <AlertCircle size={14} /> {msg.text}
        </div>
      )}
      <div className="flex gap-3">
        <button
          onClick={onClose}
          className="flex-1 bg-slate-100 text-slate-700 text-sm font-medium rounded-lg py-2.5 hover:bg-slate-200"
        >
          Batal
        </button>
        <button
          onClick={handleDelete}
          disabled={!canDelete || isSubmitting}
          className="flex-1 bg-red-600 text-white text-sm font-medium rounded-lg py-2.5 hover:bg-red-700 flex justify-center items-center disabled:opacity-40"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Hapus Permanen"}
        </button>
      </div>
    </ModalShell>
  );
}

// ============================================================
// Shell modal generik
// ============================================================
function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl p-5 sm:p-6 w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 my-auto max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

// ============================================================
// Skeleton row — placeholder shimmer selagi daftar agen dimuat
// ============================================================
function AgentRowSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay }}
      className="relative p-4 rounded-xl border border-slate-100 bg-slate-50/50 overflow-hidden"
    >
      <div className="flex justify-between items-start mb-3 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-slate-200 animate-pulse shrink-0" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-28 rounded bg-slate-200 animate-pulse" />
            <div className="h-3 w-20 rounded bg-slate-200 animate-pulse" />
          </div>
        </div>
        <div className="h-5 w-10 rounded-full bg-slate-200 animate-pulse shrink-0" />
      </div>
      <div className="w-full bg-slate-200 rounded-full h-2.5" />
      <div
        className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite]"
        style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.6), transparent)" }}
      />
    </motion.div>
  );
}