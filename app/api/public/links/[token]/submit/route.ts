import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getActiveShareLinkByTokenHash, getSupabaseAdmin } from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const HttpUrlSchema = z
  .string()
  .trim()
  .url()
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Reference URLs must start with http:// or https://' }
  );

const SubmitSchema = z
  .object({
    roundId: z.string().uuid(),
    answers: z
      .array(
        z
          .object({
            questionId: z.string().uuid(),
            answerText: z.string().max(4000).nullable().optional(),
            selectedOptions: z.array(z.string().max(200)).max(20).optional().default([]),
            referenceUrls: z.array(HttpUrlSchema).max(10).optional().default([]),
          })
          .strict()
      )
      .max(100),
    extraNote: z.string().max(4000).nullable().optional(),
  })
  .strict();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit({
      scope: 'public:submit',
      identifier: ip,
      maxRequests: 30,
      windowSeconds: 900,
    });
    if (!allowed) {
      return NextResponse.json(
        { error: 'Too many submissions. Please try again later.' },
        { status: 429 }
      );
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

    const bodyResult = await parseJsonBody(request, SubmitSchema, {
      maxBytes: 256 * 1024,
      invalidMessage: 'Please check your answers and reference URLs (http/https only).',
    });
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = { data: bodyResult.data };

    const db = getSupabaseAdmin();
    const roundRes = await db
      .from('question_rounds')
      .select('id, project_id, round_no, status')
      .eq('id', parsed.data.roundId)
      .eq('project_id', link.project_id)
      .maybeSingle();

    if (roundRes.error) throw roundRes.error;
    if (!roundRes.data) {
      return NextResponse.json({ error: 'Question round not found.' }, { status: 404 });
    }
    if (roundRes.data.status !== 'sent') {
      return NextResponse.json(
        { error: 'This round has already been submitted.' },
        { status: 409 }
      );
    }

    const questionsRes = await db
      .from('questions')
      .select('id, is_required')
      .eq('project_id', link.project_id)
      .eq('round_id', roundRes.data.id);

    if (questionsRes.error) throw questionsRes.error;
    const roundQuestions = questionsRes.data ?? [];
    const allowedQuestionIds = new Set(roundQuestions.map((q) => q.id));

    const answerByQ = new Map(
      parsed.data.answers
        .filter((a) => allowedQuestionIds.has(a.questionId))
        .map((a) => [a.questionId, a])
    );

    for (const q of roundQuestions) {
      if (!q.is_required) continue;
      const ans = answerByQ.get(q.id);
      const hasText = Boolean(ans?.answerText?.trim());
      const hasOpts = Boolean(ans?.selectedOptions && ans.selectedOptions.length > 0);
      if (!hasText && !hasOpts) {
        return NextResponse.json(
          { error: 'Please answer all required questions before submitting.' },
          { status: 400 }
        );
      }
    }

    const rowsToInsert: Array<{
      round_id: string;
      question_id: string | null;
      answer_text: string | null;
      selected_options: string[];
      reference_urls: string[];
    }> = [];

    for (const q of roundQuestions) {
      const ans = answerByQ.get(q.id);
      const text = ans?.answerText?.trim() || null;
      const opts = ans?.selectedOptions ?? [];
      const urls = ans?.referenceUrls ?? [];
      if (!text && opts.length === 0 && urls.length === 0) continue;
      rowsToInsert.push({
        round_id: roundRes.data.id,
        question_id: q.id,
        answer_text: text,
        selected_options: opts,
        reference_urls: urls,
      });
    }

    const extra = parsed.data.extraNote?.trim();
    if (extra) {
      rowsToInsert.push({
        round_id: roundRes.data.id,
        question_id: null,
        answer_text: extra,
        selected_options: [],
        reference_urls: [],
      });
    }

    if (rowsToInsert.length > 0) {
      const insertRes = await db.from('responses').insert(rowsToInsert);
      if (insertRes.error) throw insertRes.error;
    }

    const now = new Date().toISOString();
    const updateRoundRes = await db
      .from('question_rounds')
      .update({ status: 'answered', answered_at: now })
      .eq('id', roundRes.data.id)
      .eq('status', 'sent');

    if (updateRoundRes.error) throw updateRoundRes.error;

    await db
      .from('projects')
      .update({ status: 'reconciling' })
      .eq('id', link.project_id)
      .in('status', ['draft', 'clarifying']);

    const projRes = await db
      .from('projects')
      .select('builder_id')
      .eq('id', link.project_id)
      .maybeSingle();

    if (projRes.data?.builder_id) {
      await db.from('project_events').insert({
        project_id: link.project_id,
        builder_id: projRes.data.builder_id,
        event_type: 'responses_received',
        detail: {
          round_id: roundRes.data.id,
          round_no: roundRes.data.round_no,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    safeLogError('POST /api/public/links/[token]/submit', error);
    return NextResponse.json(
      { error: 'Unable to submit your answers right now. Please try again.' },
      { status: 500 }
    );
  }
}
