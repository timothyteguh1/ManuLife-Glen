"use client";

import { useEffect, useState } from "react";
import { fetchModules } from "@/controllers/agentController";
import { supabase } from "@/lib/supabase";
import type { TrainingModule } from "@/types";

export type ModuleStatus = "completed" | "in_progress" | "not_started";

export interface ModuleWithStatus extends TrainingModule {
  doneChapters: number;
  status: ModuleStatus;
}

// Semua materi + progres agent yang sedang login, sekali ambil. Dipakai
// Beranda (ringkasan) dan halaman menu (Pelatihan/Alat Penjualan/...).
// Progres dibaca dengan client anon — RLS agent_progress membatasi ke
// baris milik agent itu sendiri.
export function useModulesWithStatus() {
  const [modules, setModules] = useState<ModuleWithStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const rawModules = await fetchModules();
      const { data: userData } = await supabase.auth.getUser();
      const agentId = userData.user?.id;

      let progressRows: { module_id: string; chapter_id: number; is_completed: boolean }[] = [];
      if (agentId) {
        const { data } = await supabase
          .from("agent_progress")
          .select("module_id, chapter_id, is_completed")
          .eq("agent_id", agentId);
        progressRows = data || [];
      }
      if (cancelled) return;

      setModules(
        // RLS sudah menyaring draft; filter ini sekadar pengaman kedua.
        rawModules.filter((mod) => mod.is_published !== false).map((mod) => {
          const total = mod.media_urls.length;
          const done = progressRows.filter((p) => p.module_id === mod.id && p.is_completed).length;
          const started = progressRows.some((p) => p.module_id === mod.id);
          const status: ModuleStatus =
            total > 0 && done >= total ? "completed" : started ? "in_progress" : "not_started";
          return { ...mod, doneChapters: done, status };
        })
      );
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { modules, isLoading };
}
