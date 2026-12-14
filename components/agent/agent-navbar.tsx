'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { House, GraduationCap, Presentation, UserPlus, Calculator, Target, Menu, X } from 'lucide-react';
import { ProfileMenu } from '@/components/shared/profile-menu';
import { SECTION_HREF, type SectionKey } from '@/lib/contentStructure';
import { useContentStructure } from './use-content-structure';

export default function AgentNavbar() {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const { structure } = useContentStructure();

  // Judul tiga menu materi diambil dari database (tab admin "Kategori
  // Materi"); selama dimuat, link-nya belum ditampilkan.
  const sectionIcons: Record<SectionKey, typeof House> = {
    pelatihan: GraduationCap,
    penjualan: Presentation,
    perekrutan: UserPlus,
  };
  const navLinks = [
    { name: 'Beranda', href: '/agent', icon: House },
    ...structure.map((section) => ({
      name: section.label,
      href: SECTION_HREF[section.key],
      icon: sectionIcons[section.key],
    })),
    { name: 'Kalkulator', href: '/agent/calculator', icon: Calculator },
    // "Plan" di blueprint klien bernama Aktivitas (cabang Admin Agen).
    { name: 'Aktivitas', href: '/agent/plan', icon: Target },
  ];

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/60 backdrop-blur-xl">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        {/* Logo & Links */}
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
              <span className="text-primary-foreground font-bold text-sm">OV</span>
            </div>
            <span className="font-bold text-lg hidden sm:block">One Vision</span>
          </div>

          <div className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`flex items-center gap-2 px-3 py-2 rounded-full text-sm font-medium transition-colors duration-300 ${
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <Icon size={16} />
                  {link.name}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Profil & Hamburger (mobile) */}
        <div className="flex items-center gap-2 sm:gap-4">
          <ProfileMenu />

          {/* Hamburger — hanya tampil di bawah breakpoint md, tempat menu disembunyikan */}
          <button
            onClick={() => setIsMenuOpen((v) => !v)}
            className="lg:hidden flex items-center justify-center w-9 h-9 rounded-full text-muted-foreground hover:bg-muted transition-colors"
            aria-label={isMenuOpen ? "Tutup menu" : "Buka menu"}
          >
            {isMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Panel menu mobile */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div
            // height (bukan transform) sengaja dipertahankan di sini — panel
            // ini beneran mendorong konten di bawahnya turun (bagian dari
            // alur dokumen, bukan overlay), jadi tidak ada padanan
            // transform/clip-path yang aman tanpa mengubah perilaku layout-nya.
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="lg:hidden overflow-hidden border-t border-border/40 bg-background/95 backdrop-blur-xl"
          >
            <div className="px-4 py-3 space-y-1">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setIsMenuOpen(false)}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    <Icon size={18} />
                    {link.name}
                  </Link>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}