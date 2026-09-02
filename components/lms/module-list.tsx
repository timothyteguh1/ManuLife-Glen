"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, BookOpen, CheckCircle2 } from "lucide-react";

import { fetchModules } from "@/controllers/agentController";
import { supabase } from "@/lib/supabase";
import type { TrainingModule } from "@/types";

export function ModuleList() {
  const [modules, setModules] = useState<TrainingModule[]>([]);
  const [completedMap, setCompletedMap] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const mods = await fetchModules();
      setModules(mods);

      const { data: userData } = await supabase.auth.getUser();
      const agentId = userData.user?.id;
      if (agentId) {
        const { data: progress } = await supabase
          .from("agent_progress")
          .select("module_id, is_completed")
          .eq("agent_id", agentId)
          .eq("is_completed", true);

        const counts: Record<string, number> = {};
        (progress || []).forEach((p: any) => {
          counts[p.module_id] = (counts[p.module_id] || 0) + 1;
        });
        setCompletedMap(counts);
      }
      setIsLoading(false);
    }
    load();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-400 py-10">
        <Loader2 className="w-5 h-5 animate-spin" /> Memuat modul pelatihan...
      </div>
    );
  }

  if (modules.length === 0) {
    return <p className="text-slate-400 py-10">Belum ada modul pelatihan yang tersedia.</p>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {modules.map((mod) => {
        const totalChapters = mod.media_urls.length;
        const doneChapters = completedMap[mod.id] || 0;
        const isFullyDone = totalChapters > 0 && doneChapters === totalChapters;

        return (
          <Link
            key={mod.id}
            href={`/agent/lms/${mod.id}`}
            className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300 transition-[border-color,box-shadow] flex flex-col gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-900/5 flex items-center justify-center">
              {isFullyDone ? (
                <CheckCircle2 className="text-emerald-500" size={20} />
              ) : (
                <BookOpen className="text-slate-600" size={20} />
              )}
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-sm leading-snug">{mod.title}</h3>
              <p className="text-xs text-slate-400 mt-1">
                {doneChapters}/{totalChapters} chapter selesai
              </p>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden mt-1">
              {/* scaleX, bukan width — width memicu reflow tiap frame,
                  scaleX cuma compositor (GPU), hasil visualnya identik. */}
              <div
                className="h-full w-full bg-slate-800 rounded-full transition-transform"
                style={{
                  transformOrigin: "left",
                  transform: `scaleX(${totalChapters > 0 ? doneChapters / totalChapters : 0})`,
                }}
              />
            </div>
          </Link>
        );
      })}
    </div>
  );
}