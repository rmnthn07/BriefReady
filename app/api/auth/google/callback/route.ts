import { NextRequest, NextResponse } from 'next/server';
import { safeLogError } from '@/lib/security/http';
import { createBuilder, getBuilderByEmailForAuth } from '@/lib/db';
import {
  OAUTH_SENTINEL_HASH,
  issueBuilderSession,
  setSessionCookie,
} from '@/lib/auth/session';
import {
  createSupabaseOAuthClient,
  getAppBaseUrl,
} from '@/lib/auth/supabase-oauth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const baseUrl = getAppBaseUrl(request);
  const code = request.nextUrl.searchParams.get('code');
  const oauthError = request.nextUrl.searchParams.get('error');

  if (oauthError || !code) {
    return NextResponse.redirect(`${baseUrl}/login?error=google_cancelled`);
  }

  try {
    const { supabase, applyCookies } = createSupabaseOAuthClient(request);
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error || !data.user?.email) {
      return NextResponse.redirect(`${baseUrl}/login?error=google_exchange_failed`);
    }

    const email = data.user.email.trim();
    const displayName =
      (typeof data.user.user_metadata?.full_name === 'string' &&
        data.user.user_metadata.full_name.trim()) ||
      (typeof data.user.user_metadata?.name === 'string' &&
        data.user.user_metadata.name.trim()) ||
      email.split('@')[0];

    let builderId: string;
    const existing = await getBuilderByEmailForAuth(email);

    if (existing) {
      if (!existing.is_active) {
        return NextResponse.redirect(`${baseUrl}/login?error=account_disabled`);
      }
      builderId = existing.id;
    } else {
      const created = await createBuilder({
        email,
        displayName,
        passwordHash: OAUTH_SENTINEL_HASH,
      });
      builderId = created.id;
    }

    const { token, expiresAt } = await issueBuilderSession(builderId, {
      rememberMe: true,
      userAgent: request.headers.get('user-agent'),
    });

    // Clear temporary Supabase OAuth cookies; app session uses briefready_session.
    await supabase.auth.signOut({ scope: 'local' });

    const response = applyCookies(NextResponse.redirect(`${baseUrl}/`));
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (err) {
    safeLogError('GET /api/auth/google/callback', err);
    return NextResponse.redirect(`${baseUrl}/login?error=google_callback_failed`);
  }
}
