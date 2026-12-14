// proxy.ts (dulu middleware.ts — konvensi itu deprecated di Next 16 dan
// diganti nama jadi proxy; isinya sama). Proxy selalu runtime Node.js.

import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function proxy(request: NextRequest) {
  // 1. Siapkan response dan ambil cookies
  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // 2. Ambil data user yang sedang login
  const { data: { user } } = await supabase.auth.getUser();

  const url = request.nextUrl.clone();
  const path = url.pathname;

  // 3. Aturan untuk tamu (belum login)
  if (!user) {
    // Jika tamu membuka halaman utama (/) atau halaman terproteksi, usir ke /login
    if (path === '/' || path.startsWith('/admin') || path.startsWith('/agent')) {
      url.pathname = '/login';
      return NextResponse.redirect(url);
    }
  }

  // 4. Aturan untuk user (sudah login)
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    const role = profile?.role;

    // Jika user yg sudah login mencoba buka /login, /forgot-password, atau /
    // (halaman awal), kembalikan ke dashboard! (/reset-password SENGAJA
    // tidak dimasukkan sini — lihat catatan di export const config di bawah.)
    if (path === '/login' || path === '/forgot-password' || path === '/') {
      url.pathname = role === 'admin' ? '/admin' : '/agent';
      return NextResponse.redirect(url);
    }

    // Mencegah agen masuk ke admin
    if (role === 'agent' && path.startsWith('/admin')) {
      url.pathname = '/agent';
      return NextResponse.redirect(url);
    }
    
    // Mencegah admin masuk ke agen
    if (role === 'admin' && path.startsWith('/agent')) {
      url.pathname = '/admin';
      return NextResponse.redirect(url);
    }
  }

  return response;
}

export const config = {
  // PASTIKAN menambahkan '/' di dalam array matcher ini agar diawasi!
  //
  // '/reset-password' SENGAJA TIDAK dimasukkan ke matcher ini. Klik link
  // reset dari email membuat "sesi recovery" sementara di Supabase — kalau
  // halaman itu diawasi proxy ini, aturan "user sudah login → usir ke
  // dashboard" di atas bakal nendang user itu SEBELUM sempat ganti
  // password. Solusinya bukan nge-exception-in logic di atas (rawan salah
  // kalau nanti ada yang lupa), tapi biarkan halaman itu 100% di luar
  // jangkauan proxy — validasi "ini beneran sesi recovery yang sah
  // atau bukan" dilakukan sendiri oleh halaman /reset-password (dengar
  // event PASSWORD_RECOVERY dari Supabase client), bukan oleh proxy.
  matcher: ['/', '/admin/:path*', '/agent/:path*', '/login', '/forgot-password'],
};