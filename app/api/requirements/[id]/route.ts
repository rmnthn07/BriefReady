import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import {
  DbError,
  deleteRequirement,
  getProjectById,
  getProjectRequirementUsage,
  getRequirementById,
  updateRequirement,
} from '@/lib/db';

export const runtime = 'nodejs';

const requirementIdSchema = z.string().uuid();
const editSchema = z.object({
  action: z.literal('edit'),
  description: z.string().trim().min(1).max(240),
  kind: z.enum(['feature', 'deliverable', 'constraint', 'deadline', 'responsibility', 'decision']),
  clarificationNote: z.string().max(2000),
}).strict();
const reclassifySchema = z.object({
  action: z.literal('reclassify'),
  category: z.enum(['confirmed', 'unclear', 'missing']),
}).strict();
const flagSchema = z.object({ flagged: z.boolean() }).strict();
const patchSchema = z.union([flagSchema, editSchema, reclassifySchema]);

type RouteContext = { params: Promise<{ id: string }> };

async function getOwnedRequirement(id: string, builderId: string) {
  const requirement = await getRequirementById(id);
  if (!requirement || !(await getProjectById(requirement.project_id, builderId))) {
    return null;
  }
  return requirement;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const idResult = requirementIdSchema.safeParse((await context.params).id);
    if (!idResult.success) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });

    const body = await request.json().catch(() => null);
    const bodyResult = patchSchema.safeParse(body);
    if (!bodyResult.success) {
      return NextResponse.json({ error: 'Check the requirement details and try again.' }, { status: 400 });
    }

    const requirement = await getOwnedRequirement(idResult.data, builder.id);
    if (!requirement) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });

    const action = bodyResult.data;
    let patch: Parameters<typeof updateRequirement>[2];
    if ('flagged' in action) {
      patch = { flagged: action.flagged };
    } else if (action.action === 'edit') {
      patch = {
        description: action.description,
        kind: action.kind,
        clarificationNote: action.clarificationNote.trim() || null,
        editedByBuilder: true,
      };
    } else {
      patch = { category: action.category };
      if (action.category === 'missing') {
        patch.evidenceQuote = null;
      } else if (requirement.category === 'missing') {
        patch.evidenceQuote = null;
        patch.evidenceSource = 'builder' as const;
      }
    }

    const updated = await updateRequirement(idResult.data, requirement.project_id, patch);
    if (!updated) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });
    return NextResponse.json({ requirement: updated });
  } catch (err) {
    console.error('PATCH /api/requirements/[id] error:', err);
    return NextResponse.json({ error: 'Unable to save this requirement. Try again.' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const idResult = requirementIdSchema.safeParse((await context.params).id);
    if (!idResult.success) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });

    const requirement = await getOwnedRequirement(idResult.data, builder.id);
    if (!requirement) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });

    const usage = await getProjectRequirementUsage(requirement.project_id, [requirement.id]);
    if (usage[requirement.id]) {
      return NextResponse.json(
        { error: 'Used by a question or change. Edit or reclassify instead.' },
        { status: 409 }
      );
    }

    try {
      await deleteRequirement(requirement.id, requirement.project_id);
    } catch (err) {
      if (err instanceof DbError && err.code === '23503') {
        return NextResponse.json(
          { error: 'Used by a question or change. Edit or reclassify instead.' },
          { status: 409 }
        );
      }
      throw err;
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('DELETE /api/requirements/[id] error:', err);
    return NextResponse.json({ error: 'Unable to delete this requirement. Try again.' }, { status: 500 });
  }
}
