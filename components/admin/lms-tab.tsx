"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, Upload, Loader2, CheckCircle, FileText, PlayCircle } from "lucide-react";

import { createTrainingModule, deleteTrainingModule } from "@/controllers/lmsAdminController";
import { fetchModules } from "@/controllers/agentController";
import type { TrainingModule, ChapterType } from "@/types";

interface ChapterFormRow {
  title: string;
  type: ChapterType;
  file: File | null;
}

export function LmsTab() {
  const [moduleTitle, setModuleTitle] = useState("");
  const [chapters, setChapters] = useState<ChapterFormRow[]>([
    { title: "", type: "pdf", file: null },
  ]);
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

  const addChapterField = () => {
    setChapters([...chapters, { title: "", type: "pdf", file: null }]);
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
      if (!chapters[i].title || !chapters[i].file) {
        setStatusMsg({ type: "error", text: `Chapter ${i + 1} belum lengkap judul atau file-nya.` });
        return;
      }
    }

    setIsSubmitting(true);
    setStatusMsg({ type: "", text: "" });

    // module_type di level modul dianggap 'video' hanya kalau SEMUA chapter video,
    // selain itu 'slide' (karena isinya campuran/PDF-dominan).
    const moduleType = chapters.every((c) => c.type === "video") ? "video" : "slide";

    const result = await createTrainingModule(
      moduleTitle,
      moduleType,
      chapters.map((c) => ({ title: c.title, type: c.type, file: c.file as File })),
      existingModules.length
    );

    if (result.success) {
      setStatusMsg({ type: "success", text: result.message! });
      setModuleTitle("");
      setChapters([{ title: "", type: "pdf", file: null }]);
      loadModules();
    } else {
      setStatusMsg({ type: "error", text: result.message! });
    }
    setIsSubmitting(false);
  };

  const handleDelete = async (mod: TrainingModule) => {
    if (!confirm(`Hapus modul "${mod.title}"? Semua file di dalamnya akan ikut terhapus.`)) return;
    const result = await deleteTrainingModule(mod.id, mod.media_urls);
    if (result.success) {
      loadModules();
    } else {
      alert(result.message);
    }
  };

  return (
    <div className="max-w-3xl space-y-6 animate-in fade-in slide-in-from-right-8 duration-500">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-800">
          Manajemen Modul & Chapter LMS
        </h1>
        <p className="text-sm text-slate-500">
          Unggah materi pelatihan baru lengkap dengan struktur multi-chapter (PDF atau Video).
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6"
      >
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

        <div className="space-y-4 pt-4 border-t border-slate-100">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-base text-slate-800">Daftar Chapter / Bab Materi</h3>
            <button
              type="button"
              onClick={addChapterField}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900/5 text-slate-700 hover:bg-slate-900/10 transition-all"
            >
              <Plus size={14} /> Tambah Chapter
            </button>
          </div>

          <div className="space-y-3">
            {chapters.map((chap, index) => (
              <div
                key={index}
                className="flex flex-col gap-3 bg-slate-50/50 p-4 rounded-xl border border-slate-200"
              >
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-slate-900/5 text-slate-700 font-bold flex items-center justify-center shrink-0 text-xs">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    placeholder={`Judul Chapter ${index + 1}`}
                    value={chap.title}
                    onChange={(e) => updateChapter(index, { title: e.target.value })}
                    className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                  <select
                    value={chap.type}
                    onChange={(e) =>
                      updateChapter(index, { type: e.target.value as ChapterType, file: null })
                    }
                    className="bg-white border border-slate-200 rounded-lg px-2 py-2 text-xs font-medium"
                  >
                    <option value="pdf">PDF</option>
                    <option value="video">Video</option>
                  </select>
                  {chapters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeChapterField(index)}
                      className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>

                <label className="flex items-center justify-center gap-2 cursor-pointer bg-white border border-dashed border-slate-300 hover:border-slate-400 px-4 py-2 rounded-lg text-xs font-medium transition-colors">
                  <Upload size={14} className="text-slate-400" />
                  <span className="truncate max-w-[220px]">
                    {chap.file ? chap.file.name : `Pilih file ${chap.type === "pdf" ? "PDF" : "video"}`}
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

        {statusMsg.text && (
          <div
            className={`flex items-center gap-2 p-4 rounded-xl text-sm border ${
              statusMsg.type === "success"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            {statusMsg.type === "success" && <CheckCircle size={18} />}
            <span>{statusMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-slate-900 text-white font-bold py-3.5 rounded-xl shadow-md hover:bg-slate-800 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
        >
          {isSubmitting ? <Loader2 className="animate-spin" size={20} /> : "Simpan & Publikasikan Modul"}
        </button>
      </form>

      {/* Daftar modul yang sudah ada */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
        <h3 className="font-bold text-base text-slate-800">Modul Terpublikasi</h3>
        {isListLoading ? (
          <div className="text-sm text-slate-400 flex items-center gap-2 py-4">
            <Loader2 className="w-4 h-4 animate-spin" /> Memuat daftar modul...
          </div>
        ) : existingModules.length === 0 ? (
          <p className="text-sm text-slate-400 py-4">Belum ada modul yang dibuat.</p>
        ) : (
          <div className="space-y-2">
            {existingModules.map((mod) => (
              <div
                key={mod.id}
                className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50/50"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-800">{mod.title}</p>
                  <p className="text-xs text-slate-400">
                    {mod.media_urls.length} chapter ·{" "}
                    {mod.media_urls.filter((c) => c.type === "pdf").length} PDF,{" "}
                    {mod.media_urls.filter((c) => c.type === "video").length} Video
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(mod)}
                  className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}