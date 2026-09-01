"use client";

import { useState } from "react";
import { Plus, Trash2, GripVertical, Eye } from "lucide-react";
import type { InputFieldSchema, InputFieldType, DynamicFormValues } from "@/types";
import { DynamicForm } from "./dynamic-form";

// ============================================================
// Template schema bawaan per formula. Saat admin memilih rumus,
// field yang memang dibutuhkan rumus itu langsung terisi otomatis —
// admin tinggal menyesuaikan label/validasi, bukan menyusun dari nol.
// Key WAJIB sama dengan yang dibaca implementasi formula di
// lib/calculatePremi.ts.
// ============================================================
export const FORMULA_SCHEMA_TEMPLATES: Record<string, InputFieldSchema[]> = {
  coi_up_ratio: [
    { key: "clientName", label: "Nama Nasabah", type: "text", required: true, placeholder: "Cth: Mr Andalan" },
    { key: "clientAge", label: "Usia (1-70 tahun)", type: "number", required: true, min: 1, max: 70, placeholder: "Cth: 30" },
    {
      key: "clientGender",
      label: "Jenis Kelamin",
      type: "select",
      required: true,
      options: [
        { value: "P", label: "Pria" },
        { value: "W", label: "Wanita" },
      ],
    },
    {
      key: "masaSetor",
      label: "Masa Setor Premi",
      type: "select",
      required: true,
      options: [
        { value: "5", label: "5 Thn" },
        { value: "10", label: "10 Thn" },
        { value: "15", label: "15 Thn" },
        { value: "20", label: "20 Thn" },
        { value: "RP", label: "RP" },
      ],
    },
    { key: "uangPertanggungan", label: "Uang Pertanggungan (min. Rp 100.000.000)", type: "number", required: true, min: 100000000, placeholder: "Cth: 5000000000" },
  ],
};

interface SchemaEditorProps {
  schema: InputFieldSchema[];
  onChange: (schema: InputFieldSchema[]) => void;
}

// Editor visual untuk input_schema produk — admin susun field form agent
// tanpa perlu developer coding ulang halaman tiap kali ada produk baru.
export function SchemaEditor({ schema, onChange }: SchemaEditorProps) {
  const [showPreview, setShowPreview] = useState(true);
  const [previewValues, setPreviewValues] = useState<DynamicFormValues>({});

  const addField = () => {
    onChange([
      ...schema,
      { key: "", label: "", type: "text", required: true },
    ]);
  };

  const updateField = (index: number, patch: Partial<InputFieldSchema>) => {
    const updated = [...schema];
    updated[index] = { ...updated[index], ...patch };
    onChange(updated);
  };

  const removeField = (index: number) => {
    onChange(schema.filter((_, i) => i !== index));
  };

  const addOption = (index: number) => {
    const field = schema[index];
    const options = [...(field.options || []), { value: "", label: "" }];
    updateField(index, { options });
  };

  const updateOption = (fieldIndex: number, optIndex: number, patch: Partial<{ value: string; label: string }>) => {
    const field = schema[fieldIndex];
    const options = [...(field.options || [])];
    options[optIndex] = { ...options[optIndex], ...patch };
    updateField(fieldIndex, { options });
  };

  const removeOption = (fieldIndex: number, optIndex: number) => {
    const field = schema[fieldIndex];
    const options = (field.options || []).filter((_, i) => i !== optIndex);
    updateField(fieldIndex, { options });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-slate-700">Field Input Form Agent</label>
        <button
          type="button"
          onClick={addField}
          className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900/5 text-slate-700 hover:bg-slate-900/10 transition-colors"
        >
          <Plus size={14} /> Tambah Field
        </button>
      </div>

      {schema.length === 0 && (
        <p className="text-xs text-slate-400 py-2">
          Belum ada field. Klik "Tambah Field" untuk mulai menyusun form kalkulator produk ini.
        </p>
      )}

      <div className="space-y-3">
        {schema.map((field, index) => (
          <div key={index} className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 space-y-3">
            <div className="flex items-start gap-2">
              <GripVertical size={16} className="text-slate-300 mt-2.5 shrink-0" />
              <div className="flex-1 grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-slate-500">Key (nama variabel)</label>
                  <input
                    type="text"
                    value={field.key}
                    onChange={(e) => updateField(index, { key: e.target.value.replace(/\s/g, "") })}
                    placeholder="cth: jumlahAnak"
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-500">Label Ditampilkan</label>
                  <input
                    type="text"
                    value={field.label}
                    onChange={(e) => updateField(index, { label: e.target.value })}
                    placeholder="cth: Jumlah Anak"
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeField(index)}
                className="p-1.5 text-slate-400 hover:text-red-500 transition-colors shrink-0"
              >
                <Trash2 size={15} />
              </button>
            </div>

            <div className="flex items-center gap-3 pl-6 flex-wrap">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 block mb-1">Tipe</label>
                <select
                  value={field.type}
                  onChange={(e) => updateField(index, { type: e.target.value as InputFieldType, options: e.target.value === "select" ? (field.options || []) : undefined })}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                >
                  <option value="text">Teks</option>
                  <option value="number">Angka</option>
                  <option value="select">Pilihan</option>
                </select>
              </div>

              <label className="flex items-center gap-1.5 text-xs text-slate-600 pt-4">
                <input
                  type="checkbox"
                  checked={field.required}
                  onChange={(e) => updateField(index, { required: e.target.checked })}
                  className="rounded"
                />
                Wajib diisi
              </label>

              {field.type === "number" && (
                <>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 block mb-1">Min</label>
                    <input
                      type="number"
                      value={field.min ?? ""}
                      onChange={(e) => updateField(index, { min: e.target.value ? Number(e.target.value) : undefined })}
                      className="w-24 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500 block mb-1">Max</label>
                    <input
                      type="number"
                      value={field.max ?? ""}
                      onChange={(e) => updateField(index, { max: e.target.value ? Number(e.target.value) : undefined })}
                      className="w-24 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </>
              )}

              {field.type !== "select" && (
                <div className="flex-1 min-w-[140px]">
                  <label className="text-[11px] font-semibold text-slate-500 block mb-1">Placeholder</label>
                  <input
                    type="text"
                    value={field.placeholder ?? ""}
                    onChange={(e) => updateField(index, { placeholder: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>

            {field.type === "select" && (
              <div className="pl-6 space-y-2">
                <label className="text-[11px] font-semibold text-slate-500">Opsi Pilihan</label>
                {(field.options || []).map((opt, optIndex) => (
                  <div key={optIndex} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt.value}
                      onChange={(e) => updateOption(index, optIndex, { value: e.target.value })}
                      placeholder="value"
                      className="w-24 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={opt.label}
                      onChange={(e) => updateOption(index, optIndex, { label: e.target.value })}
                      placeholder="Label tampil"
                      className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeOption(index, optIndex)}
                      className="p-1 text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => addOption(index)}
                  className="text-[11px] font-semibold text-primary hover:underline"
                >
                  + Tambah Opsi
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Preview: tampilan form persis seperti yang akan dilihat agent */}
      {schema.length > 0 && (
        <div className="border-t border-slate-200 pt-4 mt-4">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors mb-3"
          >
            <Eye size={14} /> {showPreview ? "Sembunyikan" : "Tampilkan"} Preview Form Agent
          </button>

          {showPreview && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-3">
                Tampilan di sisi agent
              </p>
              <DynamicForm
                schema={schema.filter((f) => f.key && f.label)}
                values={previewValues}
                onChange={(key, value) => setPreviewValues((prev) => ({ ...prev, [key]: value }))}
              />
              {schema.some((f) => !f.key || !f.label) && (
                <p className="text-[11px] text-amber-600 mt-3">
                  Field tanpa key/label belum ditampilkan di preview.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Validasi schema sebelum disimpan: key wajib unik & tidak kosong,
// select wajib punya minimal 1 opsi.
export function validateSchema(schema: InputFieldSchema[], formulaType?: string): string | null {
  const keys = new Set<string>();
  for (const field of schema) {
    if (!field.key.trim()) return "Semua field harus punya key.";
    if (!field.label.trim()) return "Semua field harus punya label.";
    if (keys.has(field.key)) return `Key "${field.key}" dipakai lebih dari sekali.`;
    keys.add(field.key);
    if (field.type === "select" && (!field.options || field.options.length === 0)) {
      return `Field "${field.label}" bertipe Pilihan harus punya minimal 1 opsi.`;
    }
  }

  // Pastikan field yang dibutuhkan rumus tidak terhapus — kalau hilang,
  // perhitungan akan gagal saat agent memakainya.
  if (formulaType) {
    const requiredKeys = (FORMULA_SCHEMA_TEMPLATES[formulaType] || []).map((f) => f.key);
    const missing = requiredKeys.filter((k) => !keys.has(k));
    if (missing.length > 0) {
      return `Rumus ini membutuhkan field dengan key: ${missing.join(", ")}. Jangan hapus field tersebut.`;
    }
  }

  return null;
}