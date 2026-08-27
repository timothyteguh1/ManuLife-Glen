'use client';

import { motion } from 'framer-motion';

export default function AgentTemplate({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      // 1. Kondisi Awal: Layar hanya bolong sebesar titik (0%) di tengah (50% 50%)
      initial={{ 
        clipPath: 'circle(0% at 50% 50%)', 
        opacity: 0,
        scale: 0.9 
      }}
      
      // 2. Kondisi Akhir: Titik tadi membesar (zoom out) sampai 150% menutupi seluruh layar
      animate={{ 
        clipPath: 'circle(150% at 50% 50%)', 
        opacity: 1,
        scale: 1 
      }}
      
      // 3. Durasi & Gaya Transisi: Dibuat sedikit memantul agar elegan
      transition={{ 
        type: "spring", 
        stiffness: 50, 
        damping: 15, 
        duration: 0.8 
      }}
    >
      {children}
    </motion.div>
  );
}