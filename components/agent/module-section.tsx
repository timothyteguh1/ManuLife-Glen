"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { BookOpen, CheckCircle2, Clock, FolderOpen } from "lucide-react";
import type { SectionKey } from "@/lib/contentStructure";
import { useContentStructure } from "./use-content-structure";
import { useModulesWithStatus, type ModuleWithStatus } from "./use-modules-with-status";

const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.23, 1, 0.32, 1] as const } },
};

// ============================================================
// Halaman satu menu materi (Pelatihan Agen / Alat Penjualan /
// Alat Perekrutan): materi dikelompokkan per sub-kategori. Sub-kategori
// tanpa materi tetap tampil dengan keterangan, supaya agent tahu
// bagian itu memang belum diisi — bukan gagal dimuat.
// ============================================================
// Judul, penjelasan & sub-bagian dibaca dari database (tab admin
// "Kategori Materi").
export function ModuleSection({ section }: { section: SectionKey }) {
  const { structure, isLoading: isStructureLoading } = useContentStructure();
  const { modules, isLoading: isModulesLoading } = useModulesWithStatus();
  const isLoading = isStructureLoading || isModulesLoading;
  const config = structure.find((s) => s.key === section);

  if (isStructureLoading) {
    return (
      <div className="space-y-8" aria-busy="true">
        <div className="space-y-2">
          <div className="h-8 w-56 rounded bg-slate-200 animate-pulse" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-200 animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1].map((i) => (
            <ModuleCardSkeleton key={i} delay={i * 0.08} />
          ))}
        </div>
      </div>
    );
  }

  if (!config) {
    return <p className="py-24 text-center text-muted-foreground">Menu ini tidak ditemukan.</p>;
  }

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{config.label}</h1>
        {config.description && <p className="text-muted-foreground text-sm md:text-base">{config.description}</p>}
      </div>

      {config.categories.length === 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-5 text-sm text-muted-foreground">
          <FolderOpen size={18} className="shrink-0 text-slate-400" />
          Belum ada materi di menu ini.
        </div>
      )}

      {config.categories.map((category) => {
        const items = modules.filter((m) => m.category === category.key);
        return (
          <section key={category.key} className="space-y-3" aria-labelledby={`cat-${category.key}`}>
            {/* Menu dengan satu sub-kategori tidak perlu judul kedua. */}
            {config.categories.length > 1 && (
              <div className="space-y-0.5">
                <h2 id={`cat-${category.key}`} className="text-lg font-bold flex items-center gap-2">
                  <BookOpen className="text-primary" size={20} />
                  {category.label}
                  {!isLoading && (
                    <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                      ({items.length})
                    </span>
                  )}
                </h2>
                {category.description && (
                  <p className="text-sm text-muted-foreground">{category.description}</p>
                )}
              </div>
            )}

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[0, 1].map((i) => (
                  <ModuleCardSkeleton key={i} delay={i * 0.08} />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 px-4 py-5 text-sm text-muted-foreground">
                <FolderOpen size={18} className="shrink-0 text-slate-400" />
                Belum ada materi di bagian ini.
              </div>
            ) : (
              <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="show"
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                {items.map((module) => (
                  <ModuleCard key={module.id} module={module} />
                ))}
              </motion.div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ModuleCard({ module }: { module: ModuleWithStatus }) {
  const total = module.media_urls.length;
  return (
    <motion.div variants={cardVariants}>
      <Link href={`/agent/lms/${module.id}`} className="block h-full">
        <motion.div
          whileHover={{ y: -4, boxShadow: "0 12px 24px -8px rgba(0,0,0,0.12)" }}
          whileTap={{ scale: 0.96 }}
          transition={{ duration: 0.2 }}
          className={`relative group rounded-xl border p-5 flex flex-col justify-between min-h-[160px] h-full hover:border-primary ${
            module.status === "completed"
              ? "bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20"
              : "bg-white border-border"
          }`}
        >
          <div className="space-y-3">
            <div className="flex justify-end items-start min-h-5">
              {module.status === "completed" && (
                <CheckCircle2 className="text-emerald-500" size={20} aria-label="Selesai" />
              )}
              {module.status === "in_progress" && (
                <Clock className="text-primary" size={20} aria-label="Sedang dipelajari" />
              )}
            </div>
            <h3 className="font-bold text-lg leading-tight group-hover:text-primary transition-colors">
              {module.title}
            </h3>
          </div>

          <div className="mt-4 flex justify-between items-center text-sm text-muted-foreground border-t pt-3">
            <span className="tabular-nums">
              {module.doneChapters}/{total} bab selesai
            </span>
            <span className="font-medium text-foreground">
              {module.status === "completed" ? "Selesai" : module.status === "in_progress" ? "Lanjutkan" : "Mulai"}
            </span>
          </div>
        </motion.div>
      </Link>
    </motion.div>
  );
}

function ModuleCardSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay }}
      className="rounded-xl border border-border p-5 min-h-[160px] flex flex-col justify-between bg-white"
    >
      <div className="space-y-3">
        <div className="h-5 w-4/5 rounded bg-slate-200 animate-pulse" />
        <div className="h-5 w-3/5 rounded bg-slate-200 animate-pulse" />
      </div>
      <div className="mt-4 flex justify-between items-center border-t pt-3">
        <div className="h-4 w-20 rounded bg-slate-200 animate-pulse" />
        <div className="h-4 w-14 rounded bg-slate-200 animate-pulse" />
      </div>
    </motion.div>
  );
}
