import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getSupabaseAdmin, getWorkspaceProjectBundle } from '@/lib/db';

export const runtime = 'nodejs';
const SaveInput = z.object({ projectId: z.string().uuid(), requirementId: z.string().uuid(), text: z.string().trim().min(5).max(500), context: z.string().max(1000).optional().default(''), answerType: z.enum(['text','single_choice','multi_choice']), options: z.array(z.string().trim().min(1).max(120)).max(12).default([]), isRequired: z.boolean(), priority: z.enum(['high','medium','low']), source: z.enum(['ai','manual']), builderIntent: z.string().max(500).nullable().optional() });
export async function POST(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const parsed = SaveInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Check the question details and try again.' }, { status: 400 });
    const bundle = await getWorkspaceProjectBundle(parsed.data.projectId, builder.id);
    if (!bundle || !bundle.requirements.some((r) => r.id === parsed.data.requirementId)) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });
    const result = await getSupabaseAdmin().rpc('save_builder_question', {
      p_project_id: parsed.data.projectId, p_requirement_id: parsed.data.requirementId,
      p_text: parsed.data.text, p_context: parsed.data.context, p_answer_type: parsed.data.answerType,
      p_options: parsed.data.options, p_is_required: parsed.data.isRequired, p_priority: parsed.data.priority,
      p_source: parsed.data.source, p_builder_intent: parsed.data.builderIntent ?? null,
    });
    if (result.error) {
      if (result.error.message.includes('active_round_sent')) return NextResponse.json({ error: 'This project already has a sent round. Wait until it is answered before starting another round.' }, { status: 409 });
      throw result.error;
    }
    return NextResponse.json(result.data);
  } catch (error) {
    console.error('POST /api/questions error:', error);
    return NextResponse.json({ error: 'Unable to save this question.' }, { status: 500 });
  }
}
