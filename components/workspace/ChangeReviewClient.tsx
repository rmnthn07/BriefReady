'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, Pencil, X } from 'lucide-react';
import type {
  ChangeProposalRow,
  ChangeType,
  ProposalStatus,
  QuestionRoundRow,
  RequirementRow,
} from '@/lib/db/types';
import { cn } from '@/lib/cn';

interface ChangeReviewClientProps {
  projectId: string;
  projectName: string;
  clientName: string | null;
  round: QuestionRoundRow | null;
  initialProposals: ChangeProposalRow[];
  requirements: RequirementRow[];
  alreadyApplied: boolean;
}

const CHANGE_TYPE_LABELS: Record<ChangeType, string> = {
  clarification: 'Clarification',
  addition: 'Addition',
  modification: 'Modification',
  rejection: 'Rejection',
};

const STATUS_LABELS: Record<ProposalStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
};

export function ChangeReviewClient({
  projectId,
  projectName,
  clientName,
  round,
  initialProposals,
  requirements,
  alreadyApplied,
}: ChangeReviewClientProps) {
  const router = useRouter();
  const [proposals, setProposals] = useState<ChangeProposalRow[]>(initialProposals);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [acceptingAll, setAcceptingAll] = useState(false);
  const [confirmAcceptRemaining, setConfirmAcceptRemaining] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reqKeyById = useMemo(
    () => new Map(requirements.map((r) => [r.id, r.req_key])),
    [requirements]
  );

  const totalCount = proposals.length;
  const reviewedCount = proposals.filter((p) => p.status !== 'pending').length;
  const pendingCount = totalCount - reviewedCount;

  async function handleProposalAction(
    proposalId: string,
    payload:
      | { action: 'accept' }
      | { action: 'reject' }
      | { action: 'edit_accept'; finalText: string }
  ) {
    setBusyId(proposalId);
    setError(null);
    try {
      const res = await fetch(`/api/proposals/${proposalId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        proposal?: ChangeProposalRow;
        error?: string;
      };
      if (!res.ok || !data.proposal) {
        throw new Error(data.error ?? 'Unable to update this proposal.');
      }
      setProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? data.proposal! : p))
      );
      if (payload.action === 'edit_accept') {
        setEditingId(null);
        setDraftText('');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update this proposal.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleAcceptRemaining() {
    if (!round || pendingCount === 0 || alreadyApplied) return;
    setAcceptingAll(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/proposals/accept-remaining`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roundId: round.id }),
        }
      );
      const data = (await res.json()) as {
        proposals?: ChangeProposalRow[];
        error?: string;
      };
      if (!res.ok || !data.proposals) {
        throw new Error(data.error ?? 'Unable to accept remaining proposals.');
      }
      const updatedMap = new Map(data.proposals.map((p) => [p.id, p]));
      setProposals((prev) => prev.map((p) => updatedMap.get(p.id) ?? p));
      setConfirmAcceptRemaining(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to accept remaining proposals.'
      );
    } finally {
      setAcceptingAll(false);
    }
  }

  async function handleApply() {
    if (!round || pendingCount > 0 || alreadyApplied) return;
    setApplying(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId: round.id }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Unable to apply changes.');
      }
      router.push(`/projects/${projectId}?tab=updated`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply changes.');
      setApplying(false);
    }
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[920px] flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 pb-5">
        <div className="flex items-center gap-3">
          <Link
            href={`/projects/${projectId}?tab=responses`}
            aria-label="Back to workspace"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-ink shadow-pill transition hover:bg-tray"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <div>
            <p className="text-[11px] font-medium text-muted">
              Projects / {clientName ?? 'Client'} · Change Review
            </p>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-[20px] font-semibold tracking-tight text-ink">
                {projectName}
              </h1>
              {round && (
                <span className="rounded-full bg-tray px-2.5 py-0.5 text-[11px] font-medium text-muted">
                  Round {round.round_no}
                </span>
              )}
            </div>
          </div>
        </div>

        {alreadyApplied && (
          <Link
            href={`/projects/${projectId}?tab=updated`}
            className="rounded-full border border-line bg-white px-4 py-2 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray"
          >
            View updated brief
          </Link>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto pb-6 pr-1">
        {error && (
          <div className="mb-4 rounded-2xl border border-line bg-white px-4 py-3 text-[12px] text-ink">
            {error}
          </div>
        )}

        {proposals.length === 0 ? (
        <div className="rounded-[24px] border border-line bg-white p-10 text-center">
          <p className="text-[14px] font-semibold text-ink">
            No change proposals for this round
          </p>
          <p className="mt-1 text-[12px] text-muted">
            Reconcile an answered round from the Responses tab to review proposed changes.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {proposals.map((proposal) => {
            const targetKey =
              proposal.change_type === 'addition'
                ? 'New'
                : (proposal.requirement_id
                    ? reqKeyById.get(proposal.requirement_id)
                    : undefined) ?? '—';

            const isEditing = editingId === proposal.id;
            const isBusy = busyId === proposal.id || acceptingAll || applying;
            const displayedProposedText =
              proposal.resolution === 'not_required'
                ? 'Not required — stays out of scope'
                : proposal.change_type === 'rejection'
                  ? 'Removed by client'
                  : proposal.final_text ?? proposal.proposed_text ?? '';

            return (
              <article
                key={proposal.id}
                className="rounded-[24px] border border-line bg-white p-5 shadow-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-tray px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                      {targetKey}
                    </span>

                    {proposal.change_type === 'addition' ? (
                      <span className="rounded-full bg-[#e4f0e7] px-2.5 py-0.5 text-[11px] font-semibold text-[#37694b]">
                        New scope
                      </span>
                    ) : (
                      <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[11px] font-medium text-muted">
                        {CHANGE_TYPE_LABELS[proposal.change_type]}
                      </span>
                    )}
                  </div>

                  {/* Review-status chip kept separate from classification/change-type chip */}
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                      proposal.status === 'accepted'
                        ? 'bg-[#e4f0e7] text-[#37694b]'
                        : proposal.status === 'rejected'
                          ? 'bg-[#eeedea] text-[#65645f]'
                          : 'bg-[#f3ecd9] text-[#796331]'
                    )}
                  >
                    {STATUS_LABELS[proposal.status]}
                  </span>
                </div>

                <div className="mt-4 space-y-2">
                  {proposal.previous_text && (
                    <p className="text-[13px] text-muted line-through">
                      {proposal.previous_text}
                    </p>
                  )}

                  {!isEditing && (
                    <p className="text-[14px] font-medium leading-snug text-ink">
                      {displayedProposedText}
                    </p>
                  )}
                </div>

                {isEditing && (
                  <div className="mt-3 space-y-2.5">
                    <textarea
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      rows={3}
                      aria-label="Edited requirement text"
                      className="w-full rounded-2xl border border-line bg-tray/40 px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-ink"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || draftText.trim().length === 0}
                        onClick={() =>
                          void handleProposalAction(proposal.id, {
                            action: 'edit_accept',
                            finalText: draftText.trim(),
                          })
                        }
                        className="rounded-full bg-ink px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                      >
                        Save &amp; accept
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingId(null);
                          setDraftText('');
                        }}
                        className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink transition hover:bg-tray disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 border-l-2 border-[#9abda4] py-0.5 pl-3 text-[12px] leading-relaxed text-ink">
                  From client answer: &ldquo;{proposal.supporting_quote}&rdquo;
                </div>

                <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
                  {proposal.reason}
                </p>

                {!alreadyApplied && !isEditing && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void handleProposalAction(proposal.id, {
                          action: 'accept',
                        })
                      }
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition disabled:opacity-50',
                        proposal.status === 'accepted'
                          ? 'bg-ink text-white'
                          : 'border border-line bg-white text-ink shadow-pill hover:bg-tray'
                      )}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Accept</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void handleProposalAction(proposal.id, {
                          action: 'reject',
                        })
                      }
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition disabled:opacity-50',
                        proposal.status === 'rejected'
                          ? 'bg-ink text-white'
                          : 'border border-line bg-white text-ink shadow-pill hover:bg-tray'
                      )}
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>

                    {proposal.change_type !== 'rejection' &&
                      proposal.resolution !== 'not_required' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingId(proposal.id);
                            setDraftText(
                              proposal.final_text ??
                                proposal.proposed_text ??
                                ''
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit then accept</span>
                        </button>
                      )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      </div>

      {proposals.length > 0 && (
        <div className="shrink-0 rounded-2xl border border-line bg-white/95 px-5 py-3.5 shadow-card backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] font-medium text-ink">
              {reviewedCount} of {totalCount} reviewed
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              {!alreadyApplied && (
                <>
                  {confirmAcceptRemaining && pendingCount > 0 ? (
                    <div
                      role="alertdialog"
                      aria-label="Confirm accept remaining"
                      className="flex flex-wrap items-center gap-2 rounded-full border border-line bg-tray px-3.5 py-1.5 text-[12px]"
                    >
                      <span className="text-ink">
                        Accept the {pendingCount} remaining{' '}
                        {pendingCount === 1 ? 'change' : 'changes'}? You can still review them before Apply.
                      </span>
                      <button
                        type="button"
                        disabled={acceptingAll}
                        onClick={() => setConfirmAcceptRemaining(false)}
                        className="rounded-full px-2.5 py-1 text-[11px] font-medium text-muted hover:bg-white disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={acceptingAll}
                        onClick={() => void handleAcceptRemaining()}
                        className="rounded-full bg-ink px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                      >
                        {acceptingAll ? 'Accepting…' : 'Confirm'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={pendingCount === 0 || acceptingAll || applying}
                      onClick={() => setConfirmAcceptRemaining(true)}
                      className="rounded-full border border-line bg-white px-4 py-2 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Accept remaining
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={pendingCount > 0 || applying || acceptingAll}
                    onClick={() => void handleApply()}
                    className="rounded-full bg-ink px-5 py-2 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {applying ? 'Applying…' : 'Apply'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
