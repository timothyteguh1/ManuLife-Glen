import { createBrowserClient } from '@supabase/ssr';

// Membuat klien Supabase untuk digunakan di sisi Browser (UI & Controllers)
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// Id user yang sedang login, dibaca dari sesi yang tersimpan di browser
// (lokal, tanpa bolak-balik ke server Supabase). getUser() memanggil
// server Auth setiap kali — dari Indonesia 0,4–1,4 detik per panggilan —
// padahal di sini id hanya dipakai untuk menyaring query. Keamanannya
// tetap dijaga database: RLS memverifikasi token di setiap query, jadi
// id palsu tidak akan membuka data orang lain.
// KHUSUS browser. Di server (proxy, server action) pakai getClaims().
export async function currentUser(): Promise<{ id: string; email: string } | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  return user ? { id: user.id, email: user.email ?? "" } : null;
}
