import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getOwnedProject, getSupabaseAdmin, type FinalBriefContent } from '@/lib/db';
import { renderFinalBriefMarkdown } from '@/lib/ai/finaliseWording';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PatchSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  summary: z.string().trim().min(1).max(4000).optional(),
  sections: z
    .array(
      z.object({
        heading: z.string().trim().min(1).max(120).optional(),
        title: z.string().trim().min(1).max(120).optional(),
        items: z.array(
          z.object({
            text: z.string().trim().min(1).max(2000),
            requirement_id: z.string().nullable().optional(),
            requirement_ids: z.array(z.string()).optional(),
            req_key: z.string().optional(),
          })
        ),
      })
    )
    .min(1),
});

export async function PATCH(
  request: NextRequest,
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

    if (existingRes.error) {
      throw existingRes.error;
    }
    if (!existingRes.data) {
      return NextResponse.json({ error: 'Brief version not found.' }, { status: 404 });
    }
    if (existingRes.data.status !== 'draft') {
      return NextResponse.json(
        { error: 'Only draft versions can be edited.' },
        { status: 409 }
      );
    }

    const parsed = PatchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Check the brief contents and try again.' },
        { status: 400 }
      );
    }

    const content: FinalBriefContent = {
      title: parsed.data.title ?? existingRes.data.content?.title ?? project.name,
      summary: parsed.data.summary ?? existingRes.data.content?.summary ?? existingRes.data.content?.overview,
      overview: parsed.data.summary ?? existingRes.data.content?.overview,
      sections: parsed.data.sections,
    };
    const markdown = renderFinalBriefMarkdown(content, project.name);

    const updatedRes = await db
      .from('final_briefs')
      .update({
        content,
        markdown,
      })
      .eq('id', vid)
      .eq('project_id', id)
      .eq('status', 'draft')
      .select('*')
      .single();

    if (updatedRes.error) {
      throw updatedRes.error;
    }

    return NextResponse.json({ brief: updatedRes.data });
  } catch (error) {
    console.error('PATCH /api/projects/[id]/final/[vid] error:', error);
    return NextResponse.json(
      { error: 'Unable to save draft brief.' },
      { status: 500 }
    );
  }
}
