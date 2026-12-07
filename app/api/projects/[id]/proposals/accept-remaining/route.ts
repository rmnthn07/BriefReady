import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getOwnedProject, getSupabaseAdmin } from '@/lib/db';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BodySchema = z
  .object({
    roundId: z.string().uuid().optional(),
  })
  .optional();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const project = await getOwnedProject(id, builder.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const rawBody = await request.json().catch(() => undefined);
    const parsed = BodySchema.safeParse(rawBody);
    const roundId = parsed.success ? parsed.data?.roundId : undefined;

    const db = getSupabaseAdmin();
    const now = new Date().toISOString();

    let query = db
      .from('change_proposals')
      .update({ status: 'accepted', reviewed_at: now })
      .eq('project_id', id)
      .eq('status', 'pending');

    if (roundId) {
      query = query.eq('round_id', roundId);
    }

    const res = await query.select('*');
    if (res.error) {
      throw res.error;
    }

    return NextResponse.json({ proposals: res.data ?? [] });
  } catch (error) {
    console.error('POST /api/projects/[id]/proposals/accept-remaining error:', error);
    return NextResponse.json(
      { error: 'Unable to accept remaining proposals.' },
      { status: 500 }
    );
  }
}
