import { NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ builder });
  } catch (err) {
    safeLogError('GET /api/auth/me', err);
    return NextResponse.json(
      { error: 'Unable to verify session.' },
      { status: 500 }
    );
  }
}
