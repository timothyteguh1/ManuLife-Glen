"use client";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";
import AgentNavbar from "@/components/agent/agent-navbar";

export default function AgentLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Halaman cetak proposal dirender polos: navbar, padding, dan animasi
  // scale di bawah semuanya akan ikut tercetak dan merusak ukuran A4.
  // Tetap berada di bawah /agent supaya proteksi login di middleware.ts
  // tetap berlaku.
  if (pathname?.startsWith("/agent/proposal/print")) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AgentNavbar />
      <main className="flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-6 md:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
            className="h-full"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}