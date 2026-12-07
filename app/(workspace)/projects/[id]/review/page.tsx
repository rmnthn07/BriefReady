import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { AlertCircle, ChevronLeft } from 'lucide-react';
import Card from '@/components/ui/Card';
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

  let bundle: Awaited<ReturnType<typeof getWorkspaceProjectBundle>> = null;
  let error: string | null = null;

  try {
    bundle = await getWorkspaceProjectBundle(id, builder.id);
  } catch (err) {
    console.error('ProjectChangeReviewPage load error:', err);
    error = 'Unable to load change review right now.';
  }

  if (error) {
    return (
      <div className="mx-auto flex h-full w-full max-w-[920px] flex-col gap-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/projects/${id}?tab=responses`}
            aria-label="Back to workspace"
            className="grid h-10 w-10 place-items-center rounded-full bg-white text-ink shadow-pill transition-transform hover:-translate-x-0.5"
          >
            <ChevronLeft size={18} />
          </Link>
          <span className="text-[14px] font-semibold text-ink">Back to workspace</span>
        </div>
        <Card className="flex flex-wrap items-center justify-between gap-3 p-6 text-[12px]">
          <div className="flex items-center gap-2.5 text-ink">
            <AlertCircle size={16} className="shrink-0 text-muted" />
            <span>{error}</span>
          </div>
          <Link
            href={`/projects/${id}/review${sp.roundId ? `?roundId=${encodeURIComponent(sp.roundId)}` : ''}`}
            className="rounded-xl border border-line px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-tray"
          >
            Retry
          </Link>
        </Card>
      </div>
    );
  }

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
