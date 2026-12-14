'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, Calculator, GraduationCap, Presentation, Target, Trophy, UserPlus } from 'lucide-react';

import { fetchMyProfile } from '@/controllers/profileController';
import { SECTION_HREF, type SectionKey } from '@/lib/contentStructure';
import { useContentStructure } from '@/components/agent/use-content-structure';
import { useModulesWithStatus } from '@/components/agent/use-modules-with-status';

const SECTION_ICONS: Record<SectionKey, typeof BookOpen> = {
  pelatihan: GraduationCap,
  penjualan: Presentation,
  perekrutan: UserPlus,
};

const containerVariants = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const cardVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.23, 1, 0.32, 1] as const } },
};

// ============================================================
// Beranda agent — titik awal semua menu blueprint klien
// (Pelatihan Agen, Alat Penjualan, Alat Perekrutan, Kalkulator,
// Aktivitas). Semua angka dihitung dari data asli, tidak ada isi tetap.
// ============================================================
export default function AgentHome() {
  const { modules, isLoading: isModulesLoading } = useModulesWithStatus();
  const { structure, isLoading: isStructureLoading } = useContentStructure();
  const isLoading = isModulesLoading || isStructureLoading;
  // Nama depan agent dari tabel profiles.
  const [firstName, setFirstName] = useState('');

  useEffect(() => {
    fetchMyProfile().then((profile) => setFirstName(profile?.full_name?.trim().split(/\s+/)[0] ?? ''));
  }, []);

  // Progres hanya menghitung materi Pelatihan Agen — alat penjualan &
  // perekrutan itu bahan kerja, bukan kurikulum yang "diselesaikan".
  // Materi di sub-bagian yang disembunyikan admin tidak dihitung.
  const pelatihanKeys = structure.find((s) => s.key === 'pelatihan')?.categories.map((c) => c.key) ?? [];
  const pelatihan = modules.filter((m) => pelatihanKeys.includes(m.category));
  const completed = pelatihan.filter((m) => m.status === 'completed').length;
  const progressPercent = pelatihan.length > 0 ? Math.round((completed / pelatihan.length) * 100) : 0;
  const visibleKeys = structure.flatMap((s) => s.categories.map((c) => c.key));
  const continueModule =
    modules.find((m) => m.status === 'in_progress' && visibleKeys.includes(m.category)) ??
    pelatihan.find((m) => m.status === 'not_started');

  const shortcuts = [
    ...structure.map((section) => {
      const keys = section.categories.map((c) => c.key);
      const count = modules.filter((m) => keys.includes(m.category)).length;
      return {
        href: SECTION_HREF[section.key],
        label: section.label,
        description: section.description,
        icon: SECTION_ICONS[section.key],
        meta: isLoading ? '' : count > 0 ? `${count} materi` : 'Belum ada materi',
      };
    }),
    {
      href: '/agent/calculator',
      label: 'Kalkulator Premi',
      description: 'Hitung premi nasabah dan cetak proposal PDF.',
      icon: Calculator,
      meta: '',
    },
    {
      href: '/agent/plan',
      label: 'Aktivitas',
      description: 'Catat prospek dan pantau tahap presentasi hingga closing.',
      icon: Target,
      meta: '',
    },
  ];

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
        className="bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 shadow-border flex flex-col md:flex-row items-center justify-between gap-6"
      >
        <div className="space-y-3 text-center md:text-left w-full md:w-1/2">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{firstName ? `Halo, ${firstName}!` : 'Halo!'} 👋</h1>
          <p className="text-muted-foreground text-sm md:text-base">
            Semua yang Anda butuhkan untuk belajar, presentasi, dan merekrut ada di sini.
          </p>
          {continueModule && (
            <Link
              href={`/agent/lms/${continueModule.id}`}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {continueModule.status === 'in_progress' ? 'Lanjutkan' : 'Mulai'}: {continueModule.title}
              <ArrowRight size={16} />
            </Link>
          )}
        </div>

        <div className="w-full md:w-5/12 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-5 border border-border">
          <div className="flex justify-between items-end mb-3">
            <div className="flex items-center gap-2">
              <Trophy className="text-amber-500" size={20} />
              <span className="font-semibold text-sm">Progress Pelatihan Agen</span>
            </div>
            <span className="text-2xl font-bold text-primary tabular-nums">{progressPercent}%</span>
          </div>
          <div className="h-3 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            {/* scaleX, bukan width — cuma compositor (GPU), tanpa reflow. */}
            <motion.div
              className="h-full w-full bg-primary rounded-full"
              style={{ transformOrigin: 'left' }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: progressPercent / 100 }}
              transition={{ duration: 1, ease: [0.23, 1, 0.32, 1], delay: 0.2 }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-3 text-right tabular-nums">
            {completed} dari {pelatihan.length} materi pelatihan selesai
          </p>
        </div>
      </motion.div>

      <div className="space-y-4">
        <h2 className="text-xl font-bold">Menu</h2>
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {shortcuts.map(({ href, label, description, icon: Icon, meta }) => (
            <motion.div key={href} variants={cardVariants}>
              <Link
                href={href}
                className="group flex h-full flex-col gap-3 rounded-xl border border-border bg-white p-5 transition-colors hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon size={20} />
                  </span>
                  {meta && <span className="text-xs font-semibold text-muted-foreground tabular-nums">{meta}</span>}
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold group-hover:text-primary transition-colors">{label}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </div>

    </div>
  );
}
