"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { AuthSwitch } from "@/components/ui/auth-switch";

// ?error=... dikirim proxy.ts (akun nonaktif / tidak terdaftar) dan
// callback login Google — diteruskan ke form supaya pesannya tampil.
function LoginContent() {
  const errorCode = useSearchParams().get("error");
  return (
    <motion.div
      initial={{ scale: 0.95, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 20, duration: 0.6 }}
    >
      <AuthSwitch key={errorCode ?? ""} errorCode={errorCode} />
    </motion.div>
  );
}

export default function LoginPage() {
  // useSearchParams butuh Suspense boundary di App Router.
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
