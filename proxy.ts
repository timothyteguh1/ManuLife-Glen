// proxy.ts (dulu middleware.ts — konvensi itu deprecated di Next 16 dan
// diganti nama jadi proxy; isinya sama). Proxy selalu runtime Node.js.

import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function proxy(request: NextRequest) {
  // 1. Siapkan response dan klien Supabase yang membaca/menulis cookie sesi.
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

  // Redirect yang MEMBAWA cookie dari `response`. Supabase bisa
  // me-refresh token (atau menghapusnya saat signOut) lewat setAll di
  // atas — cookie itu hanya menempel di `response`. Dulu redirect dibuat
  // dengan NextResponse.redirect polos, jadi cookie baru itu ikut hilang.
  const redirectTo = (pathname: string, search = '') => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = search;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  // 2. Siapa yang login? getClaims() memverifikasi tanda tangan JWT
  //    (ES256) secara lokal dengan kunci publik Supabase yang di-cache —
  //    tanpa bolak-balik ke server Auth di setiap pindah halaman, seperti
  //    getUser() dulu. Token kedaluwarsa tetap di-refresh otomatis.
  //    Akun yang dihapus/dinonaktifkan tetap tertangkap oleh cek profil
  //    di langkah 4 (profil hilang / is_active = false).
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;

  const path = request.nextUrl.pathname;
  const isProtected = path === '/' || path.startsWith('/admin') || path.startsWith('/agent');

  // 3. Tamu (belum login): halaman terproteksi → /login.
  if (!user) {
    return isProtected ? redirectTo('/login') : response;
  }

  // 4. Sudah login: wajib punya profil yang aktif.
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .single();

  // Akun tanpa profil (bukan dibuat admin) atau yang dinonaktifkan admin:
  // sesi ditutup paksa. Tanpa ini, akun yang dinonaktifkan tetap bisa
  // memakai portal selama sesinya belum kedaluwarsa, dan akun tanpa profil
  // lolos ke /agent karena aturan role di bawah cuma mengenal admin/agent.
  if (!profile || profile.is_active === false) {
    await supabase.auth.signOut();
    const reason = profile ? 'nonaktif' : 'tidak_terdaftar';
    return path === '/login' ? response : redirectTo('/login', `?error=${reason}`);
  }

  const home = profile.role === 'admin' ? '/admin' : '/agent';

  // Sudah login tapi membuka /, /login, atau /forgot-password → dashboard.
  if (path === '/' || path === '/login' || path === '/forgot-password') {
    return redirectTo(home);
  }

  // Agent tidak boleh ke area admin, admin tidak boleh ke area agent.
  if (profile.role !== 'admin' && path.startsWith('/admin')) return redirectTo('/agent');
  if (profile.role === 'admin' && path.startsWith('/agent')) return redirectTo('/admin');

  return response;
}

export const config = {
  // '/' WAJIB ada di sini supaya halaman awal ikut diawasi.
  // /auth/callback (login Google) SENGAJA tidak diawasi: route handler itu
  // sendiri yang menukar kode OAuth jadi sesi dan memeriksa whitelist.
  matcher: ['/', '/admin/:path*', '/agent/:path*', '/login', '/forgot-password'],
};
