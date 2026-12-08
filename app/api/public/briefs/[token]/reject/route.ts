import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getActiveShareLinkByTokenHash, getSupabaseAdmin } from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const RejectSchema = z
  .object({
    reason: z.string().trim().max(4000).nullable().optional(),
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
      scope: 'public:reject',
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

    const bodyResult = await parseJsonBody(request, RejectSchema, {
      maxBytes: 32 * 1024,
      invalidMessage: 'Please check your rejection note and try again.',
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
    if (brief.status !== 'awaiting_client') {
      return NextResponse.json(
        { error: 'Only a brief awaiting approval can be rejected.' },
        { status: 409 }
      );
    }

    const fbRes = await db.from('version_feedback').insert({
      version_id: brief.id,
      kind: 'rejected',
      comment: parsed.data.reason?.trim() || null,
      author_name: parsed.data.authorName?.trim() || null,
      link_id: link.id,
    });
    if (fbRes.error) throw fbRes.error;

    const updateRes = await db
      .from('final_briefs')
      .update({ status: 'rejected' })
      .eq('id', brief.id)
      .eq('status', 'awaiting_client');
    if (updateRes.error) throw updateRes.error;

    await db.from('approval_log').insert({
      project_id: link.project_id,
      version_id: brief.id,
      builder_id: projRes.data?.builder_id ?? null,
      actor: 'client',
      event: 'rejected',
    });

    if (projRes.data?.builder_id) {
      await db.from('project_events').insert({
        project_id: link.project_id,
        builder_id: projRes.data.builder_id,
        event_type: 'rejected',
        detail: {
          version_id: brief.id,
          version: brief.version,
        },
      });
    }

    return NextResponse.json({ ok: true, status: 'rejected' });
  } catch (error) {
    safeLogError('POST /api/public/briefs/[token]/reject', error);
    return NextResponse.json(
      { error: 'Unable to record rejection right now.' },
      { status: 500 }
    );
  }
}
