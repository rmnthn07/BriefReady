import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getOwnedProject, getSupabaseAdmin } from '@/lib/db';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PatchProposalSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accept') }),
  z.object({ action: z.literal('reject') }),
  z.object({
    action: z.literal('edit_accept'),
    finalText: z.string().trim().min(1).max(2000),
  }),
]);

export async function PATCH(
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
      return NextResponse.json({ error: 'Proposal not found.' }, { status: 404 });
    }

    const parsed = PatchProposalSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Check the proposal action and try again.' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();
    const existingRes = await db
      .from('change_proposals')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (existingRes.error) {
      throw existingRes.error;
    }
    if (!existingRes.data) {
      return NextResponse.json({ error: 'Proposal not found.' }, { status: 404 });
    }

    const project = await getOwnedProject(
      existingRes.data.project_id,
      builder.id
    );
    if (!project) {
      return NextResponse.json({ error: 'Proposal not found.' }, { status: 404 });
    }

    const now = new Date().toISOString();
    const updatePayload =
      parsed.data.action === 'reject'
        ? { status: 'rejected', reviewed_at: now }
        : parsed.data.action === 'edit_accept'
          ? {
              status: 'accepted',
              final_text: parsed.data.finalText,
              reviewed_at: now,
            }
          : { status: 'accepted', reviewed_at: now };

    const updatedRes = await db
      .from('change_proposals')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (updatedRes.error) {
      throw updatedRes.error;
    }

    return NextResponse.json({ proposal: updatedRes.data });
  } catch (error) {
    console.error('PATCH /api/proposals/[id] error:', error);
    return NextResponse.json(
      { error: 'Unable to update this proposal.' },
      { status: 500 }
    );
  }
}
