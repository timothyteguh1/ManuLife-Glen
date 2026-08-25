"use client";

import { useRouter } from "next/navigation";
import { logoutUser } from "@/controllers/authController";
import { LogOut } from "lucide-react"; // Ikon bawaan dari lucide-react

export default function AdminDashboard() {
  const router = useRouter();

  const handleLogout = async () => {
    const result = await logoutUser();
    if (result.success) {
      // Jika berhasil keluar, satpam (middleware) akan otomatis melempar kita ke /login
      // Tapi kita bantu arahkan secara manual juga agar animasinya mulus
      router.push("/login");
      router.refresh(); 
    } else {
      alert(result.message);
    }
  };

  return (
    <div className="p-8">
      <div className="bg-white rounded-2xl p-10 shadow-sm border border-gray-100 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">
            Selamat Datang, Admin!
          </h1>
          <p className="text-gray-500">
            Anda telah berhasil masuk ke area rahasia One Vision Portal.
          </p>
        </div>
        
        {/* Tombol Logout */}
        <button 
          onClick={handleLogout}
          className="flex items-center gap-2 px-6 py-2.5 bg-red-50 text-red-600 font-semibold rounded-full hover:bg-red-100 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Keluar Portal
        </button>
      </div>
    </div>
  );
}