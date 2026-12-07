import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getOwnedProject, getSupabaseAdmin, logProjectEvent } from '@/lib/db';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string; rid: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id, rid } = await context.params;
    if (!UUID_RE.test(id) || !UUID_RE.test(rid)) {
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    }

    const project = await getOwnedProject(id, builder.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const db = getSupabaseAdmin();
    const roundRes = await db
      .from('question_rounds')
      .select('*')
      .eq('id', rid)
      .eq('project_id', id)
      .maybeSingle();

    if (roundRes.error) {
      throw roundRes.error;
    }
    if (!roundRes.data) {
      return NextResponse.json({ error: 'Round not found.' }, { status: 404 });
    }
    if (roundRes.data.status !== 'draft') {
      return NextResponse.json(
        { error: 'Only a draft round can be sent.' },
        { status: 409 }
      );
    }

    const [questionsRes, portalRes] = await Promise.all([
      db
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('project_id', id)
        .eq('round_id', rid),
      db
        .from('share_links')
        .select('id')
        .eq('project_id', id)
        .eq('kind', 'portal')
        .eq('revoked', false)
        .maybeSingle(),
    ]);

    if (questionsRes.error) {
      throw questionsRes.error;
    }
    if (portalRes.error) {
      throw portalRes.error;
    }

    const questionCount = questionsRes.count ?? 0;
    if (questionCount === 0) {
      return NextResponse.json(
        { error: 'Add at least one question before sending this round.' },
        { status: 400 }
      );
    }

    if (!portalRes.data) {
      return NextResponse.json(
        { error: 'Create the client portal link before sending this round.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const updatedRoundRes = await db
      .from('question_rounds')
      .update({
        status: 'sent',
        sent_at: now,
      })
      .eq('id', rid)
      .eq('project_id', id)
      .eq('status', 'draft')
      .select('*')
      .single();

    if (updatedRoundRes.error) {
      throw updatedRoundRes.error;
    }

    const updatedProjectRes = await db
      .from('projects')
      .update({ status: 'clarifying' })
      .eq('id', id)
      .eq('builder_id', builder.id);

    if (updatedProjectRes.error) {
      throw updatedProjectRes.error;
    }

    await logProjectEvent({
      projectId: id,
      builderId: builder.id,
      eventType: 'link_generated',
      detail: {
        round_id: rid,
        round_no: updatedRoundRes.data.round_no,
        question_count: questionCount,
      },
    });

    return NextResponse.json({
      round: updatedRoundRes.data,
      projectStatus: 'clarifying',
    });
  } catch (error) {
    console.error('POST /api/projects/[id]/rounds/[rid]/send error:', error);
    return NextResponse.json(
      { error: 'Unable to send this round.' },
      { status: 500 }
    );
  }
}
