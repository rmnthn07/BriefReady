import { NextRequest, NextResponse } from 'next/server';

const SESSION_COOKIE_NAME = 'briefready_session';

const PUBLIC_API_PREFIXES = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/google',
  '/api/public/',
];

function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some((prefix) =>
    prefix.endsWith('/') ? pathname.startsWith(prefix) : pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isPublicPage(pathname: string): boolean {
  return pathname === '/login' || pathname.startsWith('/c/');
}

function isStateChangingMethod(method: string): boolean {
  return method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
}

function isAllowedOrigin(request: NextRequest): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    return true;
  }

  const expectedOrigins = new Set<string>([request.nextUrl.origin]);
  const configuredBase = process.env.APP_BASE_URL?.trim();
  if (configuredBase) {
    try {
      expectedOrigins.add(new URL(configuredBase).origin);
    } catch {
      // Ignore malformed APP_BASE_URL here; lib/env.ts validates it on server routes
    }
  }

  return expectedOrigins.has(origin);
}

async function verifySessionSignatureEdge(cookieValue: string): Promise<boolean> {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    return false;
  }

  const dotIdx = cookieValue.indexOf('.');
  if (dotIdx <= 0) return false;
  const token = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  if (!token || !sig) return false;

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(token));
    const expectedB64Url = btoa(String.fromCharCode(...new Uint8Array(mac)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    if (sig.length !== expectedB64Url.length) return false;
    let diff = 0;
    for (let i = 0; i < sig.length; i++) {
      diff |= sig.charCodeAt(i) ^ expectedB64Url.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/api/') && isStateChangingMethod(request.method)) {
    if (!isAllowedOrigin(request)) {
      return NextResponse.json(
        { error: 'Cross-site requests are not allowed.' },
        { status: 403 }
      );
    }
  }

  if (pathname.startsWith('/api/')) {
    if (isPublicApi(pathname)) {
      return NextResponse.next();
    }

    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const valid = sessionCookie ? await verifySessionSignatureEdge(sessionCookie) : false;
    if (!valid) {
      return NextResponse.json(
        { error: 'Authentication required.' },
        { status: 401 }
      );
    }

    return NextResponse.next();
  }

  if (isPublicPage(pathname)) {
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return res;
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const valid = sessionCookie ? await verifySessionSignatureEdge(sessionCookie) : false;
  if (!valid) {
    const loginUrl = new URL('/login', request.url);
    return NextResponse.redirect(loginUrl);
  }

  const res = NextResponse.next();
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|media/|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
