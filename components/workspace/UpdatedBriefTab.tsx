'use client';

import { useMemo, useState } from 'react';
import type {
  BriefSnapshotRow,
  ChangeProposalRow,
  ChangeType,
  RequirementRow,
} from '@/lib/db/types';

interface UpdatedBriefTabProps {
  snapshots: BriefSnapshotRow[];
  proposals: ChangeProposalRow[];
}

interface DiffEntry {
  req: RequirementRow;
  beforeText: string | null;
  changeLabel: string;
  isNewScope: boolean;
  isOutOfScope: boolean;
  clientQuote: string | null;
}

const CHANGE_TYPE_LABELS: Record<ChangeType, string> = {
  clarification: 'Clarification',
  addition: 'New scope',
  modification: 'Modification',
  rejection: 'Rejection',
};

export function UpdatedBriefTab({
  snapshots,
  proposals,
}: UpdatedBriefTabProps) {
  const [showUnchanged, setShowUnchanged] = useState(false);

  const proposalById = useMemo(
    () => new Map(proposals.map((p) => [p.id, p])),
    [proposals]
  );

  const comparison = useMemo(() => {
    const afterSnapshots = snapshots.filter((s) =>
      s.label?.startsWith('after-round-')
    );
    const latestAfter = afterSnapshots[afterSnapshots.length - 1];
    if (!latestAfter) return null;

    const roundSuffix = latestAfter.label!.replace('after-round-', '');
    const matchingBefore =
      snapshots.find((s) => s.label === `before-round-${roundSuffix}`) ??
      snapshots.find((s) => s.label === 'initial') ??
      snapshots[0];

    const beforeReqs = matchingBefore?.content?.requirements ?? [];
    const afterReqs = latestAfter.content?.requirements ?? [];
    const beforeById = new Map(beforeReqs.map((r) => [r.id, r]));

    const changedActive: DiffEntry[] = [];
    const outOfScope: DiffEntry[] = [];
    const unchanged: RequirementRow[] = [];

    for (const afterReq of afterReqs) {
      const beforeReq = beforeById.get(afterReq.id);
      const originProposal = afterReq.origin_proposal_id
        ? proposalById.get(afterReq.origin_proposal_id)
        : undefined;

      const isOut =
        afterReq.scope_outcome === 'not_required' ||
        afterReq.scope_outcome === 'removed_by_client';

      const changed =
        !beforeReq ||
        beforeReq.description !== afterReq.description ||
        beforeReq.category !== afterReq.category ||
        beforeReq.scope_outcome !== afterReq.scope_outcome ||
        beforeReq.origin_proposal_id !== afterReq.origin_proposal_id;

      if (!changed && !isOut) {
        unchanged.push(afterReq);
        continue;
      }

      const changeLabel = afterReq.is_new_scope
        ? 'New scope'
        : originProposal
          ? CHANGE_TYPE_LABELS[originProposal.change_type]
          : !beforeReq
            ? 'New scope'
            : isOut
              ? afterReq.scope_outcome === 'removed_by_client'
                ? 'Rejection'
                : 'Not required'
              : 'Updated';

      const clientQuote =
        afterReq.evidence_source === 'client_response' && afterReq.evidence_quote
          ? afterReq.evidence_quote
          : originProposal?.supporting_quote ?? null;

      const entry: DiffEntry = {
        req: afterReq,
        beforeText: beforeReq ? beforeReq.description : null,
        changeLabel,
        isNewScope: afterReq.is_new_scope || !beforeReq,
        isOutOfScope: isOut,
        clientQuote,
      };

      if (isOut) {
        outOfScope.push(entry);
      } else {
        changedActive.push(entry);
      }
    }

    return {
      roundLabel: `Round ${roundSuffix}`,
      changedActive,
      outOfScope,
      unchanged,
    };
  }, [snapshots, proposalById]);

  if (!comparison) {
    return (
      <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-6 py-12 text-center">
        <p className="text-[13px] font-semibold text-ink">
          No updates applied yet
        </p>
        <p className="mt-1 text-[12px] text-muted">
          Reconcile and apply client answers to compare before and after changes.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-[13px] font-semibold text-ink">
            {comparison.roundLabel} changes
          </h3>
          <span className="rounded-full bg-tray px-2.5 py-0.5 text-[11px] font-medium text-muted">
            {comparison.changedActive.length + comparison.outOfScope.length} changed
          </span>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-muted">
          <input
            type="checkbox"
            checked={showUnchanged}
            onChange={(e) => setShowUnchanged(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-line accent-ink"
          />
          <span>Show unchanged ({comparison.unchanged.length})</span>
        </label>
      </div>

      {comparison.changedActive.length > 0 && (
        <section className="space-y-3">
          {comparison.changedActive.map((entry) => (
            <div
              key={entry.req.id}
              className="rounded-2xl border border-line bg-white p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-tray px-2 py-0.5 text-[11px] font-semibold text-ink">
                  {entry.req.req_key}
                </span>
                <span
                  className={
                    entry.isNewScope
                      ? 'rounded-full bg-[#e4f0e7] px-2.5 py-0.5 text-[11px] font-semibold text-[#37694b]'
                      : 'rounded-full border border-line bg-white px-2.5 py-0.5 text-[11px] font-medium text-muted'
                  }
                >
                  {entry.changeLabel}
                </span>
              </div>

              <div className="mt-3 space-y-1.5">
                {entry.beforeText && (
                  <p className="text-[12px] text-muted line-through">
                    {entry.beforeText}
                  </p>
                )}
                <p className="text-[13px] font-medium text-ink">
                  {entry.req.description}
                </p>
              </div>

              {entry.clientQuote && (
                <div className="mt-3 border-l-2 border-[#9abda4] py-0.5 pl-3 text-[11px] leading-relaxed text-ink">
                  From client answer: &ldquo;{entry.clientQuote}&rdquo;
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {comparison.outOfScope.length > 0 && (
        <section className="space-y-3">
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted">
            Out of scope
          </h4>
          {comparison.outOfScope.map((entry) => (
            <div
              key={entry.req.id}
              className="rounded-2xl border border-line bg-tray/40 p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-muted">
                  {entry.req.req_key}
                </span>
                <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[11px] font-medium text-muted">
                  {entry.req.scope_outcome === 'removed_by_client'
                    ? 'Removed by client'
                    : 'Not required'}
                </span>
              </div>

              <p className="mt-2.5 text-[13px] text-muted line-through">
                {entry.req.description}
              </p>

              {entry.clientQuote && (
                <div className="mt-2.5 border-l-2 border-[#d8d7d2] py-0.5 pl-3 text-[11px] leading-relaxed text-muted">
                  From client answer: &ldquo;{entry.clientQuote}&rdquo;
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {showUnchanged && comparison.unchanged.length > 0 && (
        <section className="space-y-2.5">
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted">
            Unchanged
          </h4>
          {comparison.unchanged.map((req) => (
            <div
              key={req.id}
              className="flex items-start gap-2.5 rounded-2xl border border-line bg-white px-4 py-3"
            >
              <span className="mt-0.5 rounded-full bg-tray px-2 py-0.5 text-[11px] font-semibold text-muted">
                {req.req_key}
              </span>
              <p className="text-[13px] text-ink">{req.description}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
