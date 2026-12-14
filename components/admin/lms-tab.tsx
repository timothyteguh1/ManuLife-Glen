"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import {
  createTrainingModule,
  updateTrainingModule,
  deleteTrainingModule,
  moveTrainingModule,
  setTrainingModulePublished,
} from "@/controllers/lmsAdminController";
import { fetchModules } from "@/controllers/agentController";
import { fetchContentStructure, type ContentSection } from "@/lib/contentStructure";
import type { TrainingModule, ChapterType } from "@/types";

interface ChapterFormRow {
  chapter_id?: number; // ada isinya kalau ini bab yang sudah tersimpan (mode edit)
  title: string;
  type: ChapterType;
  file: File | null;
  existingUrl?: string | null;
}

const emptyChapter: ChapterFormRow = { title: "", type: "pdf", file: null };

const iconButton =
  "p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-30 disabled:pointer-events-none";

export function LmsTab() {
  const [structure, setStructure] = useState<ContentSection[]>([]);
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [moduleTitle, setModuleTitle] = useState("");
  const [category, setCategory] = useState("");
  const [chapters, setChapters] = useState<ChapterFormRow[]>([{ ...emptyChapter }]);
  const [submitting, setSubmitting] = useState<null | "draft" | "publish">(null);
  const [statusMsg, setStatusMsg] = useState<{ type: string; text: string }>({ type: "", text: "" });

  const [existingModules, setExistingModules] = useState<TrainingModule[]>([]);
  const [isListLoading, setIsListLoading] = useState(true);
  const [busyModuleId, setBusyModuleId] = useState<string | null>(null);

  const firstCategory = structure[0]?.categories[0]?.key ?? "";

  const loadData = useCallback(async () => {
    const [modules, tree] = await Promise.all([fetchModules(), fetchContentStructure()]);
    setExistingModules(modules);
    setStructure(tree);
    setIsListLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- muat data awal dari Supabase
    loadData();
  }, [loadData]);

  const isEditing = editingModuleId !== null;
  const selectedCategory = category || firstCategory;

  const resetForm = () => {
    setEditingModuleId(null);
    setModuleTitle("");
    setCategory("");
    setChapters([{ ...emptyChapter }]);
  };

  const startEdit = (mod: TrainingModule) => {
    setEditingModuleId(mod.id);
    setModuleTitle(mod.title);
    setCategory(mod.category);
    setChapters(
      mod.media_urls.map((c) => ({
        chapter_id: c.chapter_id,
        title: c.title,
        type: c.type,
        file: null,
        existingUrl: c.url,
      }))
    );
    setStatusMsg({ type: "", text: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateChapter = (index: number, patch: Partial<ChapterFormRow>) => {
    setChapters((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const moveChapter = (index: number, delta: -1 | 1) => {
    setChapters((rows) => {
      const target = index + delta;
      if (target < 0 || target >= rows.length) return rows;
      const next = [...rows];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const submit = async (publish: boolean) => {
    if (!moduleTitle.trim()) {
      setStatusMsg({ type: "error", text: "Judul materi wajib diisi." });
      return;
    }
    if (!selectedCategory) {
      setStatusMsg({ type: "error", text: "Pilih kategori dulu (buat di tab Kategori Materi)." });
      return;
    }
    for (let i = 0; i < chapters.length; i++) {
      const chap = chapters[i];
      if (!chap.title.trim() || !(chap.file || chap.existingUrl)) {
        setStatusMsg({ type: "error", text: `Bab ${i + 1} belum lengkap judul atau file-nya.` });
        return;
      }
    }

    setSubmitting(publish ? "publish" : "draft");
    setStatusMsg({ type: "", text: "" });
    const moduleType = chapters.every((c) => c.type === "video") ? "video" : "slide";

    const result = isEditing
      ? await updateTrainingModule(
          editingModuleId!,
          moduleTitle.trim(),
          moduleType,
          chapters.map((c) => ({
            chapter_id: c.chapter_id || 0,
            title: c.title.trim(),
            type: c.type,
            file: c.file,
            existingUrl: c.existingUrl || null,
          })),
          selectedCategory,
          publish
        )
      : await createTrainingModule(
          moduleTitle.trim(),
          moduleType,
          chapters.map((c) => ({ title: c.title.trim(), type: c.type, file: c.file as File })),
          selectedCategory,
          publish
        );

    setSubmitting(null);
    setStatusMsg({ type: result.success ? "success" : "error", text: result.message });
    if (result.success) {
      resetForm();
      loadData();
    }
  };

  const runRowAction = async (moduleId: string, action: () => Promise<{ success: boolean; message?: string }>) => {
    setBusyModuleId(moduleId);
    const result = await action();
    if (!result.success) setStatusMsg({ type: "error", text: result.message || "Gagal." });
    await loadData();
    setBusyModuleId(null);
  };

  const handleDelete = async (mod: TrainingModule) => {
    if (!confirm(`Hapus materi "${mod.title}"? Semua file di dalamnya akan ikut terhapus.`)) return;
    setStatusMsg({ type: "", text: "" });
    setBusyModuleId(mod.id);
    const result = await deleteTrainingModule(mod.id);
    setBusyModuleId(null);
    if (result.success) {
      if (editingModuleId === mod.id) resetForm();
      setStatusMsg({ type: "success", text: `Materi "${mod.title}" berhasil dihapus.` });
      loadData();
    } else {
      setStatusMsg({ type: "error", text: result.message || "Gagal menghapus materi." });
    }
  };

  // Materi yang kategorinya tidak ada lagi di struktur (seharusnya tidak
  // terjadi karena FK) tetap ditampilkan supaya bisa dibereskan.
  const knownKeys = new Set(structure.flatMap((s) => s.categories.map((c) => c.key)));
  const orphanModules = existingModules.filter((m) => !knownKeys.has(m.category));

  return (
    <div className="max-w-3xl space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-800">Materi Pelatihan</h1>
        <p className="text-sm text-slate-500">
          Unggah materi (PDF atau video, bisa beberapa bab). Simpan sebagai draft dulu kalau belum siap
          dilihat agent.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(true);
        }}
        className="bg-white rounded-2xl p-4 sm:p-6 shadow-border space-y-5 sm:space-y-6"
      >
        {isEditing && (
          <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-sm text-amber-800">
            <span className="font-medium">Mode edit: {moduleTitle || "materi"}</span>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setStatusMsg({ type: "", text: "" });
              }}
              className="flex items-center gap-1 text-xs font-semibold hover:text-amber-900"
            >
              <X size={14} /> Batal
            </button>
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="lms-title" className="text-sm font-semibold text-slate-700">
            Judul Materi
          </label>
          <input
            id="lms-title"
            type="text"
            placeholder="Cth: Konsep Rekening S.I.P."
            value={moduleTitle}
            onChange={(e) => setModuleTitle(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="lms-category" className="text-sm font-semibold text-slate-700">
            Kategori (menu di sisi agent)
          </label>
          <select
            id="lms-category"
            value={selectedCategory}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            {structure.map((section) => (
              <optgroup key={section.key} label={section.label}>
                {section.categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                    {c.is_hidden ? " (disembunyikan)" : ""}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <p className="text-xs text-slate-400">Sub-bagian bisa ditambah atau diganti namanya di tab Kategori Materi.</p>
        </div>

        <div className="space-y-4 pt-4 border-t border-slate-100">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm sm:text-base text-slate-800">Bab Materi</h3>
            <button
              type="button"
              onClick={() => setChapters((rows) => [...rows, { ...emptyChapter }])}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900/5 text-slate-700 hover:bg-slate-900/10 transition-colors shrink-0"
            >
              <Plus size={14} /> Tambah Bab
            </button>
          </div>

          <div className="space-y-3">
            {chapters.map((chap, index) => (
              <div
                key={chap.chapter_id ?? `new-${index}`}
                className="flex flex-col gap-3 bg-slate-50/50 p-3.5 sm:p-4 rounded-xl border border-slate-200"
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="w-7 h-7 rounded-full bg-slate-900/5 text-slate-700 font-bold flex items-center justify-center shrink-0 text-xs tabular-nums">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    aria-label={`Judul bab ${index + 1}`}
                    placeholder={`Judul bab ${index + 1}`}
                    value={chap.title}
                    onChange={(e) => updateChapter(index, { title: e.target.value })}
                    className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => moveChapter(index, -1)}
                    disabled={index === 0}
                    aria-label="Naikkan bab"
                    className={iconButton}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveChapter(index, 1)}
                    disabled={index === chapters.length - 1}
                    aria-label="Turunkan bab"
                    className={iconButton}
                  >
                    <ArrowDown size={16} />
                  </button>
                  {chapters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setChapters((rows) => rows.filter((_, i) => i !== index))}
                      aria-label="Hapus bab"
                      className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={chap.type}
                    aria-label={`Jenis file bab ${index + 1}`}
                    onChange={(e) => updateChapter(index, { type: e.target.value as ChapterType, file: null })}
                    className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium w-full sm:w-28"
                  >
                    <option value="pdf">PDF</option>
                    <option value="video">Video</option>
                  </select>

                  <label className="flex-1 min-w-0 flex items-center justify-center gap-2 cursor-pointer bg-white border border-dashed border-slate-300 hover:border-slate-400 px-4 py-2.5 rounded-lg text-xs font-medium transition-colors">
                    <Upload size={14} className="text-slate-400 shrink-0" />
                    <span className="truncate">
                      {chap.file
                        ? chap.file.name
                        : chap.existingUrl
                        ? "File sudah ada — pilih file baru untuk mengganti"
                        : `Pilih file ${chap.type === "pdf" ? "PDF" : "video"}`}
                    </span>
                    <input
                      type="file"
                      accept={chap.type === "pdf" ? "application/pdf" : "video/*"}
                      className="hidden"
                      onChange={(e) => updateChapter(index, { file: e.target.files?.[0] || null })}
                    />
                  </label>
                </div>
                {chap.file && chap.existingUrl && (
                  <p className="text-xs text-amber-700">
                    File bab ini diganti — progres agent di bab ini akan direset saat disimpan.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <AnimatePresence>
          {statusMsg.text && (
            <motion.div
              initial={{ opacity: 0, y: -8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25 }}
              role="status"
              className={`flex items-center gap-2 p-4 rounded-xl text-sm border overflow-hidden ${
                statusMsg.type === "success"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-red-50 text-red-700 border-red-200"
              }`}
            >
              {statusMsg.type === "success" && <CheckCircle size={18} className="shrink-0" />}
              <span>{statusMsg.text}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => submit(false)}
            disabled={submitting !== null}
            className="sm:flex-1 border border-slate-300 bg-white text-slate-700 font-semibold py-3 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-60 text-sm"
          >
            {submitting === "draft" ? <Loader2 className="animate-spin" size={18} /> : <EyeOff size={16} />}
            Simpan sebagai Draft
          </button>
          <button
            type="submit"
            disabled={submitting !== null}
            className="sm:flex-1 bg-primary text-primary-foreground font-bold py-3 rounded-xl shadow-md hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-60 text-sm"
          >
            {submitting === "publish" ? <Loader2 className="animate-spin" size={18} /> : <Eye size={16} />}
            {isEditing ? "Simpan & Terbitkan" : "Terbitkan"}
          </button>
        </div>
        <p className="text-xs text-slate-400 -mt-3">Draft hanya terlihat admin. Terbitkan = langsung muncul di menu agent.</p>
      </form>

      {/* Daftar materi per menu & sub-bagian */}
      <div className="bg-white rounded-2xl shadow-border p-4 sm:p-6 space-y-5">
        <h3 className="font-bold text-sm sm:text-base text-slate-800">Daftar Materi</h3>
        {isListLoading ? (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <ModuleRowSkeleton key={i} delay={i * 0.08} />
            ))}
          </div>
        ) : existingModules.length === 0 ? (
          <p className="text-sm text-slate-400 py-4">Belum ada materi.</p>
        ) : (
          <>
            {structure.map((section) => {
              const groups = section.categories
                .map((c) => ({ category: c, items: existingModules.filter((m) => m.category === c.key) }))
                .filter((g) => g.items.length > 0);
              if (groups.length === 0) return null;
              return (
                <div key={section.key} className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{section.label}</p>
                  {groups.map(({ category: cat, items }) => (
                    <div key={cat.key} className="space-y-2">
                      <p className="text-sm font-semibold text-slate-700">
                        {cat.label}
                        {cat.is_hidden && <span className="ml-2 text-xs font-medium text-slate-400">(disembunyikan)</span>}
                      </p>
                      {items.map((mod, i) => (
                        <ModuleRow
                          key={mod.id}
                          mod={mod}
                          isFirst={i === 0}
                          isLast={i === items.length - 1}
                          isEditing={editingModuleId === mod.id}
                          isBusy={busyModuleId === mod.id}
                          onMove={(dir) => runRowAction(mod.id, () => moveTrainingModule(mod.id, dir))}
                          onTogglePublish={() =>
                            runRowAction(mod.id, () => setTrainingModulePublished(mod.id, !mod.is_published))
                          }
                          onEdit={() => startEdit(mod)}
                          onDelete={() => handleDelete(mod)}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              );
            })}
            {orphanModules.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-red-600">Tanpa kategori — edit untuk memindahkan</p>
                {orphanModules.map((mod) => (
                  <ModuleRow
                    key={mod.id}
                    mod={mod}
                    isFirst
                    isLast
                    isEditing={editingModuleId === mod.id}
                    isBusy={busyModuleId === mod.id}
                    onMove={() => {}}
                    onTogglePublish={() =>
                      runRowAction(mod.id, () => setTrainingModulePublished(mod.id, !mod.is_published))
                    }
                    onEdit={() => startEdit(mod)}
                    onDelete={() => handleDelete(mod)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ModuleRow({
  mod,
  isFirst,
  isLast,
  isEditing,
  isBusy,
  onMove,
  onTogglePublish,
  onEdit,
  onDelete,
}: {
  mod: TrainingModule;
  isFirst: boolean;
  isLast: boolean;
  isEditing: boolean;
  isBusy: boolean;
  onMove: (direction: "up" | "down") => void;
  onTogglePublish: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const pdfCount = mod.media_urls.filter((c) => c.type === "pdf").length;
  const videoCount = mod.media_urls.length - pdfCount;
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border transition-colors ${
        isEditing ? "border-amber-300 bg-amber-50/50" : "border-slate-200 bg-slate-50/50"
      } ${isBusy ? "opacity-60" : ""}`}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800 truncate">
          {!mod.is_published && (
            <span className="mr-2 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 align-middle">
              DRAFT
            </span>
          )}
          {mod.title}
        </p>
        <p className="text-xs text-slate-400 tabular-nums">
          {mod.media_urls.length} bab · {pdfCount} PDF, {videoCount} video
        </p>
      </div>
      <div className="flex items-center gap-0.5 shrink-0 self-end sm:self-auto">
        <button type="button" onClick={() => onMove("up")} disabled={isFirst || isBusy} aria-label="Naikkan materi" title="Naikkan" className={iconButton}>
          <ArrowUp size={16} />
        </button>
        <button type="button" onClick={() => onMove("down")} disabled={isLast || isBusy} aria-label="Turunkan materi" title="Turunkan" className={iconButton}>
          <ArrowDown size={16} />
        </button>
        <button
          type="button"
          onClick={onTogglePublish}
          disabled={isBusy}
          aria-label={mod.is_published ? "Jadikan draft" : "Terbitkan"}
          title={mod.is_published ? "Jadikan draft (sembunyikan dari agent)" : "Terbitkan ke agent"}
          className={iconButton}
        >
          {mod.is_published ? <Eye size={16} /> : <EyeOff size={16} className="text-amber-600" />}
        </button>
        <button type="button" onClick={onEdit} disabled={isBusy} aria-label="Edit materi" title="Edit" className={iconButton}>
          <Pencil size={16} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={isBusy}
          aria-label="Hapus materi"
          title="Hapus"
          className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-30"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}

function ModuleRowSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay }}
      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50"
    >
      <div className="space-y-1.5 min-w-0 flex-1">
        <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
        <div className="h-3 w-28 rounded bg-slate-200 animate-pulse" />
      </div>
      <div className="w-24 h-8 rounded-lg bg-slate-200 animate-pulse" />
    </motion.div>
  );
}

