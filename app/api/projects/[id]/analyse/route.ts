import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import {
  getSupabaseAdmin,
  getWorkspaceProjectBundle,
  type RequirementRow,
} from '@/lib/db';
import { AiValidationError, generateJson } from '@/lib/ai/generateJson';
import {
  ANALYSE_JSON_SCHEMA,
  AnalyseOutputSchema,
  buildAnalysePrompt,
  verifyAnalyseOutput,
} from '@/lib/ai/analyse';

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

    if (bundle.requirements.length > 0) {
      return NextResponse.json(
        { error: 'This project already has requirements.' },
        { status: 409 }
      );
    }

    const rawOutput = await generateJson(
      buildAnalysePrompt(bundle.project.original_request),
      AnalyseOutputSchema,
      {
        task: 'analyse',
        jsonSchema: ANALYSE_JSON_SCHEMA,
      }
    );

    const verified = verifyAnalyseOutput(
      bundle.project.original_request,
      rawOutput
    );

    const db = getSupabaseAdmin();
    const rpcRes = await db.rpc('save_project_analysis', {
      p_project_id: bundle.project.id,
      p_builder_id: builder.id,
      p_overview: verified.overview,
      p_vague_terms: verified.vague_terms,
      p_decisions: verified.decisions,
      p_requirements: verified.requirements,
      p_warnings: verified.warnings,
    });

    if (rpcRes.error) {
      if (rpcRes.error.message.includes('already_analysed')) {
        return NextResponse.json(
          { error: 'This project already has requirements.' },
          { status: 409 }
        );
      }
      if (rpcRes.error.message.includes('project_not_found')) {
        return NextResponse.json(
          { error: 'Project not found.' },
          { status: 404 }
        );
      }
      console.error('POST /api/projects/[id]/analyse save error:', rpcRes.error);
      return NextResponse.json(
        { error: 'Could not save the analysis. Nothing was changed.' },
        { status: 500 }
      );
    }

    const requirements = (rpcRes.data ?? []) as RequirementRow[];

    return NextResponse.json({
      requirements,
      overview: verified.overview,
      vague_terms: verified.vague_terms,
      decisions: verified.decisions,
      warnings: verified.warnings,
    });
  } catch (err) {
    if (err instanceof AiValidationError) {
      return NextResponse.json(
        {
          error:
            'AI analysis returned invalid output after retry. Nothing was saved.',
        },
        { status: 502 }
      );
    }
    console.error('POST /api/projects/[id]/analyse error:', err);
    return NextResponse.json(
      { error: 'Unable to analyse request right now. Nothing was saved.' },
      { status: 500 }
    );
  }
}
