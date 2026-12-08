import { createHash } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  ClientPortalView,
  type PublicAnsweredRoundDTO,
  type PublicBriefDTO,
  type PublicRoundDTO,
} from '@/components/portal/ClientPortalView';
import { getActiveShareLinkByTokenHash, getSupabaseAdmin } from '@/lib/db';
import type { AnswerType, FinalBriefContent, ProjectStatus } from '@/lib/db/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Client Portal · BriefReady',
  robots: {
    index: false,
    follow: false,
    noarchive: true,
  },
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
  const [projectRes, sentRoundRes, answeredRoundRes, reqsRes, briefRes] =
    await Promise.all([
      db
        .from('projects')
        .select('name, overview, status')
        .eq('id', link.project_id)
        .maybeSingle(),
      db
        .from('question_rounds')
        .select('id, round_no')
        .eq('project_id', link.project_id)
        .eq('status', 'sent')
        .order('round_no', { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from('question_rounds')
        .select('id, round_no, answered_at')
        .eq('project_id', link.project_id)
        .eq('status', 'answered')
        .order('round_no', { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from('requirements')
        .select('description, scope_outcome, created_at')
        .eq('project_id', link.project_id)
        .order('created_at', { ascending: true }),
      db
        .from('final_briefs')
        .select('version, status, content, note_to_client')
        .eq('project_id', link.project_id)
        .in('status', ['shared', 'awaiting_client', 'changes_requested', 'rejected', 'final'])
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

  let latestAnsweredRound: PublicAnsweredRoundDTO | null = null;
  if (!sentRound && answeredRoundRes.data) {
    const [qRes, rRes] = await Promise.all([
      db
        .from('questions')
        .select('id, text, position')
        .eq('project_id', link.project_id)
        .eq('round_id', answeredRoundRes.data.id)
        .order('position', { ascending: true }),
      db
        .from('responses')
        .select('question_id, answer_text, selected_options, reference_urls')
        .eq('round_id', answeredRoundRes.data.id),
    ]);

    if (qRes.error) throw qRes.error;
    if (rRes.error) throw rRes.error;

    const respByQ = new Map(
      (rRes.data ?? [])
        .filter((r) => r.question_id !== null)
        .map((r) => [r.question_id as string, r])
    );
    const extraRow = (rRes.data ?? []).find((r) => r.question_id === null);

    latestAnsweredRound = {
      round_no: answeredRoundRes.data.round_no,
      answered_at: answeredRoundRes.data.answered_at ?? null,
      items: (qRes.data ?? []).map((q) => {
        const resp = respByQ.get(q.id);
        return {
          question: q.text,
          answerText: resp?.answer_text ?? null,
          selectedOptions: Array.isArray(resp?.selected_options)
            ? (resp.selected_options as string[])
            : [],
          referenceUrls: Array.isArray(resp?.reference_urls)
            ? (resp.reference_urls as string[])
            : [],
        };
      }),
      extraNote: extraRow?.answer_text ?? null,
    };
  }

  const allReqs = reqsRes.data ?? [];
  const activeItems = allReqs
    .filter((r) => r.scope_outcome === 'active')
    .map((r) => r.description);
  const outOfScopeItems = allReqs
    .filter((r) => r.scope_outcome !== 'active')
    .map((r) => r.description);

  let brief: PublicBriefDTO | null = null;
  if (!sentRound && briefRes.data) {
    const content = briefRes.data.content as FinalBriefContent | null;
    brief = {
      version: briefRes.data.version,
      status: briefRes.data.status,
      noteToClient: briefRes.data.note_to_client ?? null,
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
      projectOverview={projectRes.data.overview ?? null}
      projectStatus={projectRes.data.status as ProjectStatus}
      sentRound={sentRound}
      latestAnsweredRound={latestAnsweredRound}
      activeItems={activeItems}
      outOfScopeItems={outOfScopeItems}
      brief={brief}
    />
  );
}
