import { NextRequest, NextResponse } from 'next/server';
import { safeLogError } from '@/lib/security/http';
import {
  createSupabaseOAuthClient,
  getAppBaseUrl,
} from '@/lib/auth/supabase-oauth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const baseUrl = getAppBaseUrl(request);

  try {
    const { supabase, applyCookies } = createSupabaseOAuthClient(request);

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${baseUrl}/api/auth/google/callback`,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error || !data.url) {
      return NextResponse.redirect(
        `${baseUrl}/login?error=google_init_failed`
      );
    }

    return applyCookies(NextResponse.redirect(data.url));
  } catch (err) {
    safeLogError('GET /api/auth/google', err);
    return NextResponse.redirect(`${baseUrl}/login?error=google_not_configured`);
  }
}
