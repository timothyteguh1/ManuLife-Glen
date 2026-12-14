import { CalendarPlus, RefreshCw, Presentation, PhoneCall, PartyPopper, XCircle, type LucideIcon } from "lucide-react";
import type { ProspectStatus } from "@/types";

// Metadata visual per status — dipakai bareng oleh Tab Plan admin (read-only)
// dan halaman Plan agent (CRUD), biar konsisten di 2 sisi. Icon dipilih
// kontekstual per makna status (bukan 1 icon generik dipakai ulang).
interface ProspectStatusMeta {
  icon: LucideIcon;
  badge: string; // background + text, dipakai di badge/pill
  dot: string; // solid background, dipakai di titik timeline riwayat
}

export const PROSPECT_STATUS_META: Record<ProspectStatus, ProspectStatusMeta> = {
  buat_janji_temu: { icon: CalendarPlus, badge: "bg-gray-100 text-gray-700", dot: "bg-gray-400" },
  reschedule_janji_temu: { icon: RefreshCw, badge: "bg-amber-50 text-amber-700", dot: "bg-amber-400" },
  berhasil_presentasi: { icon: Presentation, badge: "bg-blue-50 text-blue-700", dot: "bg-blue-500" },
  perlu_follow_up: { icon: PhoneCall, badge: "bg-orange-50 text-orange-700", dot: "bg-orange-400" },
  berhasil_closing: { icon: PartyPopper, badge: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  batal: { icon: XCircle, badge: "bg-red-50 text-red-700", dot: "bg-red-400" },
};
