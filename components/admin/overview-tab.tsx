"use client";

import { useState, useEffect } from "react";
import { CalendarCheck, Users, TrendingUp, Trophy, Loader2 } from "lucide-react";
import { getOverviewData } from "@/controllers/adminController";

export function OverviewTab() {
  const [isLoading, setIsLoading] = useState(true);
  const [metrics, setMetrics] = useState({ totalPertemuan: 0, totalAgen: 0, pertemuanBulanIni: 0, agenAktif: 0 });
  const [grafikPertemuan, setGrafikPertemuan] = useState<{label: string, persentase: number}[]>([]);
  const [rankingAgen, setRankingAgen] = useState<any[]>([]);

  useEffect(() => {
    async function fetchData() {
      const res = await getOverviewData();
      if (res.success) {
        setMetrics(res.metrics!);
        setGrafikPertemuan(res.grafikPertemuan!);
        setRankingAgen(res.rankingAgen!);
      }
      setIsLoading(false);
    }
    fetchData();
  }, []);

  if (isLoading) {
    return <div className="flex justify-center items-center h-64"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
      {/* 4 Kotak Metrik Utama */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-6 border border-slate-200 rounded-xl bg-white shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-medium text-slate-500">Total Pertemuan</h3>
            <CalendarCheck className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{metrics.totalPertemuan}</div>
        </div>
        <div className="p-6 border border-slate-200 rounded-xl bg-white shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-medium text-slate-500">Total Agen</h3>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{metrics.totalAgen}</div>
        </div>
        <div className="p-6 border border-slate-200 rounded-xl bg-white shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-medium text-slate-500">Pertemuan Bulan Ini</h3>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{metrics.pertemuanBulanIni}</div>
        </div>
        <div className="p-6 border border-slate-200 rounded-xl bg-white shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-medium text-slate-500">Agen Aktif Bulan Ini</h3>
            <Trophy className="w-4 h-4 text-orange-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{metrics.agenAktif}</div>
        </div>
      </div>

      {/* Grafik & Ranking Area */}
      <div className="grid grid-cols-1 lg:grid-cols-7 gap-6">
        <div className="lg:col-span-4 border border-slate-200 rounded-xl bg-white shadow-sm p-6 flex flex-col">
          <h3 className="text-base font-semibold text-slate-900 mb-6">Persentase Aktivitas Bulanan</h3>
          <div className="flex-1 flex items-end justify-between gap-2 md:gap-4 mt-auto h-64 border-b border-slate-100 pb-2">
            {grafikPertemuan.map((item, i) => (
              <div key={i} className="w-full relative group flex flex-col items-center h-full justify-end">
                <div className="absolute -top-8 bg-slate-900 text-white text-xs py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                  {item.persentase}%
                </div>
                <div className="w-full bg-slate-800 rounded-t-md hover:bg-primary transition-colors" style={{ height: `${item.persentase}%` }}></div>
              </div>
            ))}
          </div>
          <div className="flex justify-between text-xs text-slate-500 mt-3 px-1">
            {grafikPertemuan.map((item, i) => <span key={i} className="w-full text-center">{item.label}</span>)}
          </div>
        </div>

        <div className="lg:col-span-3 border border-slate-200 rounded-xl bg-white shadow-sm p-6">
          <h3 className="text-base font-semibold text-slate-900">Ranking Meeting Terbanyak</h3>
          <p className="text-sm text-slate-500 mb-6">Top 5 agen dengan aktivitas tertinggi.</p>
          <div className="space-y-6">
            {rankingAgen.length === 0 && <p className="text-sm text-slate-400 text-center">Belum ada data</p>}
            {rankingAgen.map((agen, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border
                    ${i === 0 ? "bg-yellow-50 border-yellow-200 text-yellow-600" : 
                      i === 1 ? "bg-slate-100 border-slate-300 text-slate-600" : 
                      i === 2 ? "bg-orange-50 border-orange-200 text-orange-700" : "bg-slate-50 border-slate-200 text-slate-600"}
                  `}>#{i + 1}</div>
                  <div>
                    <p className="text-sm font-medium text-slate-900">{agen.nama}</p>
                    <p className="text-xs text-slate-500">{agen.peran}</p>
                  </div>
                </div>
                <div className="text-sm font-bold text-slate-900 bg-slate-50 px-3 py-1 rounded-lg border border-slate-100">
                  {agen.totalMeeting} mtg
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}