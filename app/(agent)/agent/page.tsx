"use client";
import { useRouter } from "next/navigation";
import { logoutUser } from "@/controllers/authController";
import { LogOut } from "lucide-react";

export default function AgentDashboard() {
  const router = useRouter();

  const handleLogout = async () => {
    await logoutUser();
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="p-8">
      <div className="bg-white rounded-2xl p-10 shadow-sm border border-slate-200 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-slate-800 mb-2">Portal Pelatihan Agen</h1>
          <p className="text-slate-500">Mari tingkatkan skill MDLA Anda hari ini.</p>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-2 px-6 py-2.5 bg-slate-100 text-slate-600 font-semibold rounded-full hover:bg-slate-200 transition-colors">
          <LogOut className="w-4 h-4" /> Keluar
        </button>
      </div>
    </div>
  );
}