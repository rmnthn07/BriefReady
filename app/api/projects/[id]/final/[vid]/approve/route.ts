import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getSupabaseAdmin, getWorkspaceProjectBundle } from '@/lib/db';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string; vid: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id, vid } = await context.params;
    if (!UUID_RE.test(id) || !UUID_RE.test(vid)) {
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    }

    const bundle = await getWorkspaceProjectBundle(id, builder.id);
    if (!bundle) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const target = bundle.finalBriefs.find((b) => b.id === vid);
    if (!target) {
      return NextResponse.json({ error: 'Brief version not found.' }, { status: 404 });
    }

    const hasPendingProposals = bundle.proposals.some(
      (p) => p.status === 'pending'
    );
    if (hasPendingProposals) {
      return NextResponse.json(
        {
          error:
            'Review and apply all pending change proposals before approving.',
        },
        { status: 409 }
      );
    }

    const hasOpenRound = bundle.questionRounds.some(
      (r) => r.status === 'draft' || r.status === 'sent'
    );
    if (hasOpenRound) {
      return NextResponse.json(
        {
          error:
            'Wait for or close the open clarification round before approving.',
        },
        { status: 409 }
      );
    }

    const db = getSupabaseAdmin();
    const rpcRes = await db.rpc('builder_approve', {
      p_version_id: vid,
      p_builder_id: builder.id,
    });

    if (rpcRes.error) {
      if (rpcRes.error.message.includes('cannot approve version in status')) {
        return NextResponse.json(
          { error: 'This version cannot be approved in its current status.' },
          { status: 409 }
        );
      }
      throw new Error(`builder_approve: ${rpcRes.error.message}`);
    }

    return NextResponse.json({ brief: rpcRes.data });
  } catch (error) {
    console.error('POST /api/projects/[id]/final/[vid]/approve error:', error);
    return NextResponse.json(
      { error: 'Unable to approve this brief version.' },
      { status: 500 }
    );
  }
}
