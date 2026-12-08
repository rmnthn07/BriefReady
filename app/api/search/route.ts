import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { searchBuilderWorkspace } from '@/lib/db';
import { safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

const SearchQuerySchema = z.object({
  q: z.string().trim().max(200).optional().default(''),
});

export async function GET(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = SearchQuerySchema.safeParse({
      q: request.nextUrl.searchParams.get('q') ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid search query.' },
        { status: 400 }
      );
    }

    const results = await searchBuilderWorkspace(builder.id, parsed.data.q);
    return NextResponse.json(results);
  } catch (err) {
    safeLogError('GET /api/search', err);
    return NextResponse.json(
      { error: 'Unable to search workspace.' },
      { status: 500 }
    );
  }
}
