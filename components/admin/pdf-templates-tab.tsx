"use client";

import { confirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "sonner";
import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

import {
  createTemplate,
  deletePdfAsset,
  deleteTemplate,
  fetchTemplates,
  fetchTemplateWithPages,
  updateTemplate,
} from "@/controllers/pdfTemplateController";
import { fetchProducts } from "@/controllers/calculatorAdminController";
import { collectImageUrls } from "@/lib/pdfTemplate";
import type { InsuranceProduct, PdfTemplate } from "@/types";
import { PdfEditor } from "@/components/pdf/pdf-editor";

// ============================================================
// Tab admin: daftar template PDF + pintu masuk ke editor
// ============================================================

const inputClass =
  "w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm transition-colors focus:border-primary outline-none";

export function PdfTemplatesTab() {
  const [templates, setTemplates] = useState<PdfTemplate[]>([]);
  const [products, setProducts] = useState<InsuranceProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Template yang sedang dibuka di editor. null = tampilkan daftar.
  const [editing, setEditing] = useState<PdfTemplate | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formProductId, setFormProductId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    const [templateData, productData] = await Promise.all([
      fetchTemplates(),
      fetchProducts(),
    ]);
    setTemplates(templateData);
    setProducts(productData);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setIsFormOpen(false);
    setFormName("");
    setFormDescription("");
    setFormProductId("");
  };

  const handleCreate = async () => {
    if (!formName.trim()) {
      toast.error("Nama template wajib diisi.");
      return;
    }

    // 1 produk = 1 template aktif — dicegah di sini, BUKAN cuma
    // diasumsikan. Tanpa ini, findTemplateForProduct() (lib/pdfTemplate.ts)
    // akan tetap jalan kalau ada 2 template aktif buat produk yang sama,
    // tapi milih salah satunya secara tidak ketebak (bukan error, tapi
    // membingungkan). Sama juga buat "Semua produk" (product_id kosong).
    const duplicate = formProductId
      ? templates.find((t) => t.product_id === formProductId && t.is_active)
      : templates.find((t) => t.product_id === null && t.is_active);
    if (duplicate) {
      const produkLabel = formProductId
        ? products.find((p) => p.id === formProductId)?.name || "produk ini"
        : '"Semua produk"';
      toast.error(`${produkLabel} sudah punya template aktif ("${duplicate.name}"). Nonaktifkan atau hapus dulu yang lama sebelum bikin yang baru — 1 produk cuma boleh 1 template aktif, biar export PDF agent nggak ambigu.`);
      return;
    }

    setIsSubmitting(true);

    const res = await createTemplate(formName, formDescription, formProductId || null);
    setIsSubmitting(false);

    if (!res.success) {
      toast.error(res.message || "Gagal membuat template.");
      return;
    }

    resetForm();
    await load();
    // Langsung buka editor — admin membuat template memang untuk diisi.
    if (res.id) {
      setEditing({
        id: res.id,
        name: formName.trim(),
        description: formDescription.trim() || null,
        product_id: formProductId || null,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  };

  const handleDelete = async (template: PdfTemplate) => {
    const ok = await confirmDialog({
      title: `Hapus template "${template.name}"?`,
      description: "Semua halaman & gambar di dalamnya ikut terhapus dan tidak bisa dikembalikan.",
      confirmLabel: "Hapus template",
      tone: "danger",
    });
    if (!ok) return;

    // Ambil daftar gambar yang dipakai SEBELUM baris halamannya kehapus
    // lewat cascade (ON DELETE CASCADE) — kalau nunggu setelah delete,
    // data elemen/URL-nya sudah tidak bisa diambil lagi.
    const withPages = await fetchTemplateWithPages(template.id);
    const imageUrls = withPages ? collectImageUrls(withPages.pages) : [];

    const res = await deleteTemplate(template.id);
    if (!res.success) {
      toast.error("Template belum terhapus", { description: res.message });
      return;
    }

    // Bersihkan aset storage-nya. Catatan: ini TIDAK mengecek apakah
    // gambar yang sama kebetulan juga dipakai template LAIN — skenario
    // itu tidak mungkin lewat UI yang ada sekarang (tidak ada fitur
    // "pilih aset yang sudah ada", tiap upload selalu jadi file baru).
    await Promise.all(imageUrls.map((url) => deletePdfAsset(url)));

    toast.success(`Template "${template.name}" dihapus`);
    load();
  };

  const handleToggleActive = async (template: PdfTemplate) => {
    const willBeActive = !template.is_active;

    // Sama seperti pencegahan di handleCreate: mengaktifkan kembali
    // template yang sempat dinonaktifkan adalah jalur KEDUA yang bisa
    // menghasilkan 2 template aktif buat produk yang sama, kalau
    // sementara itu ada template lain yang sudah dibuat untuk produk itu.
    if (willBeActive) {
      const duplicate = templates.find(
        (t) => t.id !== template.id && t.product_id === template.product_id && t.is_active
      );
      if (duplicate) {
        toast.warning("Belum bisa diaktifkan", {
          description: `Produk ini sudah punya template aktif ("${duplicate.name}"). Nonaktifkan yang itu dulu.`,
          duration: 7000,
        });
        return;
      }
    }

    await updateTemplate(template.id, { is_active: willBeActive });
    toast.success(willBeActive ? "Template diaktifkan" : "Template dinonaktifkan", {
      description: willBeActive ? "Agent memakai template ini saat export PDF." : undefined,
    });
    load();
  };

  // --- Mode editor ---
  if (editing) {
    return (
      <PdfEditor
        templateId={editing.id}
        templateName={editing.name}
        onBack={() => {
          setEditing(null);
          load();
        }}
      />
    );
  }

  // --- Mode daftar ---
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base">Template PDF</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Template dibuat sekali di sini, lalu dipakai semua agent untuk export proposal.
          </p>
        </div>
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={() => setIsFormOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold transition-colors hover:bg-primary/90 shrink-0"
        >
          <Plus size={15} />
          Template Baru
        </motion.button>
      </div>

      <AnimatePresence>
        {isFormOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-white rounded-2xl shadow-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">Buat Template Baru</h4>
                <button
                  type="button"
                  onClick={resetForm}
                  className="p-1 text-slate-400 hover:text-slate-700 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">
                  Nama Template
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="cth: Proposal MDLA Standar"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">
                  Keterangan (opsional)
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="cth: Dipakai untuk presentasi ke calon nasabah baru"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">
                  Produk Terkait (opsional)
                </label>
                <select
                  value={formProductId}
                  onChange={(e) => setFormProductId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Semua produk</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Kalau diisi, template ini otomatis disarankan saat agent menghitung produk tersebut.
                </p>
              </div>

              <motion.button
                whileTap={{ scale: 0.96 }}
                onClick={handleCreate}
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                Buat & Mulai Desain
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="animate-spin" size={22} />
        </div>
      ) : templates.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-border py-16 text-center">
          <FileText size={30} className="mx-auto text-slate-300" />
          <p className="text-sm font-medium text-slate-600 mt-3">Belum ada template</p>
          <p className="text-xs text-muted-foreground mt-1">
            Buat template pertama untuk mulai mendesain proposal PDF.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {templates.map((template) => {
            const product = products.find((p) => p.id === template.product_id);
            return (
              <div
                key={template.id}
                className="bg-white rounded-2xl shadow-border p-4 flex flex-col gap-3 transition-shadow hover:shadow-border-hover"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-semibold text-sm truncate">{template.name}</h4>
                    {template.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {template.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                        {product ? product.name : "Semua produk"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(template)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-colors ${
                          template.is_active
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                        }`}
                        title="Klik untuk mengubah status"
                      >
                        {template.is_active ? "AKTIF" : "NONAKTIF"}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(template)}
                    className="p-1.5 text-slate-400 hover:text-red-500 transition-colors shrink-0"
                    title="Hapus template"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setEditing(template)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 text-primary text-xs font-semibold transition-colors hover:bg-primary/20"
                >
                  <Pencil size={13} />
                  Desain Template
                </motion.button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
