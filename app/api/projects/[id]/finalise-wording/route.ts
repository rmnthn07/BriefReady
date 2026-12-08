import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import {
  getSupabaseAdmin,
  getWorkspaceProjectBundle,
  logProjectEvent,
  type FinalBriefRow,
} from '@/lib/db';
import { AiValidationError, generateJson } from '@/lib/ai/generateJson';
import {
  buildFinaliseWordingPrompt,
  FINALISE_WORDING_JSON_SCHEMA,
  FinaliseWordingOutputSchema,
  normalizeFinaliseWordingContent,
  renderFinalBriefMarkdown,
  validateFinaliseWordingSemantics,
  type FinaliseWordingInput,
} from '@/lib/ai/finaliseWording';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _request: NextRequest,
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

    const hasAnsweredRound = bundle.questionRounds.some(
      (r) => r.status === 'answered'
    );
    if (!hasAnsweredRound) {
      return NextResponse.json(
        {
          error:
            'Create draft is available once at least one clarification round has been answered.',
        },
        { status: 400 }
      );
    }

    const input: FinaliseWordingInput = {
      projectName: bundle.project.name,
      clientName: bundle.client?.name ?? null,
      overview: bundle.project.overview,
      requirements: bundle.requirements.map((r) => ({
        id: r.id,
        req_key: r.req_key,
        kind: r.kind,
        description: r.description,
        category: r.category,
        scope_outcome: r.scope_outcome,
        evidence_quote: r.evidence_quote,
        evidence_source: r.evidence_source,
        is_new_scope: r.is_new_scope,
      })),
    };

    const rawOutput = await generateJson(
      buildFinaliseWordingPrompt(input),
      FinaliseWordingOutputSchema,
      {
        task: 'finalise_wording',
        jsonSchema: FINALISE_WORDING_JSON_SCHEMA,
        semanticValidate: (output) => {
          const err = validateFinaliseWordingSemantics(input, output);
          if (err) {
            throw new Error(err);
          }
        },
      }
    );

    const content = normalizeFinaliseWordingContent(input, rawOutput);
    const markdown = renderFinalBriefMarkdown(content, bundle.project.name);
    const latestSnapshotId =
      bundle.snapshots[bundle.snapshots.length - 1]?.id ?? null;

    const db = getSupabaseAdmin();
    const rpcRes = await db.rpc('create_next_draft', {
      p_project_id: bundle.project.id,
      p_builder_id: builder.id,
      p_content: content,
      p_markdown: markdown,
      p_snapshot_id: latestSnapshotId,
    });

    if (rpcRes.error) {
      throw new Error(`create_next_draft: ${rpcRes.error.message}`);
    }

    const brief = rpcRes.data as FinalBriefRow;

    await logProjectEvent({
      projectId: bundle.project.id,
      builderId: builder.id,
      eventType: 'final_drafted',
      detail: { version: brief.version, brief_id: brief.id },
    });

    return NextResponse.json({ brief }, { status: 201 });
  } catch (error) {
    if (error instanceof AiValidationError) {
      return NextResponse.json(
        {
          error:
            'The AI brief draft could not be verified against your requirements. Please try again.',
        },
        { status: 502 }
      );
    }
    console.error('POST /api/projects/[id]/finalise-wording error:', error);
    return NextResponse.json(
      { error: 'Unable to create draft brief.' },
      { status: 500 }
    );
  }
}
