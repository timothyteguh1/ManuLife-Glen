import { supabase } from "@/lib/supabase";

export const loginUser = async (email: string, password: string) => {
  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) throw authError;
    if (!authData.user) throw new Error("User tidak ditemukan.");

    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", authData.user.id)
      .single();

    if (profileError) throw profileError;

    return { 
      success: true, 
      role: profileData.role 
    };

  } catch (error: any) {
    return { 
      success: false, 
      message: error.message || "Terjadi kesalahan saat login." 
    };
  }
};

export const logoutUser = async () => {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    
    return { success: true };
  } catch (error: any) {
    return { 
      success: false, 
      message: error.message || "Gagal melakukan logout." 
    };
  }
};