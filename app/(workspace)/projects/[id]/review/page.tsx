import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ChangeReviewClient } from '@/components/workspace/ChangeReviewClient';
import { getCurrentBuilder } from '@/lib/auth/session';
import { getWorkspaceProjectBundle } from '@/lib/db';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata: Metadata = {
  title: 'Change Review · BriefReady',
};

export default async function ProjectChangeReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ roundId?: string }>;
}) {
  const builder = await getCurrentBuilder();
  if (!builder) {
    redirect('/login');
  }

  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID_RE.test(id)) {
    notFound();
  }

  const bundle = await getWorkspaceProjectBundle(id, builder.id);
  if (!bundle) {
    notFound();
  }

  const targetRound = sp.roundId
    ? bundle.questionRounds.find((r) => r.id === sp.roundId) ?? null
    : [...bundle.questionRounds]
        .filter((r) => r.reconciled_at !== null)
        .sort((a, b) => b.round_no - a.round_no)[0] ?? null;

  const roundProposals = targetRound
    ? bundle.proposals.filter((p) => p.round_id === targetRound.id)
    : [];

  const alreadyApplied = targetRound
    ? bundle.snapshots.some(
        (s) => s.label === `after-round-${targetRound.round_no}`
      )
    : false;

  return (
    <ChangeReviewClient
      projectId={bundle.project.id}
      projectName={bundle.project.name}
      clientName={bundle.client?.name ?? null}
      round={targetRound}
      initialProposals={roundProposals}
      requirements={bundle.requirements}
      alreadyApplied={alreadyApplied}
    />
  );
}
