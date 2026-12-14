"use client";

import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Package,
  Table2,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  CheckCircle,
  AlertCircle,
  Search,
  ChevronLeft,
  ChevronRight,
  Upload,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import {
  fetchProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  fetchCoiRates,
  createCoiRate,
  updateCoiRate,
  deleteCoiRate,
  fetchDiscountBands,
  createDiscountBand,
  updateDiscountBand,
  deleteDiscountBand,
  bulkImportCoiRates,
} from "@/controllers/calculatorAdminController";
import { parseExcelFile, type SheetParseResult, type ParsedCoiRow } from "@/lib/excel-parser";
import type { InsuranceProduct, CoiRateRow, DiscountBandRow, InputFieldSchema } from "@/types";

type SubTab = "products" | "rates" | "bands";

export function CalculatorAdminTab() {
  const [subTab, setSubTab] = useState<SubTab>("products");
  const [products, setProducts] = useState<InsuranceProduct[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);

  const loadProducts = useCallback(async () => {
    setIsLoadingProducts(true);
    const data = await fetchProducts();
    setProducts(data);
    if (data.length > 0 && !selectedProductId) setSelectedProductId(data[0].id);
    setIsLoadingProducts(false);
  }, [selectedProductId]);

  useEffect(() => {
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="max-w-3xl space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-800">Kalkulator Premi</h1>
        <p className="text-sm text-slate-500">Kelola produk, rate COI, dan band diskon untuk kalkulator agent.</p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {[
          { key: "products" as SubTab, label: "Produk", icon: Package },
          { key: "rates" as SubTab, label: "Rate COI", icon: Table2 },
          { key: "bands" as SubTab, label: "Band Diskon", icon: Table2 },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setSubTab(key)}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors ${
              subTab === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {subTab === "products" && (
        <ProductsPanel products={products} isLoading={isLoadingProducts} onChanged={loadProducts} />
      )}

      {(subTab === "rates" || subTab === "bands") && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            <label className="text-sm font-semibold text-slate-700">Produk:</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-medium"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          {!selectedProductId ? (
            <p className="text-sm text-slate-400 py-8 text-center">Belum ada produk. Tambahkan produk terlebih dahulu di tab Produk.</p>
          ) : subTab === "rates" ? (
            <RatesPanel productId={selectedProductId} />
          ) : (
            <BandsPanel productId={selectedProductId} />
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================
// SUB-TAB: PRODUK
// ============================================================
import { SchemaEditor, validateSchema, FORMULA_SCHEMA_TEMPLATES } from "@/components/calculator/schema-editor";

function ProductsPanel({
  products,
  isLoading,
  onChanged,
}: {
  products: InsuranceProduct[];
  isLoading: boolean;
  onChanged: () => void;
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formulaType, setFormulaType] = useState("coi_up_ratio");
  // Schema awal langsung terisi template rumus default, supaya admin tidak
  // perlu menyusun field standar dari nol.
  const [inputSchema, setInputSchema] = useState<InputFieldSchema[]>(
    FORMULA_SCHEMA_TEMPLATES["coi_up_ratio"] || []
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });
  const [editing, setEditing] = useState<InsuranceProduct | null>(null);

  useEffect(() => {
    if (!statusMsg.text) return;
    const t = setTimeout(() => setStatusMsg({ type: "", text: "" }), 4000);
    return () => clearTimeout(t);
  }, [statusMsg]);

  // Saat rumus diganti (mode tambah produk baru), isi ulang schema dengan
  // template field yang dibutuhkan rumus tersebut.
  const handleFormulaChange = (newFormula: string) => {
    setFormulaType(newFormula);
    setInputSchema(FORMULA_SCHEMA_TEMPLATES[newFormula] || []);
  };

  const resetForm = () => {
    setEditing(null);
    setCode("");
    setName("");
    setDescription("");
    setFormulaType("coi_up_ratio");
    setInputSchema(FORMULA_SCHEMA_TEMPLATES["coi_up_ratio"] || []);
  };

  const startEdit = (p: InsuranceProduct) => {
    setEditing(p);
    setCode(p.code);
    setName(p.name);
    setDescription(p.description || "");
    setFormulaType(p.formula_type);
    setInputSchema(p.input_schema || []);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      setStatusMsg({ type: "error", text: "Kode dan nama produk wajib diisi." });
      return;
    }
    const schemaError = validateSchema(inputSchema, formulaType);
    if (schemaError) {
      setStatusMsg({ type: "error", text: schemaError });
      return;
    }
    setIsSubmitting(true);

    const result = editing
      ? await updateProduct(editing.id, { name: name.trim(), description: description.trim() || undefined, input_schema: inputSchema })
      : await createProduct(code, name, description, formulaType, inputSchema);

    if (result.success) {
      setStatusMsg({ type: "success", text: result.message! });
      resetForm();
      onChanged();
    } else {
      setStatusMsg({ type: "error", text: result.message! });
    }
    setIsSubmitting(false);
  };

  const handleDelete = async (p: InsuranceProduct) => {
    if (!confirm(`Hapus produk "${p.name}"? Rate COI & band diskon terkait juga harus dihapus dulu jika ada.`)) return;
    const result = await deleteProduct(p.id);
    if (result.success) {
      onChanged();
    } else {
      alert(result.message);
    }
  };

  const toggleActive = async (p: InsuranceProduct) => {
    await updateProduct(p.id, { is_active: !p.is_active });
    onChanged();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="max-w-2xl bg-white rounded-2xl p-4 sm:p-6 shadow-border space-y-4">
        {editing && (
          <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-sm text-amber-800">
            <span className="font-medium">Mode edit: {editing.name}</span>
            <button type="button" onClick={resetForm} className="flex items-center gap-1 text-xs font-semibold hover:text-amber-900">
              <X size={14} /> Batal
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">Kode Produk</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={!!editing}
              placeholder="Cth: MDLA2"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-60"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">Nama Produk</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cth: MDLA Gen 2"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">Deskripsi (opsional)</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Cth: Kalkulator premi produk asuransi jiwa Gen 2"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
          />
        </div>

        {!editing && (
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">Rumus Perhitungan</label>
            <select
              value={formulaType}
              onChange={(e) => handleFormulaChange(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              <option value="coi_up_ratio">COI x UP / 1000 (rumus MDLA)</option>
            </select>
            <p className="text-xs text-slate-400">
              Memilih rumus akan otomatis mengisi field input yang dibutuhkan rumus tersebut di bawah.
              Rumus baru perlu diimplementasikan oleh pengembang terlebih dahulu sebelum bisa dipilih di sini.
            </p>
          </div>
        )}

        <div className="pt-2 border-t border-slate-100">
          <SchemaEditor schema={inputSchema} onChange={setInputSchema} />
        </div>

        <AnimatePresence>
          {statusMsg.text && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className={`flex items-center gap-2 p-3.5 rounded-xl text-sm overflow-hidden ${
                statusMsg.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
              }`}
            >
              {statusMsg.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />} {statusMsg.text}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          whileHover={{ scale: isSubmitting ? 1 : 1.01 }}
          whileTap={{ scale: isSubmitting ? 1 : 0.96 }}
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-primary text-primary-foreground font-bold py-3 rounded-xl shadow-md hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-70"
        >
          {isSubmitting ? <Loader2 className="animate-spin" size={20} /> : editing ? "Simpan Perubahan" : "Tambah Produk"}
        </motion.button>
      </form>

      <div className="max-w-2xl bg-white rounded-2xl shadow-border p-4 sm:p-6 space-y-3">
        <h3 className="font-bold text-sm sm:text-base text-slate-800">Daftar Produk</h3>
        {isLoading ? (
          <div className="text-sm text-slate-400 flex items-center gap-2 py-4"><Loader2 className="w-4 h-4 animate-spin" /> Memuat...</div>
        ) : products.length === 0 ? (
          <p className="text-sm text-slate-400 py-4">Belum ada produk.</p>
        ) : (
          <div className="space-y-2">
            {products.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-800 truncate">{p.name}</p>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">{p.code}</span>
                    {!p.is_active && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-600">Nonaktif</span>}
                    {p.formula_type !== "coi_up_ratio" && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">Rumus belum siap</span>
                    )}
                  </div>
                  {p.description && <p className="text-xs text-slate-400 mt-0.5">{p.description}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => toggleActive(p)} className="px-2.5 py-1.5 text-xs font-semibold rounded-lg text-slate-500 hover:bg-slate-200 transition-colors">
                    {p.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                  <button onClick={() => startEdit(p)} aria-label="Edit produk" className="p-2 text-slate-400 hover:text-slate-700 transition-colors"><Pencil size={16} /></button>
                  <button onClick={() => handleDelete(p)} aria-label="Hapus produk" className="p-2 text-slate-400 hover:text-red-500 transition-colors"><Trash2 size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// SUB-TAB: RATE COI (dengan filter + pagination, karena bisa ribuan baris)
// ============================================================
const PAGE_SIZE = 25;

function RatesPanel({ productId }: { productId: string }) {
  const [rows, setRows] = useState<CoiRateRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const [filterPlan, setFilterPlan] = useState("");
  const [filterGender, setFilterGender] = useState("");
  const [filterUsia, setFilterUsia] = useState("");

  const [editingRow, setEditingRow] = useState<CoiRateRow | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    const { rows, total } = await fetchCoiRates(
      {
        productId,
        plan: filterPlan || undefined,
        gender: filterGender || undefined,
        usia: filterUsia ? parseInt(filterUsia, 10) : undefined,
      },
      page,
      PAGE_SIZE
    );
    setRows(rows);
    setTotal(total);
    setIsLoading(false);
  }, [productId, filterPlan, filterGender, filterUsia, page]);

  useEffect(() => {
    setPage(0);
  }, [productId, filterPlan, filterGender, filterUsia]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (row: CoiRateRow) => {
    if (!confirm(`Hapus rate COI Plan ${row.plan} usia ${row.usia}, setor ${row.masa_setor}, MP ${row.masa_pertanggungan}?`)) return;
    const result = await deleteCoiRate(row.id);
    if (result.success) load();
    else alert(result.message);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="bg-white rounded-2xl shadow-border overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <Search size={16} className="text-slate-400" />
          <select value={filterPlan} onChange={(e) => setFilterPlan(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium">
            <option value="">Semua Plan</option>
            <option value="A">Plan A</option>
            <option value="B">Plan B</option>
            <option value="C">Plan C</option>
          </select>
          <select value={filterGender} onChange={(e) => setFilterGender(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium">
            <option value="">Semua Gender</option>
            <option value="P">Pria</option>
            <option value="W">Wanita</option>
          </select>
          <input
            type="number"
            value={filterUsia}
            onChange={(e) => setFilterUsia(e.target.value)}
            placeholder="Usia"
            className="w-20 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsUploadOpen(true)}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
          >
            <Upload size={14} /> Upload Excel
          </button>
          <button
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Plus size={14} /> Tambah Rate
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[600px] tabular-nums">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-100 bg-slate-50">
              <th className="px-4 py-2.5 font-semibold">Plan</th>
              <th className="px-4 py-2.5 font-semibold">Gender</th>
              <th className="px-4 py-2.5 font-semibold">Usia</th>
              <th className="px-4 py-2.5 font-semibold">Setor</th>
              <th className="px-4 py-2.5 font-semibold">MP</th>
              <th className="px-4 py-2.5 font-semibold">COI</th>
              <th className="px-4 py-2.5 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline" /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Tidak ada data.</td></tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-2.5 font-semibold">{row.plan}</td>
                  <td className="px-4 py-2.5">{row.gender === "P" ? "Pria" : "Wanita"}</td>
                  <td className="px-4 py-2.5">{row.usia}</td>
                  <td className="px-4 py-2.5">{row.masa_setor}</td>
                  <td className="px-4 py-2.5">{row.masa_pertanggungan}</td>
                  <td className="px-4 py-2.5 font-medium">{row.coi_value}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button onClick={() => setEditingRow(row)} aria-label="Edit baris" className="p-1.5 text-slate-400 hover:text-slate-700 transition-colors inline-block"><Pencil size={14} /></button>
                    <button onClick={() => handleDelete(row)} aria-label="Hapus baris" className="p-1.5 text-slate-400 hover:text-red-500 transition-colors inline-block"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-500">
        <span>{total} baris total</span>
        <div className="flex items-center gap-2">
          <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30"><ChevronLeft size={16} /></button>
          <span>Hal. {page + 1} / {totalPages}</span>
          <button onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30"><ChevronRight size={16} /></button>
        </div>
      </div>

      {(isAdding || editingRow) && (
        <CoiRateFormModal
          productId={productId}
          initial={editingRow}
          onClose={() => { setIsAdding(false); setEditingRow(null); }}
          onSaved={() => { setIsAdding(false); setEditingRow(null); load(); }}
        />
      )}

      {isUploadOpen && (
        <ExcelUploadModal
          productId={productId}
          onClose={() => setIsUploadOpen(false)}
          onImported={() => { setIsUploadOpen(false); load(); }}
        />
      )}
    </div>
  );
}

function CoiRateFormModal({
  productId,
  initial,
  onClose,
  onSaved,
}: {
  productId: string;
  initial: CoiRateRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [plan, setPlan] = useState(initial?.plan || "A");
  const [gender, setGender] = useState(initial?.gender || "P");
  const [usia, setUsia] = useState(initial?.usia?.toString() || "");
  const [masaSetor, setMasaSetor] = useState(initial?.masa_setor || "10");
  const [masaPertanggungan, setMasaPertanggungan] = useState(initial?.masa_pertanggungan?.toString() || "20");
  const [coiValue, setCoiValue] = useState(initial?.coi_value?.toString() || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const usiaNum = parseInt(usia, 10);
    const mpNum = parseInt(masaPertanggungan, 10);
    const coiNum = parseFloat(coiValue);

    if (isNaN(usiaNum) || isNaN(mpNum) || isNaN(coiNum)) {
      setErrorMsg("Usia, Masa Pertanggungan, dan COI harus berupa angka.");
      return;
    }
    setIsSubmitting(true);
    setErrorMsg("");

    const payload = {
      product_id: productId,
      plan,
      gender,
      usia: usiaNum,
      masa_setor: masaSetor,
      masa_pertanggungan: mpNum,
      coi_value: coiNum,
    };

    const result = initial ? await updateCoiRate(initial.id, payload) : await createCoiRate(payload);

    if (result.success) {
      onSaved();
    } else {
      setErrorMsg(result.message!);
    }
    setIsSubmitting(false);
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-md p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-2xl w-full max-w-md shadow-2xl my-auto max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">{initial ? "Edit Rate COI" : "Tambah Rate COI"}</h3>
          <button onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Plan</label>
              <select value={plan} onChange={(e) => setPlan(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm">
                <option value="A">A</option><option value="B">B</option><option value="C">C</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm">
                <option value="P">Pria</option><option value="W">Wanita</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Usia</label>
              <input type="number" value={usia} onChange={(e) => setUsia(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Masa Setor</label>
              <select value={masaSetor} onChange={(e) => setMasaSetor(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm">
                <option value="5">5</option><option value="10">10</option><option value="15">15</option><option value="20">20</option><option value="RP">RP</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Masa Pertanggungan</label>
              <input type="number" value={masaPertanggungan} onChange={(e) => setMasaPertanggungan(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Nilai COI</label>
              <input type="number" step="any" value={coiValue} onChange={(e) => setCoiValue(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>

          {errorMsg && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs font-medium">{errorMsg}</div>}

          <button type="submit" disabled={isSubmitting} className="w-full bg-primary text-primary-foreground font-bold py-2.5 rounded-xl hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-70">
            {isSubmitting ? <Loader2 className="animate-spin" size={18} /> : "Simpan"}
          </button>
        </form>
      </motion.div>
    </div>,
    document.body
  );
}

// ============================================================
// SUB-TAB: BAND DISKON
// ============================================================
function BandsPanel({ productId }: { productId: string }) {
  const [rows, setRows] = useState<DiscountBandRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingRow, setEditingRow] = useState<DiscountBandRow | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    const data = await fetchDiscountBands(productId);
    setRows(data);
    setIsLoading(false);
  }, [productId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (row: DiscountBandRow) => {
    if (!confirm(`Hapus band diskon Plan ${row.plan}?`)) return;
    const result = await deleteDiscountBand(row.id);
    if (result.success) load();
    else alert(result.message);
  };

  const formatRupiah = (v: number | null) => (v === null ? "-" : new Intl.NumberFormat("id-ID").format(v));

  return (
    <div className="bg-white rounded-2xl shadow-border overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-800">Band Diskon Premi Bruto → Netto</h3>
        <button
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <Plus size={14} /> Tambah Band
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[600px] tabular-nums">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-100 bg-slate-50">
              <th className="px-4 py-2.5 font-semibold">Plan</th>
              <th className="px-4 py-2.5 font-semibold">Min Bruto</th>
              <th className="px-4 py-2.5 font-semibold">Max Bruto</th>
              <th className="px-4 py-2.5 font-semibold">Diskon %</th>
              <th className="px-4 py-2.5 font-semibold">Fixed Netto</th>
              <th className="px-4 py-2.5 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400"><Loader2 className="w-4 h-4 animate-spin inline" /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Tidak ada data.</td></tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-2.5 font-semibold">{row.plan}</td>
                  <td className="px-4 py-2.5">{formatRupiah(row.min_premi_bruto)}</td>
                  <td className="px-4 py-2.5">{formatRupiah(row.max_premi_bruto)}</td>
                  <td className="px-4 py-2.5">{row.discount_percentage !== null ? `${(row.discount_percentage * 100).toFixed(0)}%` : "-"}</td>
                  <td className="px-4 py-2.5">{formatRupiah(row.fixed_netto)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button onClick={() => setEditingRow(row)} aria-label="Edit baris" className="p-1.5 text-slate-400 hover:text-slate-700 transition-colors inline-block"><Pencil size={14} /></button>
                    <button onClick={() => handleDelete(row)} aria-label="Hapus baris" className="p-1.5 text-slate-400 hover:text-red-500 transition-colors inline-block"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {(isAdding || editingRow) && (
        <DiscountBandFormModal
          productId={productId}
          initial={editingRow}
          onClose={() => { setIsAdding(false); setEditingRow(null); }}
          onSaved={() => { setIsAdding(false); setEditingRow(null); load(); }}
        />
      )}
    </div>
  );
}

function DiscountBandFormModal({
  productId,
  initial,
  onClose,
  onSaved,
}: {
  productId: string;
  initial: DiscountBandRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [plan, setPlan] = useState(initial?.plan || "A");
  const [minBruto, setMinBruto] = useState(initial?.min_premi_bruto?.toString() || "");
  const [maxBruto, setMaxBruto] = useState(initial?.max_premi_bruto?.toString() || "");
  const [discountPct, setDiscountPct] = useState(
    initial?.discount_percentage !== null && initial?.discount_percentage !== undefined
      ? (initial.discount_percentage * 100).toString()
      : ""
  );
  const [fixedNetto, setFixedNetto] = useState(initial?.fixed_netto?.toString() || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const minNum = parseFloat(minBruto);
    if (isNaN(minNum)) {
      setErrorMsg("Min Bruto wajib diisi angka.");
      return;
    }
    if (!discountPct.trim() && !fixedNetto.trim()) {
      setErrorMsg("Isi salah satu: Diskon % atau Fixed Netto.");
      return;
    }
    setIsSubmitting(true);
    setErrorMsg("");

    const payload = {
      product_id: productId,
      plan,
      min_premi_bruto: minNum,
      max_premi_bruto: maxBruto.trim() ? parseFloat(maxBruto) : null,
      discount_percentage: discountPct.trim() ? parseFloat(discountPct) / 100 : null,
      fixed_netto: fixedNetto.trim() ? parseFloat(fixedNetto) : null,
    };

    const result = initial ? await updateDiscountBand(initial.id, payload) : await createDiscountBand(payload);

    if (result.success) {
      onSaved();
    } else {
      setErrorMsg(result.message!);
    }
    setIsSubmitting(false);
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-md p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-2xl w-full max-w-md shadow-2xl my-auto max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">{initial ? "Edit Band Diskon" : "Tambah Band Diskon"}</h3>
          <button onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Plan</label>
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm">
              <option value="A">A</option><option value="B">B</option><option value="C">C</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Min Premi Bruto</label>
              <input type="number" value={minBruto} onChange={(e) => setMinBruto(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Max Premi Bruto</label>
              <input type="number" value={maxBruto} onChange={(e) => setMaxBruto(e.target.value)} placeholder="Tak terbatas" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>
          <p className="text-xs text-slate-400 -mt-2">Kosongkan Max Premi Bruto jika tidak ada batas atas.</p>
          <p className="text-xs text-slate-400">Isi salah satu, sisanya kosongkan:</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Diskon %</label>
              <input type="number" value={discountPct} onChange={(e) => { setDiscountPct(e.target.value); setFixedNetto(""); }} placeholder="Cth: 90" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Fixed Netto</label>
              <input type="number" value={fixedNetto} onChange={(e) => { setFixedNetto(e.target.value); setDiscountPct(""); }} placeholder="Nilai tetap" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>

          {errorMsg && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs font-medium">{errorMsg}</div>}

          <button type="submit" disabled={isSubmitting} className="w-full bg-primary text-primary-foreground font-bold py-2.5 rounded-xl hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-70">
            {isSubmitting ? <Loader2 className="animate-spin" size={18} /> : "Simpan"}
          </button>
        </form>
      </motion.div>
    </div>,
    document.body
  );
}

// ============================================================
// MODAL: Upload Excel — parse, preview, edit, lalu commit ke DB
// ============================================================
function ExcelUploadModal({
  productId,
  onClose,
  onImported,
}: {
  productId: string;
  onClose: () => void;
  onImported: () => void;
}) {
  const [step, setStep] = useState<"upload" | "preview" | "importing" | "done">("upload");
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<SheetParseResult[]>([]);
  const [expandedSheet, setExpandedSheet] = useState<string | null>(null);
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [errorMsg, setErrorMsg] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [resultMsg, setResultMsg] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setErrorMsg("");

    try {
      const result = await parseExcelFile(file);
      if (result.sheets.length === 0) {
        setErrorMsg('Tidak ada sheet dengan nama pola "COI MDLA [Plan] [Gender]" ditemukan pada file ini.');
        return;
      }
      setSheets(result.sheets);
      setStep("preview");
    } catch (err: any) {
      setErrorMsg(`Gagal membaca file: ${err.message}`);
    }
  };

  const updateCell = (sheetName: string, rowIndex: number, field: keyof ParsedCoiRow, value: string) => {
    setSheets((prev) =>
      prev.map((s) => {
        if (s.sheetName !== sheetName) return s;
        const newRows = [...s.rows];
        const row = { ...newRows[rowIndex] };
        if (field === "usia" || field === "masaPertanggungan") {
          (row[field] as number) = parseInt(value, 10) || 0;
        } else if (field === "coiValue") {
          (row[field] as number) = parseFloat(value) || 0;
        } else {
          (row[field] as string) = value;
        }
        newRows[rowIndex] = row;
        return { ...s, rows: newRows };
      })
    );
  };

  const removeRow = (sheetName: string, rowIndex: number) => {
    setSheets((prev) =>
      prev.map((s) => {
        if (s.sheetName !== sheetName) return s;
        return { ...s, rows: s.rows.filter((_, i) => i !== rowIndex) };
      })
    );
  };

  const totalRows = sheets.reduce((sum, s) => sum + s.rows.length, 0);

  const handleImport = async () => {
    setStep("importing");
    setProgress({ done: 0, total: totalRows });

    const allRows: ParsedCoiRow[] = sheets.flatMap((s) => s.rows);

    const result = await bulkImportCoiRates(productId, allRows, mode, (done, total) => {
      setProgress({ done, total });
    });

    setResultMsg(result.message);
    setStep("done");
    if (result.success) {
      // beri jeda sebentar supaya admin sempat baca ringkasan sebelum modal tertutup
      setTimeout(onImported, 1200);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-md p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl my-auto max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet size={18} className="text-emerald-600" /> Upload Excel Rate COI
          </h3>
          <button onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-4">
          {step === "upload" && (
            <>
              <p className="text-sm text-slate-500">
                Upload file Excel dengan sheet bernama pola <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">COI MDLA [Plan] [Pria/Wanita]</span>.
                Sistem akan otomatis mendeteksi struktur tabel dan menampilkan preview sebelum data disimpan.
              </p>
              <label className="flex flex-col items-center justify-center gap-2 cursor-pointer bg-slate-50 border-2 border-dashed border-slate-300 hover:border-emerald-400 rounded-xl py-10 transition-colors">
                <Upload size={28} className="text-slate-400" />
                <span className="text-sm font-medium text-slate-600">Klik untuk pilih file Excel (.xlsx)</span>
                <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleFileChange} />
              </label>
              {errorMsg && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs font-medium">{errorMsg}</div>}
            </>
          )}

          {step === "preview" && (
            <>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-sm text-slate-600">
                  File: <span className="font-semibold">{fileName}</span> · {sheets.length} sheet terdeteksi · {totalRows} baris total
                </p>
              </div>

              <div className="space-y-2">
                {sheets.map((sheet) => (
                  <div key={sheet.sheetName} className="border border-slate-200 rounded-xl overflow-hidden">
                    <button
                      onClick={() => setExpandedSheet(expandedSheet === sheet.sheetName ? null : sheet.sheetName)}
                      className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100 transition-colors"
                    >
                      <div className="flex items-center gap-2 text-left">
                        <span className="text-sm font-semibold">{sheet.sheetName}</span>
                        <span className="text-xs text-slate-400">
                          Plan {sheet.detectedPlan} · {sheet.detectedGender === "P" ? "Pria" : "Wanita"} · {sheet.rows.length} baris
                        </span>
                        {sheet.warning && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">Perlu dicek</span>
                        )}
                      </div>
                      {expandedSheet === sheet.sheetName ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>

                    {expandedSheet === sheet.sheetName && (
                      <div className="max-h-64 overflow-y-auto">
                        {sheet.warning && (
                          <div className="px-4 py-2 bg-amber-50 text-amber-700 text-xs font-medium flex items-center gap-2">
                            <AlertCircle size={13} /> {sheet.warning}
                          </div>
                        )}
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-slate-400 border-b border-slate-100 sticky top-0 bg-white">
                              <th className="px-3 py-2 font-semibold">Usia</th>
                              <th className="px-3 py-2 font-semibold">Setor</th>
                              <th className="px-3 py-2 font-semibold">MP</th>
                              <th className="px-3 py-2 font-semibold">COI</th>
                              <th className="px-3 py-2 font-semibold text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sheet.rows.slice(0, 100).map((row, idx) => (
                              <tr key={idx} className="border-b border-slate-50">
                                <td className="px-3 py-1.5">
                                  <input
                                    type="number"
                                    value={row.usia}
                                    onChange={(e) => updateCell(sheet.sheetName, idx, "usia", e.target.value)}
                                    className="w-14 bg-transparent focus:bg-slate-50 rounded px-1 py-0.5"
                                  />
                                </td>
                                <td className="px-3 py-1.5">
                                  <input
                                    type="text"
                                    value={row.masaSetor}
                                    onChange={(e) => updateCell(sheet.sheetName, idx, "masaSetor", e.target.value)}
                                    className="w-12 bg-transparent focus:bg-slate-50 rounded px-1 py-0.5"
                                  />
                                </td>
                                <td className="px-3 py-1.5">
                                  <input
                                    type="number"
                                    value={row.masaPertanggungan}
                                    onChange={(e) => updateCell(sheet.sheetName, idx, "masaPertanggungan", e.target.value)}
                                    className="w-14 bg-transparent focus:bg-slate-50 rounded px-1 py-0.5"
                                  />
                                </td>
                                <td className="px-3 py-1.5">
                                  <input
                                    type="number"
                                    step="any"
                                    value={row.coiValue}
                                    onChange={(e) => updateCell(sheet.sheetName, idx, "coiValue", e.target.value)}
                                    className="w-20 bg-transparent focus:bg-slate-50 rounded px-1 py-0.5"
                                  />
                                </td>
                                <td className="px-3 py-1.5 text-right">
                                  <button onClick={() => removeRow(sheet.sheetName, idx)} className="text-slate-300 hover:text-red-500">
                                    <Trash2 size={13} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {sheet.rows.length > 100 && (
                          <p className="text-center text-xs text-slate-400 py-2">
                            Menampilkan 100 dari {sheet.rows.length} baris. Baris lain tetap ikut diimpor.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="text-xs font-semibold text-slate-700">Mode Impor</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setMode("append")}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      mode === "append" ? "bg-primary text-primary-foreground border-primary" : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    Tambahkan ke data yang ada
                  </button>
                  <button
                    onClick={() => setMode("replace")}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      mode === "replace" ? "bg-red-600 text-white border-red-600" : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    Ganti semua data produk ini
                  </button>
                </div>
                {mode === "replace" && (
                  <p className="text-xs text-red-600">
                    Semua rate COI produk ini akan dihapus dan digantikan data dari file ini.
                  </p>
                )}
              </div>
            </>
          )}

          {step === "importing" && (
            <div className="flex flex-col items-center justify-center gap-3 py-10">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
              <p className="text-sm text-slate-600 font-medium">
                Menyimpan {progress.done} / {progress.total} baris...
              </p>
              <div className="w-full max-w-xs h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-[width]"
                  style={{ width: `${progress.total > 0 ? (progress.done / progress.total) * 100 : 0}%` }}
                />
              </div>
            </div>
          )}

          {step === "done" && (
            <div className="flex flex-col items-center justify-center gap-3 py-10">
              <CheckCircle className="w-10 h-10 text-emerald-600" />
              <p className="text-sm text-slate-700 font-medium text-center">{resultMsg}</p>
            </div>
          )}
        </div>

        {step === "preview" && (
          <div className="px-5 sm:px-6 py-4 border-t border-slate-100 shrink-0 flex gap-3">
            <button onClick={onClose} className="flex-1 bg-slate-100 text-slate-700 font-semibold py-2.5 rounded-xl hover:bg-slate-200 transition-colors">
              Batal
            </button>
            <button
              onClick={handleImport}
              className="flex-1 bg-emerald-600 text-white font-bold py-2.5 rounded-xl hover:bg-emerald-700 transition-colors"
            >
              Simpan {totalRows} Baris
            </button>
          </div>
        )}
      </motion.div>
    </div>,
    document.body
  );
}