import { createBrowserClient } from '@supabase/ssr';

// Membuat klien Supabase untuk digunakan di sisi Browser (UI & Controllers)
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);