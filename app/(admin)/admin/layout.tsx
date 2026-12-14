"use client";

import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* 
        Nanti kita akan menaruh Sidebar (Menu Samping) di sini 
        Contoh: <AdminSidebar />
      */}
      
      {/* Area Konten Utama dengan Animasi Transisi */}
      <main className="flex-1 overflow-x-hidden overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, scale: 0.95 }} // Memulai dengan zoom out sedikit (95%)
            animate={{ opacity: 1, scale: 1 }}    // Membesar ke ukuran normal (100%)
            exit={{ opacity: 0, scale: 1.05 }}    // Keluar dengan zoom in membesar (105%)
            transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }} // Durasi animasi
            className="h-full"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}