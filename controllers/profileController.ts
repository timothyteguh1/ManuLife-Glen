import { supabase } from "@/lib/supabase";

// ------------------------------------------------------------
// Ambil profil lengkap user yang sedang login
// ------------------------------------------------------------
export async function fetchMyProfile() {
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, agency_team, phone_number, avatar_url, role")
    .eq("id", user.id)
    .single();

  if (error) {
    console.error("Gagal mengambil profil:", error.message);
    return null;
  }

  return { ...data, email: user.email || "" };
}

// ------------------------------------------------------------
// Upload / ganti foto profil. File disimpan di bucket 'avatars'
// dengan path "{user_id}/avatar.{ext}" — nama file tetap sama supaya
// otomatis menimpa foto lama (hemat storage, tidak menumpuk file).
// ------------------------------------------------------------
export async function uploadAvatar(file: File) {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) throw new Error("Sesi login tidak ditemukan.");

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Ukuran foto maksimal 5MB.");
    }
    if (!file.type.startsWith("image/")) {
      throw new Error("File harus berupa gambar.");
    }

    const fileExt = file.name.split(".").pop();
    const filePath = `${user.id}/avatar.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true }); // upsert: menimpa file lama, tidak menumpuk

    if (uploadError) throw new Error(uploadError.message);

    const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(filePath);
    // Tambahkan cache-buster supaya browser tidak menampilkan foto lama dari cache
    const avatarUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;

    const { error: dbError } = await supabase
      .from("profiles")
      .update({ avatar_url: avatarUrl })
      .eq("id", user.id);

    if (dbError) throw new Error(dbError.message);

    return { success: true, avatarUrl };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal mengunggah foto profil." };
  }
}

// ------------------------------------------------------------
// Update data profil sendiri (nama, tim, no. HP)
// ------------------------------------------------------------
export async function updateMyProfile(data: { full_name?: string; agency_team?: string; phone_number?: string }) {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) throw new Error("Sesi login tidak ditemukan.");

    const { error } = await supabase.from("profiles").update(data).eq("id", user.id);
    if (error) throw new Error(error.message);

    return { success: true, message: "Profil berhasil diperbarui." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal memperbarui profil." };
  }
}

// ------------------------------------------------------------
// Ganti password sendiri (butuh sesi aktif, tanpa perlu password lama
// karena Supabase updateUser() sudah memvalidasi sesi yang sedang login)
// ------------------------------------------------------------
export async function changeMyPassword(newPassword: string) {
  try {
    if (newPassword.length < 8) {
      throw new Error("Password baru minimal 8 karakter.");
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);

    return { success: true, message: "Password berhasil diubah." };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal mengubah password." };
  }
}