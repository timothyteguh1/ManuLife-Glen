"use client";

import type { InputFieldSchema, DynamicFormValues } from "@/types";

interface DynamicFormProps {
  schema: InputFieldSchema[];
  values: DynamicFormValues;
  onChange: (key: string, value: string) => void;
}

// Render field form otomatis dari input_schema produk. Layout: text/number
// field lebar penuh atau berdampingan 2 kolom, select tampil sebagai
// tombol pilihan (konsisten dengan gaya form MDLA yang sudah ada).
export function DynamicForm({ schema, values, onChange }: DynamicFormProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {schema.map((field) => {
        const isFullWidth = field.type === "number" && (field.min ?? 0) >= 100_000_000;
        const value = values[field.key] ?? "";

        return (
          <div key={field.key} className={`space-y-1.5 ${isFullWidth ? "sm:col-span-2" : ""}`}>
            <label className="text-sm font-semibold">{field.label}</label>

            {field.type === "select" ? (
              <div className="flex gap-2 flex-wrap">
                {(field.options || []).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChange(field.key, opt.value)}
                    className={`px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                      value === opt.value
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-slate-50 dark:bg-slate-800 border-border text-muted-foreground hover:border-primary/50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : (
              <input
                type={field.type === "number" ? "number" : "text"}
                value={value}
                onChange={(e) => onChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                min={field.min}
                max={field.max}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// Validasi generik: cek semua field required sudah terisi & dalam batas min/max
export function validateDynamicForm(
  schema: InputFieldSchema[],
  values: DynamicFormValues
): string | null {
  for (const field of schema) {
    const raw = values[field.key];
    const isEmpty = raw === undefined || raw === null || raw === "";

    if (field.required && isEmpty) {
      return `${field.label} wajib diisi.`;
    }
    if (isEmpty) continue;

    if (field.type === "number") {
      const num = Number(raw);
      if (isNaN(num)) return `${field.label} harus berupa angka.`;
      if (field.min !== undefined && num < field.min) {
        return `${field.label} minimal ${field.min.toLocaleString("id-ID")}.`;
      }
      if (field.max !== undefined && num > field.max) {
        return `${field.label} maksimal ${field.max.toLocaleString("id-ID")}.`;
      }
    }
  }
  return null;
}