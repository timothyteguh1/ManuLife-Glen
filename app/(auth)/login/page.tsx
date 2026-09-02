"use client";

import { AuthSwitch } from "@/components/ui/auth-switch";
import { motion } from "framer-motion";

export default function LoginPage() {
  return (
    <motion.div
      // 1. Kondisi awal sebelum muncul (Kecil & Transparan)
      initial={{ scale: 0.95, opacity: 0 }}
      
      // 2. Kondisi akhir saat muncul (Ukuran Normal 100% & Terlihat)
      animate={{ scale: 1, opacity: 1 }}
      
      // 3. Gaya animasi: Spring (Memantul seperti pegas)
      transition={{ 
        type: "spring", 
        stiffness: 260, 
        damping: 20,
        duration: 0.6 
      }}
    >
      <AuthSwitch />
    </motion.div>
  );
}