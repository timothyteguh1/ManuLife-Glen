"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { logoutUser } from "@/controllers/authController";
import { LogOut, Download, Loader2 } from "lucide-react";
import { Banner } from "@/components/ui/banner";

import { OverviewTab } from "@/components/admin/overview-tab";
import { AgentsTab } from "@/components/admin/agents-tab";
import { LmsTab } from "@/components/admin/lms-tab";

export default function AdminDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"overview" | "agents" | "lms">("agents");
  
  // State khusus untuk Modal Logout
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const executeLogout = async () => {
    setIsLoggingOut(true); // Mulai putar animasi loading
    await logoutUser();
    router.push("/login");
    // Tidak perlu setIsLoggingOut(false) karena halaman akan berpindah
  };

  return (
    <div className="min-h-screen bg-gray-50 font-sans pb-12 relative">
      
      {/* =========================================
          MODAL KONFIRMASI LOGOUT
          ========================================= */}
      {showLogoutDialog && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-2">Konfirmasi Keluar</h3>
            <p className="text-sm text-gray-500 mb-6">
              Apakah Anda yakin ingin keluar dari Portal Admin One Vision?
            </p>
            <div className="flex justify-end gap-3">
              <button
                disabled={isLoggingOut}
                onClick={() => setShowLogoutDialog(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
              >
                Batal
              </button>
              <button
                disabled={isLoggingOut}
                onClick={executeLogout}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors flex items-center min-w-[100px] justify-center"
              >
                {isLoggingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : "Ya, Keluar"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ========================================= */}

      <Banner id="admin-welcome-banner" variant="rainbow" message="🎉 Pembaruan Sistem: Modul Manajemen Agen telah aktif!" />

      <header className="border-b border-gray-200 px-6 py-3 flex items-center justify-between sticky top-0 bg-white/80 backdrop-blur-md z-30">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 px-3 py-1.5 border border-gray-200 rounded-lg bg-gray-50">
            <div className="w-5 h-5 bg-[#6771e4] rounded-full flex items-center justify-center text-[10px] text-white font-bold">O</div>
            <span className="text-sm font-medium text-gray-700">One Vision</span>
          </div>
          
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-500">
            <button onClick={() => setActiveTab("overview")} className={`transition-colors hover:text-gray-900 ${activeTab === "overview" ? "text-gray-900 font-semibold" : ""}`}>Overview</button>
            <button onClick={() => setActiveTab("agents")} className={`transition-colors hover:text-gray-900 ${activeTab === "agents" ? "text-gray-900 font-semibold" : ""}`}>Manajemen Agen</button>
            <button onClick={() => setActiveTab("lms")} className={`transition-colors hover:text-gray-900 ${activeTab === "lms" ? "text-gray-900 font-semibold" : ""}`}>Materi Pelatihan</button>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <button 
            onClick={() => setShowLogoutDialog(true)} 
            className="text-gray-500 hover:text-red-500 transition-colors" 
            title="Keluar"
          >
            <LogOut className="w-5 h-5" />
          </button>
          <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center font-bold text-[#6771e4] border border-purple-200">A</div>
        </div>
      </header>

      <main className="flex-1 p-6 md:p-10 max-w-7xl mx-auto w-full">
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <h2 className="text-3xl font-bold text-gray-900 tracking-tight">Dashboard Admin</h2>
          <div className="flex items-center gap-3">
            <button className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2">
              <Download className="w-4 h-4" /> Unduh Laporan
            </button>
          </div>
        </div>

        <div className="md:hidden flex items-center gap-2 p-1 bg-gray-100 rounded-lg w-full mb-6">
          <button onClick={() => setActiveTab("overview")} className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === "overview" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>Overview</button>
          <button onClick={() => setActiveTab("agents")} className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === "agents" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>Agen</button>
          <button onClick={() => setActiveTab("lms")} className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === "lms" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>Materi</button>
        </div>

        {activeTab === "overview" ? <OverviewTab /> : activeTab === "agents" ? <AgentsTab /> : <LmsTab />}

      </main>
    </div>
  );
}