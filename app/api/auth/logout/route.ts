import { NextResponse } from 'next/server';
import { clearSessionCookie, revokeCurrentSession } from '@/lib/auth/session';
import { safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

export async function POST() {
  try {
    await revokeCurrentSession();
    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (err) {
    safeLogError('POST /api/auth/logout', err);
    const response = NextResponse.json(
      { error: 'Unable to log out cleanly.' },
      { status: 500 }
    );
    clearSessionCookie(response);
    return response;
  }
}
