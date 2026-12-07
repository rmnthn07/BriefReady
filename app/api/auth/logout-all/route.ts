import { NextResponse } from 'next/server';
import { clearSessionCookie, getAuthenticatedBuilder } from '@/lib/auth/session';
import { revokeAllBuilderSessions } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST() {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await revokeAllBuilderSessions(builder.id);
    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (err) {
    console.error('POST /api/auth/logout-all error:', err);
    return NextResponse.json(
      { error: 'Unable to sign out of all sessions.' },
      { status: 500 }
    );
  }
}
