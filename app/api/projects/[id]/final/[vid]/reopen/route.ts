import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getOwnedProject, getSupabaseAdmin } from '@/lib/db';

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

    const project = await getOwnedProject(id, builder.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const db = getSupabaseAdmin();
    const existingRes = await db
      .from('final_briefs')
      .select('*')
      .eq('id', vid)
      .eq('project_id', id)
      .maybeSingle();

    if (existingRes.error) throw existingRes.error;
    if (!existingRes.data) {
      return NextResponse.json({ error: 'Brief version not found.' }, { status: 404 });
    }
    if (existingRes.data.status !== 'final') {
      return NextResponse.json(
        { error: 'Only a Final version can be reopened.' },
        { status: 409 }
      );
    }

    const logRes = await db.from('approval_log').insert({
      project_id: id,
      version_id: vid,
      builder_id: builder.id,
      actor: 'builder',
      event: 'reopened',
    });
    if (logRes.error) throw logRes.error;

    const rpcRes = await db.rpc('create_next_draft', {
      p_project_id: id,
      p_builder_id: builder.id,
      p_content: existingRes.data.content,
      p_markdown: existingRes.data.markdown,
      p_snapshot_id: existingRes.data.snapshot_id,
    });

    if (rpcRes.error) {
      throw new Error(`create_next_draft: ${rpcRes.error.message}`);
    }

    return NextResponse.json({ brief: rpcRes.data }, { status: 201 });
  } catch (error) {
    console.error('POST /api/projects/[id]/final/[vid]/reopen error:', error);
    return NextResponse.json(
      { error: 'Unable to reopen this brief.' },
      { status: 500 }
    );
  }
}
