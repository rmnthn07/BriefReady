import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getActiveShareLinkByTokenHash, getSupabaseAdmin } from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const RequestChangesSchema = z
  .object({
    comment: z.string().trim().min(1).max(4000),
    authorName: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit({
      scope: 'public:request-changes',
      identifier: ip,
      maxRequests: 30,
      windowSeconds: 900,
    });
    if (!allowed) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const { token } = await context.params;
    if (!token || token.length < 16) {
      return NextResponse.json({ error: 'Portal link not found.' }, { status: 404 });
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const link = await getActiveShareLinkByTokenHash(tokenHash);
    if (!link || (link.kind as string) !== 'portal') {
      return NextResponse.json({ error: 'Portal link not found.' }, { status: 404 });
    }

    const bodyResult = await parseJsonBody(request, RequestChangesSchema, {
      maxBytes: 32 * 1024,
      invalidMessage: 'Please describe the changes you would like.',
    });
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = { data: bodyResult.data };

    const db = getSupabaseAdmin();
    const [briefRes, projRes] = await Promise.all([
      db
        .from('final_briefs')
        .select('id, version, status')
        .eq('project_id', link.project_id)
        .neq('status', 'superseded')
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from('projects')
        .select('builder_id')
        .eq('id', link.project_id)
        .maybeSingle(),
    ]);

    if (briefRes.error) throw briefRes.error;
    if (projRes.error) throw projRes.error;

    const brief = briefRes.data;
    if (!brief) {
      return NextResponse.json({ error: 'Brief not found.' }, { status: 404 });
    }
    if (brief.status !== 'awaiting_client' && brief.status !== 'shared') {
      return NextResponse.json(
        { error: 'Changes cannot be requested on this brief version.' },
        { status: 409 }
      );
    }

    const isSharedDraft = brief.status === 'shared';
    const feedbackKind = isSharedDraft ? 'comment' : 'changes_requested';

    const fbRes = await db.from('version_feedback').insert({
      version_id: brief.id,
      kind: feedbackKind,
      comment: parsed.data.comment,
      author_name: parsed.data.authorName?.trim() || null,
      link_id: link.id,
    });
    if (fbRes.error) throw fbRes.error;

    if (!isSharedDraft) {
      const updateRes = await db
        .from('final_briefs')
        .update({ status: 'changes_requested' })
        .eq('id', brief.id)
        .eq('status', 'awaiting_client');
      if (updateRes.error) throw updateRes.error;

      await db.from('approval_log').insert({
        project_id: link.project_id,
        version_id: brief.id,
        builder_id: projRes.data?.builder_id ?? null,
        actor: 'client',
        event: 'changes_requested',
      });
    }

    if (projRes.data?.builder_id) {
      await db.from('project_events').insert({
        project_id: link.project_id,
        builder_id: projRes.data.builder_id,
        event_type: 'changes_requested',
        detail: {
          version_id: brief.id,
          version: brief.version,
          kind: feedbackKind,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      status: isSharedDraft ? 'shared' : 'changes_requested',
    });
  } catch (error) {
    safeLogError('POST /api/public/briefs/[token]/request-changes', error);
    return NextResponse.json(
      { error: 'Unable to submit your change request right now.' },
      { status: 500 }
    );
  }
}
