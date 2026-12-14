"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

import {
  createContentCategory,
  deleteContentCategory,
  moveContentCategory,
  updateContentCategory,
  updateContentSection,
} from "@/controllers/contentAdminController";
import { fetchModules } from "@/controllers/agentController";
import { fetchContentStructure, type ContentCategory, type ContentSection } from "@/lib/contentStructure";

const inputClass =
  "w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400";
const iconButton =
  "p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-30 disabled:pointer-events-none";

type ActionResult = { success: boolean; message?: string };

// ============================================================
// Tab admin "Kategori Materi": judul tiga menu utama dan sub-bagian
// di dalamnya. Semua yang tampil di menu agent berasal dari sini.
// ============================================================
export function CategoriesTab() {
  const [structure, setStructure] = useState<ContentSection[]>([]);
  const [moduleCounts, setModuleCounts] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    const [tree, modules] = await Promise.all([fetchContentStructure(), fetchModules()]);
    const counts: Record<string, number> = {};
    for (const m of modules) counts[m.category] = (counts[m.category] ?? 0) + 1;
    setStructure(tree);
    setModuleCounts(counts);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- muat data awal dari Supabase
    load();
  }, [load]);

  // Jalankan satu aksi, tampilkan hasilnya, lalu muat ulang dari database.
  const run = async (key: string, action: () => Promise<ActionResult>, successText?: string) => {
    setBusyKey(key);
    setMessage(null);
    const result = await action();
    if (!result.success) setMessage({ type: "error", text: result.message || "Gagal menyimpan." });
    else if (successText) setMessage({ type: "success", text: successText });
    await load();
    setBusyKey(null);
    return result.success;
  };

  return (
    <div className="max-w-3xl space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-800">Kategori Materi</h1>
        <p className="text-sm text-slate-500">
          Atur judul menu dan sub-bagian yang dilihat agent. Isi materinya diunggah di tab Materi Pelatihan.
        </p>
      </div>

      {message && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-slate-400 py-8">
          <Loader2 size={16} className="animate-spin" /> Memuat kategori...
        </div>
      ) : (
        structure.map((section) => (
          <SectionCard
            key={section.key}
            section={section}
            moduleCounts={moduleCounts}
            busyKey={busyKey}
            run={run}
          />
        ))
      )}
    </div>
  );
}

function SectionCard({
  section,
  moduleCounts,
  busyKey,
  run,
}: {
  section: ContentSection;
  moduleCounts: Record<string, number>;
  busyKey: string | null;
  run: (key: string, action: () => Promise<ActionResult>, successText?: string) => Promise<boolean>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [label, setLabel] = useState(section.label);
  const [description, setDescription] = useState(section.description);
  const [newLabel, setNewLabel] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const sectionBusy = busyKey === `section:${section.key}`;
  const addBusy = busyKey === `add:${section.key}`;

  const startEdit = () => {
    setLabel(section.label);
    setDescription(section.description);
    setIsEditing(true);
  };

  return (
    <div className="bg-white rounded-2xl shadow-border p-4 sm:p-6 space-y-4">
      {isEditing ? (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await run(
              `section:${section.key}`,
              () => updateContentSection(section.key, label, description),
              "Menu disimpan."
            );
            if (ok) setIsEditing(false);
          }}
        >
          <label className="text-xs font-semibold text-slate-500" htmlFor={`section-${section.key}`}>
            Judul menu
          </label>
          <input id={`section-${section.key}`} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} className={inputClass} />
          <label className="text-xs font-semibold text-slate-500" htmlFor={`section-desc-${section.key}`}>
            Penjelasan di bawah judul
          </label>
          <textarea
            id={`section-desc-${section.key}`}
            value={description}
            maxLength={200}
            rows={2}
            onChange={(e) => setDescription(e.target.value)}
            className={inputClass}
          />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setIsEditing(false)} className="px-3 py-2 text-sm font-semibold text-slate-500 hover:text-slate-800">
              Batal
            </button>
            <button type="submit" disabled={sectionBusy} className="flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {sectionBusy && <Loader2 size={14} className="animate-spin" />} Simpan
            </button>
          </div>
        </form>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-800">{section.label}</h2>
            <p className="text-sm text-slate-500">{section.description || "—"}</p>
          </div>
          <button type="button" onClick={startEdit} aria-label={`Edit menu ${section.label}`} title="Edit judul menu" className={iconButton}>
            <Pencil size={16} />
          </button>
        </div>
      )}

      <div className="space-y-2 border-t border-slate-100 pt-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Sub-bagian</p>
        {section.categories.length === 0 && <p className="text-sm text-slate-400">Belum ada sub-bagian.</p>}
        {section.categories.map((category, i) => (
          <CategoryRow
            key={category.key}
            category={category}
            count={moduleCounts[category.key] ?? 0}
            isFirst={i === 0}
            isLast={i === section.categories.length - 1}
            busy={busyKey === category.key}
            run={run}
          />
        ))}
      </div>

      <form
        className="flex flex-col gap-2 rounded-xl border border-dashed border-slate-300 p-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await run(
            `add:${section.key}`,
            () => createContentCategory(section.key, newLabel, newDescription),
            `Sub-bagian "${newLabel.trim()}" ditambahkan.`
          );
          if (ok) {
            setNewLabel("");
            setNewDescription("");
          }
        }}
      >
        <input
          value={newLabel}
          maxLength={60}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Nama sub-bagian baru, cth: Rekrut Mahasiswa"
          aria-label={`Nama sub-bagian baru di ${section.label}`}
          className={inputClass}
        />
        <input
          value={newDescription}
          maxLength={200}
          onChange={(e) => setNewDescription(e.target.value)}
          placeholder="Penjelasan singkat (opsional)"
          aria-label="Penjelasan sub-bagian baru"
          className={inputClass}
        />
        <button
          type="submit"
          disabled={!newLabel.trim() || addBusy}
          className="self-end flex items-center gap-1.5 rounded-lg bg-slate-900/5 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-900/10 disabled:opacity-40"
        >
          {addBusy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Tambah sub-bagian
        </button>
      </form>
    </div>
  );
}

function CategoryRow({
  category,
  count,
  isFirst,
  isLast,
  busy,
  run,
}: {
  category: ContentCategory;
  count: number;
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  run: (key: string, action: () => Promise<ActionResult>, successText?: string) => Promise<boolean>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [label, setLabel] = useState(category.label);
  const [description, setDescription] = useState(category.description);

  if (isEditing) {
    return (
      <form
        className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/50 p-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await run(category.key, () => updateContentCategory(category.key, { label, description }), "Sub-bagian disimpan.");
          if (ok) setIsEditing(false);
        }}
      >
        <input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} aria-label="Nama sub-bagian" className={inputClass} />
        <input
          value={description}
          maxLength={200}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Penjelasan singkat (opsional)"
          aria-label="Penjelasan sub-bagian"
          className={inputClass}
        />
        <div className="flex justify-end gap-1">
          <button type="button" onClick={() => setIsEditing(false)} aria-label="Batal" className={iconButton}>
            <X size={16} />
          </button>
          <button type="submit" disabled={busy} aria-label="Simpan" className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 disabled:opacity-40">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3 ${busy ? "opacity-60" : ""}`}>
      <div className="min-w-0">
        <p className={`text-sm font-semibold ${category.is_hidden ? "text-slate-400 line-through" : "text-slate-800"}`}>
          {category.label}
          <span className="ml-2 text-xs font-medium text-slate-400 no-underline tabular-nums">{count} materi</span>
        </p>
        {category.is_hidden && <p className="text-xs text-amber-700">Disembunyikan dari agent</p>}
        {category.description && <p className="text-xs text-slate-500 truncate">{category.description}</p>}
      </div>
      <div className="flex items-center gap-0.5 shrink-0 self-end sm:self-auto">
        <button type="button" disabled={isFirst || busy} onClick={() => run(category.key, () => moveContentCategory(category.key, "up"))} aria-label="Naikkan" title="Naikkan" className={iconButton}>
          <ArrowUp size={16} />
        </button>
        <button type="button" disabled={isLast || busy} onClick={() => run(category.key, () => moveContentCategory(category.key, "down"))} aria-label="Turunkan" title="Turunkan" className={iconButton}>
          <ArrowDown size={16} />
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(category.key, () => updateContentCategory(category.key, { is_hidden: !category.is_hidden }))}
          aria-label={category.is_hidden ? "Tampilkan ke agent" : "Sembunyikan dari agent"}
          title={category.is_hidden ? "Tampilkan ke agent" : "Sembunyikan dari agent"}
          className={iconButton}
        >
          {category.is_hidden ? <EyeOff size={16} className="text-amber-600" /> : <Eye size={16} />}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setLabel(category.label);
            setDescription(category.description);
            setIsEditing(true);
          }}
          aria-label="Ganti nama"
          title="Ganti nama"
          className={iconButton}
        >
          <Pencil size={16} />
        </button>
        <button
          type="button"
          disabled={busy || count > 0}
          onClick={() => {
            if (confirm(`Hapus sub-bagian "${category.label}"?`)) {
              run(category.key, () => deleteContentCategory(category.key), `Sub-bagian "${category.label}" dihapus.`);
            }
          }}
          aria-label="Hapus sub-bagian"
          title={count > 0 ? "Masih berisi materi — pindahkan materinya dulu" : "Hapus"}
          className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-30"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}
