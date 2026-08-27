"use client";

import { useState, useEffect } from "react";
import { UserPlus, Loader2, CheckCircle2, AlertCircle, BookOpen } from "lucide-react";
import { registerNewAgent, getAgentsList } from "@/controllers/adminController";
import { PasswordInput } from "@/components/ui/password-input";

interface AgentData {
  id: string;
  full_name: string;
  agency_team: string;
  progress_percentage: number;
}

export function AgentsTab() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isListLoading, setIsListLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });
  const [agentsList, setAgentsList] = useState<AgentData[]>([]);

  // Fungsi untuk menarik data list agen
  const fetchAgents = async () => {
    setIsListLoading(true);
    const res = await getAgentsList();
    if (res.success) setAgentsList(res.data!);
    setIsListLoading(false);
  };

  useEffect(() => {
    fetchAgents();
  }, []);

  const handleRegisterAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setStatusMsg({ type: "error", text: "Kata sandi belum memenuhi syarat keamanan." });
      return;
    }
    setIsLoading(true);
    setStatusMsg({ type: "", text: "" });

    const result = await registerNewAgent(email, password, fullName);

    if (result.success) {
      setStatusMsg({ type: "success", text: result.message! });
      setFullName(""); setEmail(""); setPassword("");
      fetchAgents(); // Refresh kolom kanan otomatis!
    } else {
      setStatusMsg({ type: "error", text: result.message! });
    }
    setIsLoading(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in fade-in slide-in-from-right-8 duration-500">
      {/* Kolom Kiri: Form */}
      <div className="lg:col-span-1">
        <div className="bg-white rounded-2xl p-6 md:p-8 border border-gray-200 shadow-sm sticky top-24">
          <div className="flex items-center gap-4 mb-6 pb-4 border-b border-gray-100">
            <div className="p-2.5 bg-[#6771e4]/10 text-[#6771e4] rounded-xl"><UserPlus className="w-5 h-5" /></div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Daftarkan Agen</h2>
              <p className="text-xs text-gray-500">Tambahkan akun ke sistem.</p>
            </div>
          </div>
          <form onSubmit={handleRegisterAgent} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Nama Lengkap</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#6771e4] outline-none" placeholder="Masukkan nama..." />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Alamat Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#6771e4] outline-none" placeholder="agen@onevision.com" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Kata Sandi Awal</label>
              <PasswordInput value={password} onChange={setPassword} />
            </div>
            {statusMsg.text && (
              <div className={`p-3 rounded-lg flex items-start gap-2 ${statusMsg.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                {statusMsg.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                <p className="text-xs font-medium">{statusMsg.text}</p>
              </div>
            )}
            <button type="submit" disabled={isLoading} className="w-full bg-gray-900 text-white text-sm font-medium rounded-lg py-2.5 hover:bg-gray-800 flex justify-center items-center disabled:opacity-70 mt-2">
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : "Buat Akun Sekarang"}
            </button>
          </form>
        </div>
      </div>

      {/* Kolom Kanan: List */}
      <div className="lg:col-span-2">
        <div className="bg-white rounded-2xl p-6 md:p-8 border border-gray-200 shadow-sm min-h-[500px]">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl"><BookOpen className="w-5 h-5" /></div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">Status Pelatihan Agen</h2>
                <p className="text-xs text-gray-500">Pantau progres penyelesaian modul pelatihan.</p>
              </div>
            </div>
            <span className="bg-gray-100 text-gray-600 text-xs font-bold px-3 py-1 rounded-full">{agentsList.length} Agen</span>
          </div>
          
          <div className="space-y-6">
            {isListLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-[#6771e4]" /></div>
            ) : agentsList.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-10">Belum ada agen terdaftar di sistem.</p>
            ) : (
              agentsList.map((agent) => (
                <div key={agent.id} className="p-4 rounded-xl border border-gray-100 hover:shadow-md transition-shadow bg-gray-50/50">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center font-bold text-[#6771e4] border border-purple-200">
                        {agent.full_name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-gray-900">{agent.full_name}</h3>
                        <p className="text-xs text-gray-500">{agent.agency_team}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${agent.progress_percentage === 100 ? "bg-emerald-100 text-emerald-700" : agent.progress_percentage > 0 ? "bg-blue-100 text-blue-700" : "bg-gray-200 text-gray-600"}`}>
                        {agent.progress_percentage}% Selesai
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-1000 ${agent.progress_percentage === 100 ? "bg-emerald-500" : "bg-[#6771e4]"}`} style={{ width: `${agent.progress_percentage}%` }}></div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}