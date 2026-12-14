"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, Upload, Loader2, CheckCircle, Pencil, X } from "lucide-react";

import {
  createTrainingModule,
  updateTrainingModule,
  deleteTrainingModule,
} from "@/controllers/lmsAdminController";
import { fetchModules } from "@/controllers/agentController";
import type { TrainingModule, ChapterType } from "@/types";
import { TRAINING_SECTIONS, categoryLabel, type TrainingCategory } from "@/lib/trainingCategories";

interface ChapterFormRow {
  chapter_id?: number; // ada isinya kalau ini chapter existing (mode edit)
  title: string;
  type: ChapterType;
  file: File | null;
  existingUrl?: string | null;
  existingTotalPages?: number | null;
}

const emptyChapter: ChapterFormRow = { title: "", type: "pdf", file: null };

export function LmsTab() {
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [moduleTitle, setModuleTitle] = useState("");
  const [category, setCategory] = useState<TrainingCategory>("produk");
  const [chapters, setChapters] = useState<ChapterFormRow[]>([{ ...emptyChapter }]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: string; text: string }>({ type: "", text: "" });

  const [existingModules, setExistingModules] = useState<TrainingModule[]>([]);
  const [isListLoading, setIsListLoading] = useState(true);

  const loadModules = useCallback(async () => {
    setIsListLoading(true);
    const data = await fetchModules();
    setExistingModules(data);
    setIsListLoading(false);
  }, []);

  useEffect(() => {
    loadModules();
  }, [loadModules]);

  const isEditing = editingModuleId !== null;

  const resetForm = () => {
    setEditingModuleId(null);
    setModuleTitle("");
    setCategory("produk");
    setChapters([{ ...emptyChapter }]);
    setStatusMsg({ type: "", text: "" });
  };

  const startEdit = (mod: TrainingModule) => {
    setEditingModuleId(mod.id);
    setModuleTitle(mod.title);
    setCategory(mod.category ?? "produk");
    setChapters(
      mod.media_urls.map((c) => ({
        chapter_id: c.chapter_id,
        title: c.title,
        type: c.type,
        file: null,
        existingUrl: c.url,
        existingTotalPages: c.total_pages ?? null,
      }))
    );
    setStatusMsg({ type: "", text: "" });
    // Scroll ke form supaya admin langsung lihat perubahan mode
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const addChapterField = () => {
    setChapters([...chapters, { ...emptyChapter }]);
  };

  const removeChapterField = (index: number) => {
    setChapters(chapters.filter((_, i) => i !== index));
  };

  const updateChapter = (index: number, patch: Partial<ChapterFormRow>) => {
    const updated = [...chapters];
    updated[index] = { ...updated[index], ...patch };
    setChapters(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleTitle) {
      setStatusMsg({ type: "error", text: "Judul modul wajib diisi." });
      return;
    }
    for (let i = 0; i < chapters.length; i++) {
      const chap = chapters[i];
      const hasFile = isEditing ? chap.file || chap.existingUrl : chap.file;
      if (!chap.title || !hasFile) {
        setStatusMsg({ type: "error", text: `Chapter ${i + 1} belum lengkap judul atau file-nya.` });
        return;
      }
    }

    setIsSubmitting(true);
    setStatusMsg({ type: "", text: "" });

    const moduleType = chapters.every((c) => c.type === "video") ? "video" : "slide";

    if (isEditing) {
      const original = existingModules.find((m) => m.id === editingModuleId);
      const result = await updateTrainingModule(
        editingModuleId!,
        moduleTitle,
        moduleType,
        chapters.map((c) => ({
          chapter_id: c.chapter_id || 0,
          title: c.title,
          type: c.type,
          file: c.file,
          existingUrl: c.existingUrl || null,
          existingTotalPages: c.existingTotalPages ?? null,
        })),
        original?.media_urls || [],
        category
      );

      if (result.success) {
        setStatusMsg({ type: "success", text: result.message! });
        resetForm();
        loadModules();
      } else {
        setStatusMsg({ type: "error", text: result.message! });
      }
    } else {
      const result = await createTrainingModule(
        moduleTitle,
        moduleType,
        chapters.map((c) => ({ title: c.title, type: c.type, file: c.file as File })),
        existingModules.length,
        category
      );

      if (result.success) {
        setStatusMsg({ type: "success", text: result.message! });
        setModuleTitle("");
        setChapters([{ ...emptyChapter }]);
        loadModules();
      } else {
        setStatusMsg({ type: "error", text: result.message! });
      }
    }
    setIsSubmitting(false);
  };

  const handleDelete = async (mod: TrainingModule) => {
    if (!confirm(`Hapus modul "${mod.title}"? Semua file di dalamnya akan ikut terhapus.`)) return;
    // Pesan status dipakai bersama form unggah — tanpa ini pesan lama
    // ("berhasil diunggah") tetap tampil setelah modul dihapus.
    setStatusMsg({ type: "", text: "" });
    const result = await deleteTrainingModule(mod.id, mod.media_urls);
    if (result.success) {
      if (editingModuleId === mod.id) resetForm();
      setStatusMsg({ type: "success", text: `Modul "${mod.title}" berhasil dihapus.` });
      loadModules();
    } else {
      setStatusMsg({ type: "error", text: result.message || "Gagal menghapus modul." });
    }
  };

  return (
    <div className="max-w-3xl space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-800">
          Manajemen Modul & Chapter LMS
        </h1>
        <p className="text-sm text-slate-500">
          Unggah materi pelatihan baru lengkap dengan struktur multi-chapter (PDF atau Video).
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-4 sm:p-6 shadow-border space-y-5 sm:space-y-6"
      >
        {isEditing && (
          <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-sm text-amber-800">
            <span className="font-medium">Mode edit: {moduleTitle || "modul"}</span>
            <button
              type="button"
              onClick={resetForm}
              className="flex items-center gap-1 text-xs font-semibold hover:text-amber-900"
            >
              <X size={14} /> Batal
            </button>
          </div>
        )}

        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700">Judul Modul Utama</label>
          <input
            type="text"
            placeholder="Cth: Pelatihan Dasar Asuransi Jiwa & COI"
            value={moduleTitle}
            onChange={(e) => setModuleTitle(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
          />
        </div>

        {/* Menentukan di menu mana materi ini muncul untuk agent. */}
        <div className="space-y-2">
          <label htmlFor="lms-category" className="text-sm font-semibold text-slate-700">
            Kategori (menu di sisi agent)
          </label>
          <select
            id="lms-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as TrainingCategory)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            {TRAINING_SECTIONS.map((section) => (
              <optgroup key={section.key} label={section.label}>
                {section.categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="space-y-4 pt-4 border-t border-slate-100">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm sm:text-base text-slate-800">Daftar Chapter / Bab Materi</h3>
            <button
              type="button"
              onClick={addChapterField}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900/5 text-slate-700 hover:bg-slate-900/10 transition-colors shrink-0"
            >
              <Plus size={14} /> <span className="hidden xs:inline">Tambah</span> Chapter
            </button>
          </div>

          <div className="space-y-3">
            {chapters.map((chap, index) => (
              <div
                key={index}
                className="flex flex-col gap-3 bg-slate-50/50 p-3.5 sm:p-4 rounded-xl border border-slate-200"
              >
                <div className="flex items-center gap-2 sm:gap-3">
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-900/5 text-slate-700 font-bold flex items-center justify-center shrink-0 text-xs">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    placeholder={`Judul Chapter ${index + 1}`}
                    value={chap.title}
                    onChange={(e) => updateChapter(index, { title: e.target.value })}
                    className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                  {chapters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeChapterField(index)}
                      aria-label="Hapus chapter"
                      className="p-1.5 sm:p-2 text-slate-400 hover:text-red-500 transition-colors shrink-0"
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>

                <select
                  value={chap.type}
                  onChange={(e) => updateChapter(index, { type: e.target.value as ChapterType, file: null })}
                  className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium w-full sm:w-32"
                >
                  <option value="pdf">PDF</option>
                  <option value="video">Video</option>
                </select>

                <label className="flex items-center justify-center gap-2 cursor-pointer bg-white border border-dashed border-slate-300 hover:border-slate-400 px-4 py-2.5 rounded-lg text-xs font-medium transition-colors">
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

        <motion.button
          whileHover={{ scale: isSubmitting ? 1 : 1.01 }}
          whileTap={{ scale: isSubmitting ? 1 : 0.96 }}
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-primary text-primary-foreground font-bold py-3 sm:py-3.5 rounded-xl shadow-md hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-70 text-sm sm:text-base"
        >
          {isSubmitting ? (
            <Loader2 className="animate-spin" size={20} />
          ) : isEditing ? (
            "Simpan Perubahan"
          ) : (
            "Simpan & Publikasikan Modul"
          )}
        </motion.button>
      </form>

      {/* Daftar modul yang sudah ada */}
      <div className="bg-white rounded-2xl shadow-border p-4 sm:p-6 space-y-3">
        <h3 className="font-bold text-sm sm:text-base text-slate-800">Modul Terpublikasi</h3>
        {isListLoading ? (
          <div className="space-y-2">
            {[...Array(2)].map((_, i) => (
              <ModuleRowSkeleton key={i} delay={i * 0.08} />
            ))}
          </div>
        ) : existingModules.length === 0 ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-slate-400 py-4">
            Belum ada modul yang dibuat.
          </motion.p>
        ) : (
          <motion.div
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
            className="space-y-2"
          >
          <AnimatePresence>
            {existingModules.map((mod) => (
              <motion.div
                key={mod.id}
                layout
                variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
                exit={{ opacity: 0, x: -16, transition: { duration: 0.2 } }}
                transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                  editingModuleId === mod.id
                    ? "border-amber-300 bg-amber-50/50"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">{mod.title}</p>
                  <p className="text-xs text-slate-400">
                    <span className="font-semibold text-primary">{categoryLabel(mod.category)}</span> ·{" "}
                    {mod.media_urls.length} chapter ·{" "}
                    {mod.media_urls.filter((c) => c.type === "pdf").length} PDF,{" "}
                    {mod.media_urls.filter((c) => c.type === "video").length} Video
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => startEdit(mod)}
                    className="p-2 text-slate-400 hover:text-slate-700 transition-colors"
                    title="Edit modul"
                    aria-label="Edit modul"
                  >
                    <Pencil size={17} />
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => handleDelete(mod)}
                    className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                    title="Hapus modul"
                    aria-label="Hapus modul"
                  >
                    <Trash2 size={17} />
                  </motion.button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          </motion.div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Skeleton row — placeholder shimmer selagi daftar modul dimuat
// ============================================================
function ModuleRowSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay }}
      className="relative flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden"
    >
      <div className="space-y-1.5 min-w-0 flex-1">
        <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
        <div className="h-3 w-28 rounded bg-slate-200 animate-pulse" />
      </div>
      <div className="flex gap-1 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-slate-200 animate-pulse" />
        <div className="w-8 h-8 rounded-lg bg-slate-200 animate-pulse" />
      </div>
      <div
        className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite]"
        style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.7), transparent)" }}
      />
    </motion.div>
  );
}