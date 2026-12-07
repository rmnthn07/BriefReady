import { NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { markBuilderNotificationsSeen } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST() {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await markBuilderNotificationsSeen(builder.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('POST /api/notifications/seen error:', err);
    return NextResponse.json(
      { error: 'Unable to update notifications.' },
      { status: 500 }
    );
  }
}
