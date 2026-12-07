import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import {
  getSupabaseAdmin,
  getWorkspaceProjectBundle,
  type RequirementRow,
} from '@/lib/db';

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

    const bundle = await getWorkspaceProjectBundle(id, builder.id);
    if (!bundle) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const rawBody = await request.json().catch(() => undefined);
    const parsed = BodySchema.safeParse(rawBody);
    const requestedRoundId = parsed.success ? parsed.data?.roundId : undefined;

    const targetRound = requestedRoundId
      ? bundle.questionRounds.find((r) => r.id === requestedRoundId)
      : [...bundle.questionRounds]
          .filter((r) => r.reconciled_at !== null)
          .sort((a, b) => b.round_no - a.round_no)[0];

    if (!targetRound) {
      return NextResponse.json(
        { error: 'No reconciled round found to apply.' },
        { status: 400 }
      );
    }

    const roundProposals = bundle.proposals.filter(
      (p) => p.round_id === targetRound.id
    );
    if (roundProposals.some((p) => p.status === 'pending')) {
      return NextResponse.json(
        { error: 'Review all pending proposals before applying changes.' },
        { status: 409 }
      );
    }

    const db = getSupabaseAdmin();
    const rpcRes = await db.rpc('apply_round_proposals', {
      p_project_id: bundle.project.id,
      p_builder_id: builder.id,
      p_round_id: targetRound.id,
    });

    if (rpcRes.error) {
      if (rpcRes.error.message.includes('pending_proposals_remain')) {
        return NextResponse.json(
          { error: 'Review all pending proposals before applying changes.' },
          { status: 409 }
        );
      }
      if (rpcRes.error.message.includes('already_applied')) {
        return NextResponse.json(
          { error: 'Changes for this round have already been applied.' },
          { status: 409 }
        );
      }
      if (
        rpcRes.error.message.includes('project_not_found') ||
        rpcRes.error.message.includes('round_not_found')
      ) {
        return NextResponse.json({ error: 'Not found.' }, { status: 404 });
      }
      throw new Error(`apply_round_proposals: ${rpcRes.error.message}`);
    }

    const requirements = (rpcRes.data ?? []) as RequirementRow[];

    return NextResponse.json({
      roundId: targetRound.id,
      requirements,
    });
  } catch (error) {
    console.error('POST /api/projects/[id]/apply error:', error);
    return NextResponse.json(
      { error: 'Unable to apply changes.' },
      { status: 500 }
    );
  }
}
