"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

// react-pdf (lewat pdfjs-dist) memakai API browser murni seperti
// DOMMatrix yang tidak ada di Node.js. Menandai file dengan "use client"
// saja tidak cukup — Next.js/Turbopack tetap mengevaluasi modulnya sekali
// di server saat menyusun module graph, dan import statis akan langsung
// crash di titik itu ("DOMMatrix is not defined").
//
// Solusinya: pindahkan seluruh komponen pembaca LMS ke file terpisah
// (lms-reader.tsx) dan muat lewat next/dynamic dengan ssr:false, supaya
// modulnya hanya pernah dievaluasi di browser.
const LmsReader = dynamic(() => import("./lms-reader"), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen flex items-center justify-center text-slate-400">
      <Loader2 className="animate-spin" size={24} />
    </div>
  ),
});

export default function LmsReaderPage() {
  return <LmsReader />;
}
