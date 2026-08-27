import type { NextConfig } from "next";
import os from "os";

// Fungsi pintar untuk mendeteksi semua IP Wi-Fi/LAN di MacBook kamu
function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const ips: string[] = [];
  
  for (const name of Object.keys(interfaces)) {
    const ifaceList = interfaces[name];
    if (ifaceList) {
      for (const iface of ifaceList) {
        // Ambil IP versi 4 yang bukan localhost (bukan internal)
        if (iface.family === 'IPv4' && !iface.internal) {
          ips.push(iface.address);
        }
      }
    }
  }
  return ips;
}

const nextConfig: NextConfig = {
  // Masukkan IP lokal yang terdeteksi otomatis ke dalam daftar izin
  allowedDevOrigins: [
    'localhost',
    ...getLocalIPs(),
  ],
};

export default nextConfig;