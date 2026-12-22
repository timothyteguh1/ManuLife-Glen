"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import {
  User,
  KeyRound,
  LogOut,
  Loader2,
  X,
  Camera,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

import { toast } from "sonner";
import { logoutUser } from "@/controllers/authController";
import {
  fetchMyProfile,
  uploadAvatar,
  updateMyProfile,
  changeMyPassword,
} from "@/controllers/profileController";
import { PasswordInput } from "@/components/ui/password-input";

interface MyProfile {
  id: string;
  full_name: string | null;
  agency_team: string | null;
  phone_number: string | null;
  avatar_url: string | null;
  role: string;
  email: string;
}

// ============================================================
// Avatar bulat kecil — dipakai di header, otomatis pakai foto
// kalau ada, atau inisial huruf sebagai fallback.
// ============================================================
export function ProfileAvatar({
  avatarUrl,
  name,
  size = 32,
}: {
  avatarUrl: string | null;
  name: string;
  size?: number;
}) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        style={{ width: size, height: size }}
        className="rounded-full object-cover border border-primary/20 shrink-0"
      />
    );
  }
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary border border-primary/20 shrink-0"
    >
      {name.charAt(0).toUpperCase() || "?"}
    </div>
  );
}

// ============================================================
// Dropdown profil — trigger (avatar) + menu (Profil Saya, Keluar).
// Dipasang di header admin maupun navbar agent.
// ============================================================
export function ProfileMenu() {
  const router = useRouter();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadProfile = useCallback(async () => {
    const data = await fetchMyProfile();
    setProfile(data as MyProfile | null);
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    const res = await logoutUser();
    if (!res.success) {
      toast.error("Gagal keluar", { description: res.message || "Coba lagi sebentar lagi." });
      setIsLoggingOut(false);
      return;
    }
    // Toaster ada di layout utama, jadi pop-up ini tetap tampil di /login.
    toast.success("Anda sudah keluar", { description: "Sampai jumpa lagi! 👋", duration: 3500 });
    router.push("/login");
    router.refresh();
  };

  return (
    <>
      <div className="relative" ref={containerRef}>
        <motion.button
          onClick={() => setIsOpen((v) => !v)}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.96 }}
          className="block rounded-full"
        >
          <ProfileAvatar avatarUrl={profile?.avatar_url || null} name={profile?.full_name || "?"} />
        </motion.button>

        <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
            className="absolute right-0 top-full mt-2 w-56 bg-white rounded-xl border border-slate-200 shadow-lg z-50 overflow-hidden py-1.5 origin-top-right"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-100">
              <p className="text-sm font-semibold text-slate-900 truncate">{profile?.full_name || "Pengguna"}</p>
              <p className="text-xs text-slate-500 truncate">{profile?.email}</p>
            </div>
            <motion.button
              whileHover={{ backgroundColor: "rgba(0,0,0,0.03)" }}
              onClick={() => { setIsProfileModalOpen(true); setIsOpen(false); }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 transition-colors"
            >
              <User size={15} className="text-slate-400" /> Profil Saya
            </motion.button>
            <motion.button
              whileHover={{ backgroundColor: "rgba(239,68,68,0.06)" }}
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-red-600 transition-colors disabled:opacity-50"
            >
              {isLoggingOut ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />} Keluar
            </motion.button>
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {isProfileModalOpen && profile && (
        <ProfileModal
          profile={profile}
          onClose={() => setIsProfileModalOpen(false)}
          onUpdated={loadProfile}
        />
      )}
    </>
  );
}

// ============================================================
// Modal "Profil Saya" — upload foto, edit nama/tim, ganti password
// ============================================================
function ProfileModal({
  profile,
  onClose,
  onUpdated,
}: {
  profile: MyProfile;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [tab, setTab] = useState<"info" | "password">("info");

  // --- state tab info ---
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [agencyTeam, setAgencyTeam] = useState(profile.agency_team || "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSavingInfo, setIsSavingInfo] = useState(false);
  const [infoMsg, setInfoMsg] = useState({ type: "", text: "" });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- state tab password ---
  const [newPassword, setNewPassword] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState({ type: "", text: "" });

  // Pesan status (sukses/error) otomatis hilang setelah beberapa detik
  useEffect(() => {
    if (!infoMsg.text) return;
    const t = setTimeout(() => setInfoMsg({ type: "", text: "" }), 4000);
    return () => clearTimeout(t);
  }, [infoMsg]);

  useEffect(() => {
    if (!passwordMsg.text) return;
    const t = setTimeout(() => setPasswordMsg({ type: "", text: "" }), 4000);
    return () => clearTimeout(t);
  }, [passwordMsg]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAvatar(true);
    setInfoMsg({ type: "", text: "" });
    const result = await uploadAvatar(file);
    if (result.success) {
      setAvatarUrl(result.avatarUrl!);
      onUpdated();
    } else {
      setInfoMsg({ type: "error", text: result.message! });
    }
    setIsUploadingAvatar(false);
  };

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingInfo(true);
    setInfoMsg({ type: "", text: "" });
    const result = await updateMyProfile({ full_name: fullName, agency_team: agencyTeam });
    if (result.success) {
      setInfoMsg({ type: "success", text: result.message! });
      onUpdated();
    } else {
      setInfoMsg({ type: "error", text: result.message! });
    }
    setIsSavingInfo(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPassword(true);
    setPasswordMsg({ type: "", text: "" });
    const result = await changeMyPassword(newPassword);
    if (result.success) {
      setPasswordMsg({ type: "success", text: result.message! });
      setNewPassword("");
    } else {
      setPasswordMsg({ type: "error", text: result.message! });
    }
    setIsSavingPassword(false);
  };

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  // Modal di-render lewat portal ke document.body supaya tidak terjebak
  // di dalam header/navbar yang punya backdrop-blur (backdrop-filter
  // membuat containing block baru sehingga position:fixed jadi relatif
  // ke header, bukan ke viewport -> modal kepotong).
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden my-auto max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0">
          <h3 className="text-base font-bold text-slate-900">Profil Saya</h3>
          <button onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
        {/* Avatar upload */}
        <div className="flex flex-col items-center gap-2 pt-6 pb-4">
          <div className="relative">
            <ProfileAvatar avatarUrl={avatarUrl} name={fullName || "?"} size={80} />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingAvatar}
              className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors disabled:opacity-50"
              title="Ganti foto"
              aria-label="Ganti foto profil"
            >
              {isUploadingAvatar ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleAvatarChange}
            />
          </div>
          <p className="text-xs text-slate-400">JPG/PNG/WebP, maks 5MB</p>
        </div>

        {/* Tabs */}
        <div className="flex px-5 sm:px-6 gap-1 border-b border-slate-100">
          <button
            onClick={() => setTab("info")}
            className={`px-3 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === "info" ? "border-slate-900 text-slate-900" : "border-transparent text-slate-400"
            }`}
          >
            Info Profil
          </button>
          <button
            onClick={() => setTab("password")}
            className={`px-3 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === "password" ? "border-slate-900 text-slate-900" : "border-transparent text-slate-400"
            }`}
          >
            Ubah Password
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {tab === "info" ? (
            <form onSubmit={handleSaveInfo} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tim / Kelompok</label>
                <input
                  type="text"
                  value={agencyTeam}
                  onChange={(e) => setAgencyTeam(e.target.value)}
                  placeholder="Cth: Tim Surabaya Timur"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  disabled
                  value={profile.email}
                  className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-400 cursor-not-allowed"
                />
              </div>
              {infoMsg.text && (
                <div className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${infoMsg.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  {infoMsg.type === "success" ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />} {infoMsg.text}
                </div>
              )}
              <button
                type="submit"
                disabled={isSavingInfo}
                className="w-full bg-primary text-primary-foreground text-sm font-medium rounded-lg py-2.5 hover:bg-primary/90 flex justify-center items-center disabled:opacity-50"
              >
                {isSavingInfo ? <Loader2 className="w-4 h-4 animate-spin" /> : "Simpan Perubahan"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password Baru</label>
                <PasswordInput value={newPassword} onChange={setNewPassword} />
              </div>
              {passwordMsg.text && (
                <div className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${passwordMsg.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  {passwordMsg.type === "success" ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />} {passwordMsg.text}
                </div>
              )}
              <button
                type="submit"
                disabled={isSavingPassword || newPassword.length < 8}
                className="w-full bg-primary text-primary-foreground text-sm font-medium rounded-lg py-2.5 hover:bg-primary/90 flex justify-center items-center disabled:opacity-50"
              >
                {isSavingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : "Ubah Password"}
              </button>
            </form>
          )}
        </div>
        </div>
      </div>
    </div>,
    document.body
  );
}