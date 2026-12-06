import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { NextRequest, NextResponse } from 'next/server';

interface CookieMutation {
  name: string;
  value: string;
  options: CookieOptions;
}

/**
 * Creates a server-only Supabase client for handling OAuth PKCE exchanges
 * without exposing Supabase keys to the browser.
 */
export function createSupabaseOAuthClient(request: NextRequest) {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables'
    );
  }

  const pendingCookies: CookieMutation[] = [];

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          pendingCookies.push({ name, value, options });
        }
      },
    },
  });

  function applyCookies(response: NextResponse) {
    for (const { name, value, options } of pendingCookies) {
      response.cookies.set(name, value, options);
    }
    return response;
  }

  return { supabase, applyCookies };
}

/**
 * Resolves the canonical origin for OAuth callback redirects.
 * In development, always match request.nextUrl.origin so PKCE cookies stay on the same host/port.
 */
export function getAppBaseUrl(request: NextRequest): string {
  if (process.env.NODE_ENV !== 'production') {
    return request.nextUrl.origin;
  }
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return request.nextUrl.origin;
}
