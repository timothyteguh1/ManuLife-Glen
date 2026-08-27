'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, Clock, Trophy, Loader2 } from 'lucide-react';

import { fetchModules } from '@/controllers/agentController';
import { supabase } from '@/lib/supabase';
import type { TrainingModule } from '@/types';

type ModuleStatus = 'completed' | 'in_progress' | 'locked';

interface ModuleCardData {
  id: string;
  title: string;
  chapters: number;
  status: ModuleStatus;
}

export default function AgentDashboard() {
  const [modules, setModules] = useState<ModuleCardData[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    setIsLoading(true);

    const rawModules: TrainingModule[] = await fetchModules();

    const { data: userData } = await supabase.auth.getUser();
    const agentId = userData.user?.id;

    // Ambil semua progress milik agent ini sekaligus (hemat request)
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
      } else if (doneChapters > 0) {
        status = 'in_progress';
      } else {
        // Modul yang belum disentuh tetap dianggap bisa mulai (in_progress),
        // supaya agent tidak bingung modul mana yang harus dijalankan.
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
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 ease-in-out">

      {/* Bagian Atas: Sambutan & Progress Bar */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 md:p-8 shadow-sm border border-border flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-center md:text-left w-full md:w-1/2">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Halo, Agen MDLA! 👋</h1>
          <p className="text-muted-foreground text-sm md:text-base">
            Mari tingkatkan skill dan pemahaman Anda tentang produk. Selesaikan semua modul untuk memaksimalkan potensi penjualan Anda.
          </p>
        </div>

        <div className="w-full md:w-5/12 bg-slate-50 dark:bg-zinc-800/50 rounded-xl p-5 border border-border">
          <div className="flex justify-between items-end mb-3">
            <div className="flex items-center gap-2">
              <Trophy className="text-amber-500" size={20} />
              <span className="font-semibold text-sm">Progress Pelatihan</span>
            </div>
            <span className="text-2xl font-bold text-primary">{progressPercent}%</span>
          </div>
          <div className="h-3 w-full bg-slate-200 dark:bg-zinc-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-1000 ease-out rounded-full"
              style={{ width: `${progressPercent}%` }}
            ></div>
          </div>
          <p className="text-xs text-muted-foreground mt-3 text-right">
            {completedModules} dari {totalModules} Modul Diselesaikan
          </p>
        </div>
      </div>

      {/* Bagian Bawah: Grid Modul Pelatihan */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <BookOpen className="text-primary" size={24} />
          Materi Pembelajaran
        </h2>

        {isLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground py-10">
            <Loader2 className="w-5 h-5 animate-spin" /> Memuat modul pelatihan...
          </div>
        ) : modules.length === 0 ? (
          <p className="text-muted-foreground py-10">Belum ada modul pelatihan yang tersedia.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {modules.map((module, index) => {
              const cardContent = (
                <>
                  <div className="space-y-3">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/10 text-primary">
                        Modul {index + 1}
                      </span>
                      {module.status === 'completed' && <CheckCircle2 className="text-emerald-500" size={20} />}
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

              const cardClass = `relative group rounded-xl border p-5 transition-all duration-300 hover:shadow-md flex flex-col justify-between min-h-[160px]
                ${module.status === 'completed' ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20' :
                  module.status === 'in_progress' ? 'bg-white border-border hover:border-primary cursor-pointer' :
                  'bg-slate-50 border-border opacity-75 grayscale-[50%] cursor-not-allowed'}`;

              return module.status === 'locked' ? (
                <div key={module.id} className={cardClass}>{cardContent}</div>
              ) : (
                <Link key={module.id} href={`/agent/lms/${module.id}`} className={cardClass}>
                  {cardContent}
                </Link>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}