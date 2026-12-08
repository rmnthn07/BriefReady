import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getActiveShareLinkByTokenHash, getSupabaseAdmin } from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const ApproveSchema = z
  .object({
    approverName: z.string().trim().min(1).max(120),
  })
  .strict();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit({
      scope: 'public:approve',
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

    const bodyResult = await parseJsonBody(request, ApproveSchema, {
      maxBytes: 16 * 1024,
      invalidMessage: 'Please enter your name to approve.',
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
        { error: 'This brief version is not awaiting client approval.' },
        { status: 409 }
      );
    }

    const approvalRes = await db.from('version_approvals').insert({
      version_id: brief.id,
      role: 'client',
      approver_name: parsed.data.approverName,
      link_id: link.id,
    });

    if (approvalRes.error) {
      if (approvalRes.error.code === '23505') {
        return NextResponse.json(
          { error: 'You have already approved this version.' },
          { status: 409 }
        );
      }
      throw approvalRes.error;
    }

    await db.from('approval_log').insert({
      project_id: link.project_id,
      version_id: brief.id,
      builder_id: projRes.data?.builder_id ?? null,
      actor: 'client',
      event: 'client_approved',
    });

    if (projRes.data?.builder_id) {
      await db.from('project_events').insert({
        project_id: link.project_id,
        builder_id: projRes.data.builder_id,
        event_type: 'client_approved',
        detail: {
          version_id: brief.id,
          version: brief.version,
          approver_name: parsed.data.approverName,
        },
      });
    }

    const finaliseRes = await db.rpc('finalise_version', {
      p_version_id: brief.id,
    });
    if (finaliseRes.error) throw finaliseRes.error;

    const finalised = Boolean(finaliseRes.data);
    if (finalised && projRes.data?.builder_id) {
      await db.from('project_events').insert({
        project_id: link.project_id,
        builder_id: projRes.data.builder_id,
        event_type: 'finalised',
        detail: {
          version_id: brief.id,
          version: brief.version,
        },
      });
    }

    return NextResponse.json({
      ok: true,
      status: finalised ? 'final' : 'awaiting_client',
    });
  } catch (error) {
    safeLogError('POST /api/public/briefs/[token]/approve', error);
    return NextResponse.json(
      { error: 'Unable to record approval right now.' },
      { status: 500 }
    );
  }
}
