import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

// ============================================================
// Klien Supabase untuk kode SERVER (server action, route handler).
// File ini sengaja bukan "use server" — isinya helper, bukan endpoint.
// ============================================================

// Klien yang membaca sesi user dari cookie request — sesi yang sama yang
// dibaca proxy.ts. Pakai ANON key, jadi query tetap tunduk pada RLS user.
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          // Server action & route handler boleh menulis cookie; dibungkus
          // try supaya pemanggilan dari konteks read-only tidak meledak.
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // abaikan — proxy.ts me-refresh sesi di request berikutnya
          }
        },
      },
    }
  );
}

// Klien service role — MELEWATI RLS. Hanya untuk kode server yang sudah
// memeriksa hak pemanggilnya sendiri. Jangan pernah diimpor dari komponen klien.
export function createSupabaseAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
