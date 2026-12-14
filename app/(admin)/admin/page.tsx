"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { ProfileMenu } from "@/components/shared/profile-menu";

import { OverviewTab } from "@/components/admin/overview-tab";
import { AgentsTab } from "@/components/admin/agents-tab";
import { LmsTab } from "@/components/admin/lms-tab";
import { CategoriesTab } from "@/components/admin/categories-tab";
import { CalculatorAdminTab } from "@/components/admin/calculator-admin-tab";
import { PdfTemplatesTab } from "@/components/admin/pdf-templates-tab";
import { PlanTab } from "@/components/admin/plan-tab";

type TabKey = "overview" | "agents" | "lms" | "categories" | "calculator" | "pdf" | "plan";

// Satu sumber daftar tab — dipakai bareng oleh nav desktop & sidebar HP,
// jadi nambah/ganti tab cukup 1 tempat (dulu tab "Plan" sempat ketinggalan
// di salah satu daftar duplikat dan bikin baris nav mobile kesempitan).
const NAV_ITEMS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "agents", label: "Manajemen Agen" },
  { key: "lms", label: "Materi Pelatihan" },
  { key: "categories", label: "Kategori Materi" },
  { key: "calculator", label: "Kalkulator" },
  { key: "pdf", label: "Template PDF" },
  { key: "plan", label: "Aktivitas" },
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<TabKey>("agents");
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const selectTab = (key: TabKey) => {
    setActiveTab(key);
    setIsMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-12 relative">

      <Banner id="admin-welcome-banner" variant="normal" message="🎉 Pembaruan Sistem: Modul Manajemen Agen telah aktif!" />

      <header className="border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between sticky top-0 bg-white/80 backdrop-blur-md z-30">
        <div className="flex items-center gap-3 sm:gap-6 min-w-0">
          <div className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 shrink-0">
            <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center text-[10px] text-white font-bold">O</div>
            <span className="text-sm font-medium text-slate-700 hidden sm:inline">One Vision</span>
          </div>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-500">
            {NAV_ITEMS.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`transition-colors hover:text-slate-900 ${activeTab === key ? "text-slate-900 font-semibold" : ""}`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <ProfileMenu />
          {/* Sidebar HP: dulu nav mobile bentuknya baris tab yang di-scroll
              horizontal — begitu isinya nambah, tetap kerasa sempit &
              nyari-nyari. Sidebar (drawer dari kiri) lebih tahan lama,
              nggak peduli berapa banyak tab-nya nanti. */}
          <button
            onClick={() => setIsMenuOpen(true)}
            className="lg:hidden flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
            aria-label="Buka menu"
          >
            <Menu size={20} />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              onClick={() => setIsMenuOpen(false)}
              className="lg:hidden fixed inset-0 bg-black/40 z-40"
            />
            <motion.aside
              key="sidebar"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
              className="lg:hidden fixed inset-y-0 left-0 z-50 w-72 max-w-[80vw] bg-white shadow-2xl flex flex-col"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center text-[10px] text-white font-bold">O</div>
                  <span className="text-sm font-medium text-slate-700">One Vision</span>
                </div>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                  aria-label="Tutup menu"
                >
                  <X size={18} />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                {NAV_ITEMS.map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => selectTab(key)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      activeTab === key ? "bg-primary/10 text-primary" : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="flex-1 px-4 py-6 sm:p-6 md:p-10 max-w-7xl mx-auto w-full">

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 md:mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Dashboard Admin</h2>
        </div>

        {activeTab === "overview" ? <OverviewTab /> : activeTab === "agents" ? <AgentsTab /> : activeTab === "lms" ? <LmsTab /> : activeTab === "categories" ? <CategoriesTab /> : activeTab === "calculator" ? <CalculatorAdminTab /> : activeTab === "pdf" ? <PdfTemplatesTab /> : <PlanTab />}

      </main>
    </div>
  );
}
