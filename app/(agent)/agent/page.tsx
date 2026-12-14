'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { BookOpen, CheckCircle2, Clock, Trophy } from 'lucide-react';

import { fetchModules } from '@/controllers/agentController';
import { fetchMyProfile } from '@/controllers/profileController';
import { supabase } from '@/lib/supabase';
import type { TrainingModule } from '@/types';

type ModuleStatus = 'completed' | 'in_progress' | 'locked';

interface ModuleCardData {
  id: string;
  title: string;
  chapters: number;
  status: ModuleStatus;
}

const containerVariants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.06 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.23, 1, 0.32, 1] as const } },
};

export default function AgentDashboard() {
  const [modules, setModules] = useState<ModuleCardData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Nama depan agent dari tabel profiles — dulu sapaannya teks tetap
  // "Agen MDLA" untuk semua orang.
  const [firstName, setFirstName] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);

    const [rawModules, profile]: [TrainingModule[], Awaited<ReturnType<typeof fetchMyProfile>>] =
      await Promise.all([fetchModules(), fetchMyProfile()]);
    setFirstName(profile?.full_name?.trim().split(/\s+/)[0] ?? '');

    const { data: userData } = await supabase.auth.getUser();
    const agentId = userData.user?.id;

    let progressRows: { module_id: string; chapter_id: number; is_completed: boolean }[] = [];
    if (agentId) {
      const { data } = await supabase
        .from('agent_progress')
        .select('module_id, chapter_id, is_completed')
        .eq('agent_id', agentId);
      progressRows = data || [];
    }

    const cards: ModuleCardData[] = rawModules.map((mod) => {
      const totalChapters = mod.media_urls.length;
      const doneChapters = progressRows.filter(
        (p) => p.module_id === mod.id && p.is_completed
      ).length;

      let status: ModuleStatus = 'locked';
      if (totalChapters > 0 && doneChapters === totalChapters) {
        status = 'completed';
      } else {
        status = 'in_progress';
      }

      return {
        id: mod.id,
        title: mod.title,
        chapters: totalChapters,
        status,
      };
    });

    setModules(cards);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalModules = modules.length;
  const completedModules = modules.filter((m) => m.status === 'completed').length;
  const progressPercent = totalModules > 0 ? Math.round((completedModules / totalModules) * 100) : 0;

  return (
    <div className="space-y-8">

      {/* Bagian Atas: Sambutan & Progress Bar */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
        className="bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 shadow-border flex flex-col md:flex-row items-center justify-between gap-6"
      >
        <div className="space-y-2 text-center md:text-left w-full md:w-1/2">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{firstName ? `Halo, ${firstName}!` : 'Halo!'} 👋</h1>
          <p className="text-muted-foreground text-sm md:text-base">
            Mari tingkatkan skill dan pemahaman Anda tentang produk. Selesaikan semua modul untuk memaksimalkan potensi penjualan Anda.
          </p>
        </div>

        <div className="w-full md:w-5/12 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-5 border border-border">
          <div className="flex justify-between items-end mb-3">
            <div className="flex items-center gap-2">
              <Trophy className="text-amber-500" size={20} />
              <span className="font-semibold text-sm">Progress Pelatihan</span>
            </div>
            <motion.span
              key={progressPercent}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-2xl font-bold text-primary tabular-nums"
            >
              {progressPercent}%
            </motion.span>
          </div>
          <div className="h-3 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            {/* scaleX, bukan width — width memicu reflow tiap frame,
                scaleX cuma compositor (GPU), hasil visualnya identik. */}
            <motion.div
              className="h-full w-full bg-primary rounded-full"
              style={{ transformOrigin: "left" }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: progressPercent / 100 }}
              transition={{ duration: 1, ease: [0.23, 1, 0.32, 1], delay: 0.2 }}
            ></motion.div>
          </div>
          <p className="text-xs text-muted-foreground mt-3 text-right">
            {completedModules} dari {totalModules} Modul Diselesaikan
          </p>
        </div>
      </motion.div>

      {/* Bagian Bawah: Grid Modul Pelatihan */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <BookOpen className="text-primary" size={24} />
          Materi Pembelajaran
        </h2>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => (
              <ModuleCardSkeleton key={i} delay={i * 0.08} />
            ))}
          </div>
        ) : modules.length === 0 ? (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-muted-foreground py-10"
          >
            Belum ada modul pelatihan yang tersedia.
          </motion.p>
        ) : (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {modules.map((module, index) => {
              const cardContent = (
                <>
                  <div className="space-y-3">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/10 text-primary">
                        Modul {index + 1}
                      </span>
                      {module.status === 'completed' && (
                        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 400, damping: 15 }}>
                          <CheckCircle2 className="text-emerald-500" size={20} />
                        </motion.div>
                      )}
                      {module.status === 'in_progress' && <Clock className="text-primary" size={20} />}
                    </div>
                    <h3 className="font-bold text-lg leading-tight group-hover:text-primary transition-colors">
                      {module.title}
                    </h3>
                  </div>

                  <div className="mt-4 flex justify-between items-center text-sm text-muted-foreground border-t pt-3">
                    <span>{module.chapters} Bab Materi</span>
                    <span className="font-medium text-foreground">
                      {module.status === 'completed' ? 'Selesai' : module.status === 'in_progress' ? 'Lanjutkan' : 'Terkunci'}
                    </span>
                  </div>
                </>
              );

              const cardClass = `relative group rounded-xl border p-5 flex flex-col justify-between min-h-[160px]
                ${module.status === 'completed' ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20' :
                  module.status === 'in_progress' ? 'bg-white border-border cursor-pointer' :
                  'bg-slate-50 border-border opacity-75 grayscale-[50%] cursor-not-allowed'}`;

              return module.status === 'locked' ? (
                <motion.div key={module.id} variants={cardVariants} className={cardClass}>
                  {cardContent}
                </motion.div>
              ) : (
                <motion.div key={module.id} variants={cardVariants}>
                  <Link href={`/agent/lms/${module.id}`} className="block h-full">
                    <motion.div
                      whileHover={{ y: -4, boxShadow: "0 12px 24px -8px rgba(0,0,0,0.12)" }}
                      whileTap={{ scale: 0.96 }}
                      transition={{ duration: 0.2 }}
                      className={`${cardClass} h-full hover:border-primary`}
                    >
                      {cardContent}
                    </motion.div>
                  </Link>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>

    </div>
  );
}

// ============================================================
// Skeleton card — placeholder shimmer selagi modul dimuat,
// menggantikan spinner polos supaya terasa lebih hidup.
// ============================================================
function ModuleCardSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay }}
      className="rounded-xl border border-border p-5 min-h-[160px] flex flex-col justify-between bg-white overflow-hidden relative"
    >
      <div className="space-y-3">
        <div className="flex justify-between items-start">
          <div className="h-5 w-16 rounded-full bg-slate-200 animate-pulse" />
          <div className="h-5 w-5 rounded-full bg-slate-200 animate-pulse" />
        </div>
        <div className="h-5 w-4/5 rounded bg-slate-200 animate-pulse" />
        <div className="h-5 w-3/5 rounded bg-slate-200 animate-pulse" />
      </div>
      <div className="mt-4 flex justify-between items-center border-t pt-3">
        <div className="h-4 w-20 rounded bg-slate-200 animate-pulse" />
        <div className="h-4 w-14 rounded bg-slate-200 animate-pulse" />
      </div>
      <div
        className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite]"
        style={{
          background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.6), transparent)",
        }}
      />
    </motion.div>
  );
}