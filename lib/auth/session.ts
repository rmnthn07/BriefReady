import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextResponse } from 'next/server';
import {
  createBuilderSession,
  getActiveSessionWithBuilder,
  revokeBuilderSession,
  touchBuilderLastLogin,
  type PublicBuilder,
} from '@/lib/db';

export const SESSION_COOKIE_NAME = 'briefready_session';
export const OAUTH_SENTINEL_HASH = '!oauth:google';

const DEFAULT_TTL_DAYS = 7;
const REMEMBER_TTL_DAYS = 30;

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateSessionToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashSessionToken(token) };
}

/**
 * Creates a persisted builder_sessions row and updates last_login_at.
 */
export async function issueBuilderSession(
  builderId: string,
  options?: { rememberMe?: boolean; userAgent?: string | null }
): Promise<{ token: string; expiresAt: Date }> {
  const { token, tokenHash } = generateSessionToken();
  const ttlDays = options?.rememberMe ? REMEMBER_TTL_DAYS : DEFAULT_TTL_DAYS;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  await createBuilderSession({
    builderId,
    tokenHash,
    expiresAt,
    userAgent: options?.userAgent ?? null,
  });

  await touchBuilderLastLogin(builderId);

  return { token, expiresAt };
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date
): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export type CurrentBuilder = Pick<
  PublicBuilder,
  'id' | 'display_name' | 'email' | 'notifications_seen_at'
>;

/**
 * Reads the session cookie and returns the logged-in builder (id, display_name, email),
 * or redirects to /login if unauthenticated or inactive.
 */
export async function getCurrentBuilder(): Promise<CurrentBuilder> {
  const builder = await getAuthenticatedBuilder();
  if (!builder) {
    redirect('/login');
  }

  return {
    id: builder.id,
    display_name: builder.display_name,
    email: builder.email,
    notifications_seen_at: builder.notifications_seen_at ?? null,
  };
}
export async function getAuthenticatedBuilder(): Promise<PublicBuilder | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const result = await getActiveSessionWithBuilder(hashSessionToken(token));
  return result?.builder ?? null;
}

/**
 * Revokes the current session in the database if a session cookie is present.
 */
export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return;

  await revokeBuilderSession(hashSessionToken(token));
}
