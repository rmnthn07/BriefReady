import { NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ builder });
  } catch (err) {
    console.error('GET /api/auth/me error:', err);
    return NextResponse.json(
      { error: 'Unable to verify session.' },
      { status: 500 }
    );
  }
}
