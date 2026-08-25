import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  // 1. Siapkan response dan ambil cookies
  let response = NextResponse.next({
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

  // 2. Ambil data user yang sedang login (menggunakan getUser untuk keamanan server)
  const { data: { user } } = await supabase.auth.getUser();

  const url = request.nextUrl.clone();
  const path = url.pathname;

  // 3. Aturan untuk tamu (belum login)
  if (!user && (path.startsWith('/admin') || path.startsWith('/agent'))) {
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  // 4. Aturan untuk user (sudah login)
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    const role = profile?.role;

    // Jika masuk ke halaman login, kembalikan ke dashboard
    if (path === '/login') {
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
  matcher: ['/admin/:path*', '/agent/:path*', '/login'],
};