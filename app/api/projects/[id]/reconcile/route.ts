import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import {
  getSupabaseAdmin,
  getWorkspaceProjectBundle,
  type ChangeProposalRow,
} from '@/lib/db';
import { AiValidationError, generateJson } from '@/lib/ai/generateJson';
import {
  buildReconcilePrompt,
  RECONCILE_JSON_SCHEMA,
  ReconcileOutputSchema,
  validateReconcileSemantics,
  verifyReconcileOutput,
  type ReconcileInput,
} from '@/lib/ai/reconcile';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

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
    const parsedBody = BodySchema.safeParse(rawBody);
    const requestedRoundId = parsedBody.success ? parsedBody.data?.roundId : undefined;

    const targetRound = requestedRoundId
      ? bundle.questionRounds.find((r) => r.id === requestedRoundId)
      : [...bundle.questionRounds]
          .filter((r) => r.status === 'answered')
          .sort((a, b) => b.round_no - a.round_no)[0];

    if (!targetRound) {
      return NextResponse.json(
        { error: 'No answered question round is ready to reconcile.' },
        { status: 400 }
      );
    }

    if (targetRound.status !== 'answered') {
      return NextResponse.json(
        { error: 'Only an answered round can be reconciled.' },
        { status: 409 }
      );
    }

    const existingRoundProposals = bundle.proposals.filter(
      (p) => p.round_id === targetRound.id
    );
    if (targetRound.reconciled_at || existingRoundProposals.length > 0) {
      return NextResponse.json(
        { error: 'This round has already been reconciled.' },
        { status: 409 }
      );
    }

    const reqKeyById = new Map(
      bundle.requirements.map((r) => [r.id, r.req_key])
    );

    const reconcileInput: ReconcileInput = {
      originalRequest: bundle.project.original_request,
      requirements: bundle.requirements.map((r) => ({
        id: r.id,
        req_key: r.req_key,
        description: r.description,
        category: r.category,
        scope_outcome: r.scope_outcome,
      })),
      questions: targetRound.questions.map((q) => ({
        id: q.id,
        requirement_id: q.requirement_id,
        req_key: q.requirement_id ? reqKeyById.get(q.requirement_id) ?? null : null,
        text: q.text,
      })),
      responses: bundle.responses
        .filter((r) => r.round_id === targetRound.id)
        .map((r) => ({
          question_id: r.question_id,
          answer_text: r.answer_text,
          selected_options: r.selected_options,
          reference_urls: r.reference_urls,
        })),
    };

    const rawOutput = await generateJson(
      buildReconcilePrompt(reconcileInput),
      ReconcileOutputSchema,
      {
        task: 'reconcile',
        jsonSchema: RECONCILE_JSON_SCHEMA,
        semanticValidate: (output) => {
          const err = validateReconcileSemantics(reconcileInput, output);
          if (err) {
            throw new Error(err);
          }
        },
      }
    );

    const verified = verifyReconcileOutput(reconcileInput, rawOutput);

    const db = getSupabaseAdmin();
    const rpcRes = await db.rpc('save_round_reconciliation', {
      p_project_id: bundle.project.id,
      p_builder_id: builder.id,
      p_round_id: targetRound.id,
      p_proposals: verified.map((p) => ({
        requirement_id: p.requirement_id,
        change_type: p.change_type,
        previous_text: p.previous_text,
        proposed_text: p.proposed_text,
        supporting_quote: p.supporting_quote,
        reason: p.reason,
        resolution: p.resolution,
      })),
    });

    if (rpcRes.error) {
      if (rpcRes.error.message.includes('already_reconciled')) {
        return NextResponse.json(
          { error: 'This round has already been reconciled.' },
          { status: 409 }
        );
      }
      if (rpcRes.error.message.includes('round_not_answered')) {
        return NextResponse.json(
          { error: 'Only an answered round can be reconciled.' },
          { status: 409 }
        );
      }
      if (
        rpcRes.error.message.includes('project_not_found') ||
        rpcRes.error.message.includes('round_not_found')
      ) {
        return NextResponse.json({ error: 'Not found.' }, { status: 404 });
      }
      throw new Error(`save_round_reconciliation: ${rpcRes.error.message}`);
    }

    const proposals = (rpcRes.data ?? []) as ChangeProposalRow[];

    return NextResponse.json({
      roundId: targetRound.id,
      proposals,
    });
  } catch (error) {
    if (error instanceof AiValidationError) {
      return NextResponse.json(
        {
          error:
            'The AI reconciliation response could not be verified. Please try again.',
        },
        { status: 502 }
      );
    }
    console.error('POST /api/projects/[id]/reconcile error:', error);
    return NextResponse.json(
      { error: 'Unable to reconcile client answers.' },
      { status: 500 }
    );
  }
}
