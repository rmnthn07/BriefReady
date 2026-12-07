import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { createManualRequirementWithNextKey, getProjectById } from '@/lib/db';

export const runtime = 'nodejs';

const projectIdSchema = z.string().uuid();
const createSchema = z.object({
  description: z.string().trim().min(1).max(240),
  kind: z.enum(['feature', 'deliverable', 'constraint', 'deadline', 'responsibility', 'decision']),
  category: z.enum(['confirmed', 'unclear', 'missing']),
}).strict();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const idResult = projectIdSchema.safeParse((await context.params).id);
    if (!idResult.success) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

    const body = await request.json().catch(() => null);
    const bodyResult = createSchema.safeParse(body);
    if (!bodyResult.success) {
      return NextResponse.json({ error: 'Add a description, kind and category.' }, { status: 400 });
    }

    const project = await getProjectById(idResult.data, builder.id);
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

    const requirement = await createManualRequirementWithNextKey({
      projectId: project.id,
      ...bodyResult.data,
    });
    return NextResponse.json({ requirement }, { status: 201 });
  } catch (err) {
    console.error('POST /api/projects/[id]/requirements error:', err);
    return NextResponse.json({ error: 'Unable to add this requirement. Try again.' }, { status: 500 });
  }
}
