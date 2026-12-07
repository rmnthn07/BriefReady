import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getSupabaseAdmin, getWorkspaceProjectBundle } from '@/lib/db';

export const runtime = 'nodejs';
const PatchInput = z.object({ text: z.string().trim().min(5).max(500), context: z.string().max(1000).nullable(), answerType: z.enum(['text','single_choice','multi_choice']), options: z.array(z.string().trim().min(1).max(120)).max(12), isRequired: z.boolean(), priority: z.enum(['high','medium','low']), position: z.number().int().min(0).optional() });
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await context.params;
    const input = PatchInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: 'Check the question details and try again.' }, { status: 400 });
    const db = getSupabaseAdmin();
    const existing = await db.from('questions').select('project_id, round_id').eq('id', id).maybeSingle();
    if (!existing.data) return NextResponse.json({ error: 'Question not found.' }, { status: 404 });
    const bundle = await getWorkspaceProjectBundle(existing.data.project_id, builder.id);
    if (!bundle) return NextResponse.json({ error: 'Question not found.' }, { status: 404 });
    const round = bundle.questionRounds.find((r) => r.id === existing.data?.round_id);
    if (!round || round.status !== 'draft') return NextResponse.json({ error: 'Only questions in the draft round can be edited.' }, { status: 409 });
    const updated = await db.from('questions').update({ text: input.data.text, context: input.data.context, answer_type: input.data.answerType, options: input.data.options, is_required: input.data.isRequired, priority: input.data.priority, ...(input.data.position === undefined ? {} : { position: input.data.position }) }).eq('id', id).select('*').single();
    if (updated.error) throw updated.error;
    return NextResponse.json({ question: updated.data });
  } catch (error) {
    console.error('PATCH /api/questions/[id] error:', error);
    return NextResponse.json({ error: 'Unable to update this question.' }, { status: 500 });
  }
}
export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await context.params;
    const db = getSupabaseAdmin();
    const existing = await db.from('questions').select('project_id, round_id').eq('id', id).maybeSingle();
    if (!existing.data) return NextResponse.json({ error: 'Question not found.' }, { status: 404 });
    const bundle = await getWorkspaceProjectBundle(existing.data.project_id, builder.id);
    if (!bundle) return NextResponse.json({ error: 'Question not found.' }, { status: 404 });
    const round = bundle.questionRounds.find((r) => r.id === existing.data?.round_id);
    if (!round || round.status !== 'draft') return NextResponse.json({ error: 'Only questions in the draft round can be deleted.' }, { status: 409 });
    const deleted = await db.from('questions').delete().eq('id', id);
    if (deleted.error) throw deleted.error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/questions/[id] error:', error);
    return NextResponse.json({ error: 'Unable to delete this question.' }, { status: 500 });
  }
}
