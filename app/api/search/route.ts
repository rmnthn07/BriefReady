import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { searchBuilderWorkspace } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const q = request.nextUrl.searchParams.get('q') ?? '';
    const results = await searchBuilderWorkspace(builder.id, q);
    return NextResponse.json(results);
  } catch (err) {
    console.error('GET /api/search error:', err);
    return NextResponse.json(
      { error: 'Unable to search workspace.' },
      { status: 500 }
    );
  }
}
