import 'server-only';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { NextRequest, NextResponse } from 'next/server';
import { getEnv } from '@/lib/env';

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
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey } = getEnv();
  const apiKey = process.env.SUPABASE_ANON_KEY?.trim() || serviceRoleKey;

  const pendingCookies: CookieMutation[] = [];

  const supabase = createServerClient(url, apiKey, {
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
  const configured = getEnv().APP_BASE_URL;
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return request.nextUrl.origin;
}
