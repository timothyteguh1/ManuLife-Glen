"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, HelpCircle } from "lucide-react";

// ============================================================
// Dialog konfirmasi bergaya portal — pengganti window.confirm().
// ------------------------------------------------------------
// Pemakaian (di event handler mana pun):
//   if (!(await confirmDialog({ title: "Hapus materi?", description: "...",
//         confirmLabel: "Hapus", tone: "danger" }))) return;
// <ConfirmDialogHost /> dipasang sekali di app/layout.tsx.
// Esc / klik latar = batal, Enter = tombol utama (fokus awal di sana
// untuk tone "default"; untuk "danger" fokus awal di "Batal" supaya
// Enter tidak menghapus tanpa sengaja).
// ============================================================

type Tone = "danger" | "default";

interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: Tone;
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

let current: PendingConfirm | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  // Dialog sebelumnya yang belum dijawab dianggap batal.
  current?.resolve(false);
  return new Promise((resolve) => {
    current = { ...options, resolve };
    emit();
  });
}

function settle(ok: boolean) {
  const pending = current;
  current = null;
  emit();
  pending?.resolve(ok);
}

const noopSubscribe = () => () => {};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function ConfirmDialogHost() {
  const dialog = useSyncExternalStore(subscribe, () => current, () => null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);

  useEffect(() => {
    if (!dialog) return;
    (dialog.tone === "danger" ? cancelRef : confirmRef).current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") settle(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [dialog]);

  // Portal baru dipasang setelah hidrasi (server merender null).
  if (!isClient) return null;

  const danger = dialog?.tone === "danger";

  return createPortal(
    <AnimatePresence>
      {dialog && (
        <motion.div
          key="confirm"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={() => settle(false)} />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby={dialog.description ? "confirm-desc" : undefined}
            className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <span
              className={`flex size-12 items-center justify-center rounded-2xl ${
                danger ? "bg-rose-100 text-rose-600" : "bg-indigo-100 text-[#6771e4]"
              }`}
            >
              {danger ? <AlertTriangle className="size-6" /> : <HelpCircle className="size-6" />}
            </span>
            <h2 id="confirm-title" className="mt-4 text-lg font-bold text-slate-900 text-balance">
              {dialog.title}
            </h2>
            {dialog.description && (
              <p id="confirm-desc" className="mt-1.5 text-sm leading-relaxed text-slate-500 text-pretty">
                {dialog.description}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                ref={cancelRef}
                type="button"
                onClick={() => settle(false)}
                className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                {dialog.cancelLabel ?? "Batal"}
              </button>
              <button
                ref={confirmRef}
                type="button"
                onClick={() => settle(true)}
                className={`min-h-11 rounded-xl px-5 text-sm font-semibold text-white transition-colors ${
                  danger ? "bg-rose-600 hover:bg-rose-700" : "bg-[#6771e4] hover:bg-[#5660d1]"
                }`}
              >
                {dialog.confirmLabel ?? "Ya, lanjutkan"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
