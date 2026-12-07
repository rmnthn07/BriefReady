import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { DbError, updateBuilderProfile } from '@/lib/db';

export const runtime = 'nodejs';

export async function PATCH(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as {
      displayName?: unknown;
      email?: unknown;
    } | null;

    const displayName =
      typeof body?.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';

    if (!displayName || !email) {
      return NextResponse.json(
        { error: 'Display name and email are required.' },
        { status: 400 }
      );
    }

    const updated = await updateBuilderProfile(builder.id, {
      displayName,
      email,
    });

    return NextResponse.json({ builder: updated });
  } catch (err) {
    if (err instanceof DbError && err.code === '23505') {
      return NextResponse.json(
        { error: 'Another builder account already uses this email.' },
        { status: 409 }
      );
    }
    console.error('PATCH /api/settings/profile error:', err);
    return NextResponse.json(
      { error: 'Unable to update profile.' },
      { status: 500 }
    );
  }
}
