"use client";

import { useState } from "react";
import { Banner } from "@/components/ui/banner";
import { ProfileMenu } from "@/components/shared/profile-menu";

import { OverviewTab } from "@/components/admin/overview-tab";
import { AgentsTab } from "@/components/admin/agents-tab";
import { LmsTab } from "@/components/admin/lms-tab";
import { CalculatorAdminTab } from "@/components/admin/calculator-admin-tab";
import { PdfTemplatesTab } from "@/components/admin/pdf-templates-tab";

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<"overview" | "agents" | "lms" | "calculator" | "pdf">("agents");

  return (
    <div className="min-h-screen bg-gray-50 font-sans pb-12 relative">

      <Banner id="admin-welcome-banner" variant="normal" message="🎉 Pembaruan Sistem: Modul Manajemen Agen telah aktif!" />

      <header className="border-b border-gray-200 px-4 sm:px-6 py-3 flex items-center justify-between sticky top-0 bg-white/80 backdrop-blur-md z-30">
        <div className="flex items-center gap-3 sm:gap-6 min-w-0">
          <div className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 border border-gray-200 rounded-lg bg-gray-50 shrink-0">
            <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center text-[10px] text-white font-bold">O</div>
            <span className="text-sm font-medium text-gray-700 hidden sm:inline">One Vision</span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-500">
            <button onClick={() => setActiveTab("overview")} className={`transition-colors hover:text-gray-900 ${activeTab === "overview" ? "text-gray-900 font-semibold" : ""}`}>Overview</button>
            <button onClick={() => setActiveTab("agents")} className={`transition-colors hover:text-gray-900 ${activeTab === "agents" ? "text-gray-900 font-semibold" : ""}`}>Manajemen Agen</button>
            <button onClick={() => setActiveTab("lms")} className={`transition-colors hover:text-gray-900 ${activeTab === "lms" ? "text-gray-900 font-semibold" : ""}`}>Materi Pelatihan</button>
            <button onClick={() => setActiveTab("calculator")} className={`transition-colors hover:text-gray-900 ${activeTab === "calculator" ? "text-gray-900 font-semibold" : ""}`}>Kalkulator</button>
            <button onClick={() => setActiveTab("pdf")} className={`transition-colors hover:text-gray-900 ${activeTab === "pdf" ? "text-gray-900 font-semibold" : ""}`}>Template PDF</button>
          </nav>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <ProfileMenu />
        </div>
      </header>

      <main className="flex-1 px-4 py-6 sm:p-6 md:p-10 max-w-7xl mx-auto w-full">

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 md:mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Dashboard Admin</h2>
        </div>

        <div className="md:hidden flex items-center gap-1 p-1 bg-gray-100 rounded-xl w-full mb-6 sticky top-[57px] z-20">
          <button onClick={() => setActiveTab("overview")} className={`flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors ${activeTab === "overview" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>Overview</button>
          <button onClick={() => setActiveTab("agents")} className={`flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors ${activeTab === "agents" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>Agen</button>
          <button onClick={() => setActiveTab("lms")} className={`flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors ${activeTab === "lms" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>Materi</button>
          <button onClick={() => setActiveTab("calculator")} className={`flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors ${activeTab === "calculator" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>Kalkulator</button>
          <button onClick={() => setActiveTab("pdf")} className={`flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors ${activeTab === "pdf" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>Template</button>
        </div>

        {activeTab === "overview" ? <OverviewTab /> : activeTab === "agents" ? <AgentsTab /> : activeTab === "lms" ? <LmsTab /> : activeTab === "calculator" ? <CalculatorAdminTab /> : <PdfTemplatesTab />}

      </main>
    </div>
  );
}