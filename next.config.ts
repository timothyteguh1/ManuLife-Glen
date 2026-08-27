import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Izinkan akses dari IP lokal jaringanmu
  allowedDevOrigins: ['192.168.1.10'],
  
  // (Jika sebelumnya ada konfigurasi lain di sini, biarkan saja dan tambahkan baris di atas)
};

export default nextConfig;