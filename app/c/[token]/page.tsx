import { createHash } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  ClientPortalView,
  type PublicBriefDTO,
  type PublicRoundDTO,
} from '@/components/portal/ClientPortalView';
import { getActiveShareLinkByTokenHash, getSupabaseAdmin } from '@/lib/db';
import type { AnswerType, FinalBriefContent } from '@/lib/db/types';

export const metadata: Metadata = {
  title: 'Client Portal · BriefReady',
};

export default async function ClientPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!token || token.length < 16) {
    notFound();
  }

  const tokenHash = createHash('sha256').update(token).digest('hex');
  const link = await getActiveShareLinkByTokenHash(tokenHash);
  if (!link || (link.kind as string) !== 'portal') {
    notFound();
  }

  const db = getSupabaseAdmin();
  const [projectRes, sentRoundRes, briefRes] = await Promise.all([
    db.from('projects').select('name').eq('id', link.project_id).maybeSingle(),
    db
      .from('question_rounds')
      .select('id, round_no')
      .eq('project_id', link.project_id)
      .eq('status', 'sent')
      .order('round_no', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('final_briefs')
      .select('version, status, content')
      .eq('project_id', link.project_id)
      .in('status', ['shared', 'awaiting_client', 'final'])
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (projectRes.error) throw projectRes.error;
  if (!projectRes.data) notFound();

  let sentRound: PublicRoundDTO | null = null;
  if (sentRoundRes.data) {
    const qRes = await db
      .from('questions')
      .select('id, text, context, answer_type, options, is_required, position')
      .eq('project_id', link.project_id)
      .eq('round_id', sentRoundRes.data.id)
      .order('position', { ascending: true });

    if (qRes.error) throw qRes.error;

    sentRound = {
      id: sentRoundRes.data.id,
      round_no: sentRoundRes.data.round_no,
      questions: (qRes.data ?? []).map((q) => ({
        id: q.id,
        text: q.text,
        context: q.context ?? null,
        answer_type: q.answer_type as AnswerType,
        options: Array.isArray(q.options) ? (q.options as string[]) : [],
        is_required: Boolean(q.is_required),
      })),
    };
  }

  let brief: PublicBriefDTO | null = null;
  if (!sentRound && briefRes.data) {
    const content = briefRes.data.content as FinalBriefContent | null;
    brief = {
      version: briefRes.data.version,
      status: briefRes.data.status,
      title: content?.title ?? projectRes.data.name,
      summary: content?.summary ?? content?.overview ?? null,
      sections: (content?.sections ?? []).map((sec) => ({
        heading: sec.heading ?? sec.title ?? 'Section',
        items: (sec.items ?? []).map((item) => ({ text: item.text })),
      })),
    };
  }

  return (
    <ClientPortalView
      token={token}
      projectName={projectRes.data.name}
      sentRound={sentRound}
      brief={brief}
    />
  );
}
