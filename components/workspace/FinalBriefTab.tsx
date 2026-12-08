'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Download,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import type {
  ApprovalEvent,
  ApprovalLogRow,
  ChangeProposalRow,
  FinalBriefContent,
  FinalBriefRow,
  FinalBriefStatus,
  QuestionRoundRow,
  VersionApprovalRow,
  VersionFeedbackRow,
} from '@/lib/db/types';
import { cn } from '@/lib/cn';

interface FinalBriefTabProps {
  projectId: string;
  projectName: string;
  questionRounds: QuestionRoundRow[];
  proposals: ChangeProposalRow[];
  finalBriefs: FinalBriefRow[];
  versionApprovals: VersionApprovalRow[];
  versionFeedback: VersionFeedbackRow[];
  approvalLogs: ApprovalLogRow[];
}

const STATUS_LABELS: Record<FinalBriefStatus, string> = {
  draft: 'Draft',
  shared: 'Shared',
  awaiting_client: 'Awaiting client',
  changes_requested: 'Changes requested',
  rejected: 'Rejected',
  final: 'Final',
  superseded: 'Superseded',
};

const EVENT_LABELS: Record<ApprovalEvent, string> = {
  version_created: 'Draft created',
  draft_shared: 'Shared with client',
  builder_approved: 'Builder approved',
  changes_requested: 'Client requested changes',
  rejected: 'Client rejected',
  client_approved: 'Client approved',
  finalised: 'Brief finalised',
  reopened: 'Brief reopened',
  superseded: 'Version superseded',
};

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function FinalBriefTab({
  projectId,
  projectName,
  questionRounds,
  proposals,
  finalBriefs,
  versionApprovals,
  versionFeedback,
  approvalLogs,
}: FinalBriefTabProps) {
  const router = useRouter();
  const [briefs, setBriefs] = useState<FinalBriefRow[]>(finalBriefs);
  const [selectedId, setSelectedId] = useState<string | null>(
    finalBriefs[0]?.id ?? null
  );
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [showShareNote, setShowShareNote] = useState(false);
  const [noteToClient, setNoteToClient] = useState('');
  const [approving, setApproving] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editDirty, setEditDirty] = useState(false);
  const [draftContent, setDraftContent] = useState<FinalBriefContent | null>(
    null
  );

  useEffect(() => {
    setBriefs(finalBriefs);
    setSelectedId((prev) => {
      if (finalBriefs.length === 0) return null;
      if (prev && finalBriefs.some((b) => b.id === prev)) return prev;
      return finalBriefs[0].id;
    });
  }, [finalBriefs]);

  const selectedBrief = useMemo(
    () => briefs.find((b) => b.id === selectedId) ?? briefs[0] ?? null,
    [briefs, selectedId]
  );

  useEffect(() => {
    if (selectedBrief) {
      setDraftContent(structuredClone(selectedBrief.content));
      setEditDirty(false);
      setShowShareNote(false);
      setConfirmReopen(false);
      setExportOpen(false);
    } else {
      setDraftContent(null);
    }
  }, [selectedBrief]);

  const hasAnsweredRound = questionRounds.some((r) => r.status === 'answered');
  const hasPendingProposals = proposals.some((p) => p.status === 'pending');
  const openRound = questionRounds.find(
    (r) => r.status === 'draft' || r.status === 'sent'
  );
  const approveBlockReason = hasPendingProposals
    ? 'Review and apply all pending change proposals before approving.'
    : openRound
      ? `Round ${openRound.round_no} is still ${openRound.status}. Finish or close it before approving.`
      : null;

  const selectedApprovals = useMemo(
    () =>
      selectedBrief
        ? versionApprovals.filter((a) => a.version_id === selectedBrief.id)
        : [],
    [versionApprovals, selectedBrief]
  );
  const builderApproved = selectedApprovals.some((a) => a.role === 'builder');
  const clientApproved = selectedApprovals.some((a) => a.role === 'client');

  const selectedFeedback = useMemo(
    () =>
      selectedBrief
        ? versionFeedback.filter((f) => f.version_id === selectedBrief.id)
        : [],
    [versionFeedback, selectedBrief]
  );

  async function handleCreateDraft() {
    setCreatingDraft(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/finalise-wording`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        brief?: FinalBriefRow;
        error?: string;
      };
      if (!res.ok || !data.brief) {
        if (res.status === 504) {
          throw new Error('The AI request timed out. Please try again.');
        }
        throw new Error(data.error ?? 'Unable to create draft brief.');
      }
      setBriefs((prev) => [
        data.brief!,
        ...prev.map((b) =>
          b.status !== 'superseded'
            ? { ...b, status: 'superseded' as const }
            : b
        ),
      ]);
      setSelectedId(data.brief.id);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create draft brief.'
      );
    } finally {
      setCreatingDraft(false);
    }
  }

  async function handleSaveInlineEdit() {
    if (!selectedBrief || !draftContent || selectedBrief.status !== 'draft') {
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/final/${selectedBrief.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: draftContent.title || projectName,
            summary: draftContent.summary ?? draftContent.overview,
            sections: draftContent.sections,
          }),
        }
      );
      const data = (await res.json()) as {
        brief?: FinalBriefRow;
        error?: string;
      };
      if (!res.ok || !data.brief) {
        throw new Error(data.error ?? 'Unable to save draft brief.');
      }
      setBriefs((prev) =>
        prev.map((b) => (b.id === data.brief!.id ? data.brief! : b))
      );
      setEditDirty(false);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save draft brief.'
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleShareDraft() {
    if (!selectedBrief) return;
    setSharing(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/final/${selectedBrief.id}/share`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            noteToClient: noteToClient.trim() || null,
          }),
        }
      );
      const data = (await res.json()) as {
        brief?: FinalBriefRow;
        error?: string;
      };
      if (!res.ok || !data.brief) {
        throw new Error(data.error ?? 'Unable to share draft.');
      }
      setBriefs((prev) =>
        prev.map((b) => (b.id === data.brief!.id ? data.brief! : b))
      );
      setShowShareNote(false);
      setNoteToClient('');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share draft.');
    } finally {
      setSharing(false);
    }
  }

  async function handleBuilderApprove() {
    if (!selectedBrief || approveBlockReason) return;
    setApproving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/final/${selectedBrief.id}/approve`,
        {
          method: 'POST',
        }
      );
      const data = (await res.json()) as {
        brief?: FinalBriefRow;
        error?: string;
      };
      if (!res.ok || !data.brief) {
        throw new Error(data.error ?? 'Unable to approve this brief.');
      }
      setBriefs((prev) =>
        prev.map((b) => (b.id === data.brief!.id ? data.brief! : b))
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to approve this brief.'
      );
    } finally {
      setApproving(false);
    }
  }

  async function handleReopen() {
    if (!selectedBrief) return;
    setReopening(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/final/${selectedBrief.id}/reopen`,
        {
          method: 'POST',
        }
      );
      const data = (await res.json()) as {
        brief?: FinalBriefRow;
        error?: string;
      };
      if (!res.ok || !data.brief) {
        throw new Error(data.error ?? 'Unable to reopen brief.');
      }
      setBriefs((prev) => [
        data.brief!,
        ...prev.map((b) =>
          b.id === selectedBrief.id
            ? { ...b, status: 'superseded' as const }
            : b
        ),
      ]);
      setSelectedId(data.brief.id);
      setConfirmReopen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reopen brief.');
    } finally {
      setReopening(false);
    }
  }

  if (!selectedBrief) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-6 py-12 text-center">
        <p className="text-[14px] font-semibold text-ink">No final brief draft yet</p>
        <p className="mt-1 max-w-[360px] text-[12px] text-muted">
          {hasAnsweredRound
            ? 'Generate a clean, structured final brief from your verified requirements.'
            : 'Available once at least one clarification round has been answered.'}
        </p>
        <button
          type="button"
          disabled={!hasAnsweredRound || creatingDraft}
          onClick={() => void handleCreateDraft()}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{creatingDraft ? 'Creating draft…' : 'Create draft'}</span>
        </button>
        {error && (
          <p className="mt-3 text-[12px] text-ink">{error}</p>
        )}
      </div>
    );
  }

  const isDraft = selectedBrief.status === 'draft';
  const isSuperseded = selectedBrief.status === 'superseded';
  const isFinal = selectedBrief.status === 'final';
  const content = draftContent ?? selectedBrief.content;

  return (
    <div className="space-y-5">
      {/* Version selector + two separate approval chips + export menu */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Brief version"
            value={selectedBrief.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink shadow-pill outline-none"
          >
            {briefs.map((b) => (
              <option key={b.id} value={b.id}>
                v{b.version} · {STATUS_LABELS[b.status]}
              </option>
            ))}
          </select>

          {isFinal && (
            <span className="rounded-full bg-[#e4f0e7] px-2.5 py-0.5 text-[11px] font-semibold text-[#37694b]">
              Final
            </span>
          )}

          {isSuperseded && (
            <span className="inline-flex items-center gap-1 rounded-full bg-tray px-2.5 py-0.5 text-[11px] font-medium text-muted">
              <Lock className="h-3 w-3" />
              View-only
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Two separate approval chips */}
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
              builderApproved
                ? 'bg-[#e4f0e7] text-[#37694b]'
                : 'bg-tray text-muted'
            )}
          >
            Builder {builderApproved ? '✓' : 'pending'}
          </span>
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
              clientApproved
                ? 'bg-[#e4f0e7] text-[#37694b]'
                : 'bg-tray text-muted'
            )}
          >
            Client {clientApproved ? '✓' : 'pending'}
          </span>

          <div className="relative">
            <button
              type="button"
              disabled={!isFinal}
              onClick={() => setExportOpen((o) => !o)}
              title={
                isFinal
                  ? 'Export final brief'
                  : 'Export is available once the brief is Final'
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>
            {exportOpen && isFinal && (
              <div className="absolute right-0 z-20 mt-1.5 w-40 rounded-2xl border border-line bg-white p-1.5 shadow-lg">
                <a
                  href={`/api/projects/${projectId}/final/export?format=md`}
                  onClick={() => setExportOpen(false)}
                  className="block rounded-xl px-3 py-2 text-[12px] font-medium text-ink hover:bg-tray"
                >
                  Markdown (.md)
                </a>
                <a
                  href={`/api/projects/${projectId}/final/export?format=pdf`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setExportOpen(false)}
                  className="block rounded-xl px-3 py-2 text-[12px] font-medium text-ink hover:bg-tray"
                >
                  PDF (Print)
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-line bg-tray px-4 py-2.5 text-[12px] text-ink">
          {error}
        </div>
      )}

      {/* Status-specific action bar */}
      {!isSuperseded && (
        <div className="rounded-2xl border border-line bg-tray/40 p-4">
          {selectedBrief.status === 'draft' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {editDirty && (
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => void handleSaveInlineEdit()}
                    className="rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                  >
                    {savingEdit ? 'Saving…' : 'Save changes'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={sharing || editDirty}
                  onClick={() => setShowShareNote((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Share with client</span>
                </button>
                <button
                  type="button"
                  disabled={!hasAnsweredRound || creatingDraft}
                  onClick={() => void handleCreateDraft()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {creatingDraft ? 'Creating draft…' : 'Create new draft'}
                  </span>
                </button>
              </div>
              {editDirty && (
                <p className="text-[11px] text-muted">
                  Save your edits before sharing this draft.
                </p>
              )}
              {showShareNote && (
                <div className="space-y-2.5 rounded-2xl border border-line bg-white p-3.5">
                  <label className="block text-[12px] font-medium text-ink">
                    Optional note to client
                  </label>
                  <textarea
                    rows={2}
                    value={noteToClient}
                    onChange={(e) => setNoteToClient(e.target.value)}
                    placeholder="Add context or highlight key updates for your client…"
                    className="w-full rounded-xl border border-line bg-tray/40 px-3 py-2 text-[12px] text-ink outline-none focus:border-ink"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={sharing}
                      onClick={() => void handleShareDraft()}
                      className="rounded-full bg-ink px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                    >
                      {sharing ? 'Sharing…' : 'Confirm share'}
                    </button>
                    <button
                      type="button"
                      disabled={sharing}
                      onClick={() => setShowShareNote(false)}
                      className="rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {selectedBrief.status === 'shared' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12px] text-muted">
                  Shared with client for review.
                </p>
                <button
                  type="button"
                  disabled={approving || Boolean(approveBlockReason)}
                  onClick={() => void handleBuilderApprove()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{approving ? 'Approving…' : 'Approve and send'}</span>
                </button>
              </div>
              {approveBlockReason && (
                <p className="text-[12px] text-[#796331]">
                  {approveBlockReason}
                </p>
              )}
            </div>
          )}

          {selectedBrief.status === 'awaiting_client' && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] font-medium text-ink">
                Waiting for client approval
              </p>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-muted">
                Read-only
              </span>
            </div>
          )}

          {(selectedBrief.status === 'changes_requested' ||
            selectedBrief.status === 'rejected') && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] font-medium text-ink">
                {selectedBrief.status === 'changes_requested'
                  ? 'Client requested changes on this version.'
                  : 'Client rejected this version.'}
              </p>
              <button
                type="button"
                disabled={!hasAnsweredRound || creatingDraft}
                onClick={() => void handleCreateDraft()}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {creatingDraft ? 'Creating draft…' : 'Create new draft'}
                </span>
              </button>
            </div>
          )}

          {selectedBrief.status === 'final' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] font-medium text-ink">
                Both builder and client approved v{selectedBrief.version}.
              </p>
              {!confirmReopen ? (
                <button
                  type="button"
                  onClick={() => setConfirmReopen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reopen</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-muted">
                    Reopen as new draft?
                  </span>
                  <button
                    type="button"
                    disabled={reopening}
                    onClick={() => void handleReopen()}
                    className="rounded-full bg-ink px-3.5 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                  >
                    {reopening ? 'Reopening…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    disabled={reopening}
                    onClick={() => setConfirmReopen(false)}
                    className="rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-medium text-ink"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Client feedback panel */}
      {selectedFeedback.length > 0 && (
        <section className="space-y-2.5 rounded-2xl border border-line bg-white p-4">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-ink">
            <MessageSquare className="h-3.5 w-3.5 text-muted" />
            <span>Client feedback</span>
          </div>
          <div className="space-y-2">
            {selectedFeedback.map((fb) => (
              <div
                key={fb.id}
                className="rounded-xl border border-line bg-tray/40 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                  <span className="font-medium text-ink">
                    {fb.author_name || 'Client'} ·{' '}
                    {fb.kind === 'changes_requested'
                      ? 'Changes requested'
                      : fb.kind === 'rejected'
                        ? 'Rejected'
                        : 'Comment'}
                  </span>
                  <span>{formatTimestamp(fb.created_at)}</span>
                </div>
                {fb.comment && (
                  <p className="mt-1 text-[12px] leading-relaxed text-ink">
                    {fb.comment}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Document sections */}
      <article className="space-y-5 rounded-2xl border border-line bg-white p-5">
        <div className="space-y-2 border-b border-line pb-4">
          {isDraft && !isSuperseded ? (
            <>
              <input
                type="text"
                aria-label="Brief title"
                value={content.title ?? projectName}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftContent((prev) =>
                    prev ? { ...prev, title: val } : prev
                  );
                  setEditDirty(true);
                }}
                className="w-full rounded-xl border border-line bg-tray/30 px-3 py-1.5 font-display text-[18px] font-semibold text-ink outline-none focus:border-ink"
              />
              <textarea
                rows={2}
                aria-label="Brief summary"
                value={content.summary ?? content.overview ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftContent((prev) =>
                    prev ? { ...prev, summary: val, overview: val } : prev
                  );
                  setEditDirty(true);
                }}
                className="w-full rounded-xl border border-line bg-tray/30 px-3 py-2 text-[13px] leading-relaxed text-ink outline-none focus:border-ink"
              />
            </>
          ) : (
            <>
              <h2 className="font-display text-[18px] font-semibold text-ink">
                {content.title ?? projectName}
              </h2>
              {(content.summary ?? content.overview) && (
                <p className="text-[13px] leading-relaxed text-muted">
                  {content.summary ?? content.overview}
                </p>
              )}
            </>
          )}
        </div>

        {(content.sections ?? []).map((section, sIdx) => {
          const heading = section.heading ?? section.title ?? 'Section';
          return (
            <section key={`${heading}-${sIdx}`} className="space-y-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted">
                {heading}
              </h3>
              <ul className="space-y-2">
                {section.items.map((item, iIdx) => {
                  const keys =
                    item.requirement_ids?.join(', ') || item.req_key || '';
                  return (
                    <li
                      key={`${sIdx}-${iIdx}`}
                      className="flex items-start justify-between gap-3 rounded-xl border border-line/70 bg-tray/25 px-3.5 py-2.5"
                    >
                      {isDraft && !isSuperseded ? (
                        <textarea
                          rows={2}
                          aria-label={`${heading} item ${iIdx + 1}`}
                          value={item.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftContent((prev) => {
                              if (!prev) return prev;
                              const nextSections = prev.sections.map(
                                (sec, si) =>
                                  si !== sIdx
                                    ? sec
                                    : {
                                        ...sec,
                                        items: sec.items.map((it, ii) =>
                                          ii !== iIdx ? it : { ...it, text: val }
                                        ),
                                      }
                              );
                              return { ...prev, sections: nextSections };
                            });
                            setEditDirty(true);
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13px] leading-relaxed text-ink outline-none focus:border-ink"
                        />
                      ) : (
                        <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-ink">
                          {item.text}
                        </p>
                      )}
                      {keys && (
                        <span className="shrink-0 pt-0.5 text-[11px] font-medium text-muted">
                          {keys}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </article>

      {/* Approval history timeline */}
      {approvalLogs.length > 0 && (
        <section className="space-y-2.5 rounded-2xl border border-line bg-white p-4">
          <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted">
            Approval history
          </h3>
          <ol className="space-y-1.5">
            {approvalLogs.map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-3 text-[12px]"
              >
                <span className="text-ink">
                  {EVENT_LABELS[log.event] ?? log.event}{' '}
                  <span className="text-muted">· {log.actor}</span>
                </span>
                <span className="text-[11px] text-muted">
                  {formatTimestamp(log.created_at)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
