'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Lock, PanelRightOpen, Send } from 'lucide-react';
import type { AnswerType, ProjectStatus } from '@/lib/db/types';
import { cn } from '@/lib/cn';
import { PortalProgressRail } from '@/components/portal/PortalProgressRail';

export interface PublicQuestionDTO {
  id: string;
  text: string;
  context: string | null;
  answer_type: AnswerType;
  options: string[];
  is_required: boolean;
}

export interface PublicRoundDTO {
  id: string;
  round_no: number;
  questions: PublicQuestionDTO[];
}

export interface PublicAnsweredRoundDTO {
  round_no: number;
  answered_at: string | null;
  items: Array<{
    question: string;
    answerText: string | null;
    selectedOptions: string[];
    referenceUrls: string[];
  }>;
  extraNote: string | null;
}

export interface PublicBriefDTO {
  version: number;
  status: string;
  noteToClient: string | null;
  title: string;
  summary: string | null;
  sections: Array<{
    heading: string;
    items: Array<{ text: string }>;
  }>;
}

interface ClientPortalViewProps {
  token: string;
  projectName: string;
  projectOverview: string | null;
  projectStatus: ProjectStatus;
  sentRound: PublicRoundDTO | null;
  latestAnsweredRound: PublicAnsweredRoundDTO | null;
  activeItems: string[];
  outOfScopeItems: string[];
  brief: PublicBriefDTO | null;
}

const PROGRESS_STORAGE_KEY = 'briefready.portal.progress.open';

const STATUS_BADGE: Record<ProjectStatus, string> = {
  draft: 'In progress',
  clarifying: 'Awaiting answers',
  reconciling: 'Reviewing your answers',
  updated: 'Brief updated',
  finalised: 'Finalised',
};

function normalizeSectionHeading(heading: string): string {
  const lower = heading.trim().toLowerCase();
  if (lower === 'out of scope' || lower === 'out-of-scope') {
    return 'Not included';
  }
  return heading;
}

function isNotIncludedHeading(heading: string): boolean {
  const lower = heading.trim().toLowerCase();
  return lower === 'out of scope' || lower === 'out-of-scope' || lower === 'not included';
}

function getSignOffColumns(
  projectStatus: ProjectStatus,
  brief: PublicBriefDTO | null,
  hasSentRound: boolean,
  submitted: boolean
): {
  builderApproved: boolean;
  builderLabel: string;
  clientApproved: boolean;
  clientLabel: string;
} {
  if (brief) {
    if (brief.status === 'final' || projectStatus === 'finalised') {
      return {
        builderApproved: true,
        builderLabel: 'Approved',
        clientApproved: true,
        clientLabel: 'Approved',
      };
    }
    if (brief.status === 'awaiting_client') {
      return {
        builderApproved: true,
        builderLabel: 'Approved',
        clientApproved: false,
        clientLabel: 'Awaiting your approval',
      };
    }
    if (brief.status === 'changes_requested') {
      return {
        builderApproved: true,
        builderLabel: 'Shared',
        clientApproved: false,
        clientLabel: 'Changes requested',
      };
    }
    if (brief.status === 'rejected') {
      return {
        builderApproved: true,
        builderLabel: 'Shared',
        clientApproved: false,
        clientLabel: 'Rejected',
      };
    }
    return {
      builderApproved: false,
      builderLabel: 'Draft shared',
      clientApproved: false,
      clientLabel: 'Feedback open',
    };
  }

  if (hasSentRound && !submitted) {
    return {
      builderApproved: false,
      builderLabel: 'Questions sent',
      clientApproved: false,
      clientLabel: 'Awaiting your answers',
    };
  }

  if (submitted || projectStatus === 'reconciling') {
    return {
      builderApproved: false,
      builderLabel: 'Reviewing your answers',
      clientApproved: false,
      clientLabel: 'Answers submitted',
    };
  }

  return {
    builderApproved: false,
    builderLabel: 'Preparing brief',
    clientApproved: false,
    clientLabel: 'No action needed',
  };
}

export function ClientPortalView({
  token,
  projectName,
  projectOverview,
  projectStatus,
  sentRound,
  latestAnsweredRound,
  activeItems,
  outOfScopeItems,
  brief,
}: ClientPortalViewProps) {
  const router = useRouter();
  const baseId = useId();

  const [answers, setAnswers] = useState<
    Record<string, { answerText: string; selectedOptions: string[]; urlsText: string }>
  >({});
  const [extraNote, setExtraNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [briefAction, setBriefAction] = useState<
    'approve' | 'request_changes' | 'reject' | null
  >(null);
  const [clientName, setClientName] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [briefBusy, setBriefBusy] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [briefResultMessage, setBriefResultMessage] = useState<string | null>(null);
  const [briefStatusOverride, setBriefStatusOverride] = useState<string | null>(null);

  // Default to closed on SSR to avoid hydration mismatch, then read localStorage after mount.
  const [railOpen, setRailOpen] = useState(false);

  useEffect(() => {
    const isDesktop = window.matchMedia('(min-width: 900px)').matches;
    if (!isDesktop) {
      setRailOpen(false);
      return;
    }
    try {
      const stored = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
      setRailOpen(stored !== 'false');
    } catch {
      setRailOpen(true);
    }
  }, []);

  function setRailWithPersist(next: boolean) {
    setRailOpen(next);
    try {
      if (window.matchMedia('(min-width: 900px)').matches) {
        window.localStorage.setItem(PROGRESS_STORAGE_KEY, String(next));
      }
    } catch {
      // Ignore storage errors
    }
  }

  function getAnswer(qId: string) {
    return answers[qId] ?? { answerText: '', selectedOptions: [], urlsText: '' };
  }

  function updateAnswer(
    qId: string,
    patch: Partial<{ answerText: string; selectedOptions: string[]; urlsText: string }>
  ) {
    setAnswers((prev) => ({
      ...prev,
      [qId]: { ...getAnswer(qId), ...patch },
    }));
  }

  function toggleMultiOption(qId: string, option: string) {
    const current = getAnswer(qId).selectedOptions;
    const next = current.includes(option)
      ? current.filter((o) => o !== option)
      : [...current, option];
    updateAnswer(qId, { selectedOptions: next });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!sentRound || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const payloadAnswers = sentRound.questions.map((q) => {
        const entry = getAnswer(q.id);
        const referenceUrls = entry.urlsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          questionId: q.id,
          answerText: entry.answerText.trim() || null,
          selectedOptions: entry.selectedOptions,
          referenceUrls,
        };
      });

      const res = await fetch(`/api/public/links/${encodeURIComponent(token)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roundId: sentRound.id,
          answers: payloadAnswers,
          extraNote: extraNote.trim() || null,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Unable to submit your answers.');
      }

      setSubmitted(true);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit your answers.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  const effectiveBrief = brief
    ? { ...brief, status: briefStatusOverride ?? brief.status }
    : null;

  async function handleApproveBrief(e: FormEvent) {
    e.preventDefault();
    if (!effectiveBrief || briefBusy) return;
    if (!clientName.trim()) {
      setBriefError('Please enter your name to approve.');
      return;
    }
    setBriefBusy(true);
    setBriefError(null);
    try {
      const res = await fetch(
        `/api/public/briefs/${encodeURIComponent(token)}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approverName: clientName.trim() }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? 'Unable to approve the brief.');
      }
      setBriefStatusOverride(data.status ?? 'final');
      setBriefAction(null);
      setBriefResultMessage(
        data.status === 'final'
          ? 'Brief approved and finalised. Thank you!'
          : 'Your approval has been recorded.'
      );
      router.refresh();
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Unable to approve the brief.'
      );
    } finally {
      setBriefBusy(false);
    }
  }

  async function handleRequestChanges(e: FormEvent) {
    e.preventDefault();
    if (!effectiveBrief || briefBusy) return;
    if (!feedbackText.trim()) {
      setBriefError('Please describe the changes you would like.');
      return;
    }
    setBriefBusy(true);
    setBriefError(null);
    try {
      const res = await fetch(
        `/api/public/briefs/${encodeURIComponent(token)}/request-changes`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            comment: feedbackText.trim(),
            authorName: clientName.trim() || null,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? 'Unable to submit your change request.');
      }
      setBriefStatusOverride(data.status ?? effectiveBrief.status);
      setBriefAction(null);
      setFeedbackText('');
      setBriefResultMessage('Your feedback has been sent to the builder.');
      router.refresh();
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Unable to submit your change request.'
      );
    } finally {
      setBriefBusy(false);
    }
  }

  async function handleRejectBrief(e: FormEvent) {
    e.preventDefault();
    if (!effectiveBrief || briefBusy) return;
    setBriefBusy(true);
    setBriefError(null);
    try {
      const res = await fetch(
        `/api/public/briefs/${encodeURIComponent(token)}/reject`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reason: feedbackText.trim() || null,
            authorName: clientName.trim() || null,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? 'Unable to reject the brief.');
      }
      setBriefStatusOverride(data.status ?? 'rejected');
      setBriefAction(null);
      setFeedbackText('');
      setBriefResultMessage('Brief rejected. The builder has been notified.');
      router.refresh();
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Unable to reject the brief.'
      );
    } finally {
      setBriefBusy(false);
    }
  }

  const signOff = getSignOffColumns(
    projectStatus,
    effectiveBrief,
    Boolean(sentRound),
    submitted
  );

  const topRightLabel = effectiveBrief
    ? `${STATUS_BADGE[projectStatus]}, v${effectiveBrief.version}`
    : sentRound && !submitted
      ? `Round ${sentRound.round_no}`
      : STATUS_BADGE[projectStatus];

  const mainTitle = effectiveBrief?.title || projectName;
  const summaryText = effectiveBrief ? effectiveBrief.summary : projectOverview;

  const fallbackSections: Array<{ heading: string; items: Array<{ text: string }> }> = [];
  if (!effectiveBrief) {
    if (activeItems.length > 0) {
      fallbackSections.push({
        heading: 'Scope',
        items: activeItems.map((text) => ({ text })),
      });
    }
    if (outOfScopeItems.length > 0) {
      fallbackSections.push({
        heading: 'Not included',
        items: outOfScopeItems.map((text) => ({ text })),
      });
    }
  }

  const briefSections = effectiveBrief ? effectiveBrief.sections : fallbackSections;

  return (
    <div
      className={cn(
        'portal-page-fade portal-shell grid min-h-dvh w-full bg-[#F1F4F1] font-bricolage text-[#16263A] selection:bg-[#2B3FD6]/15 selection:text-[#16263A]',
        railOpen && 'portal-shell-open'
      )}
    >
      <style>{`
        @keyframes portal-page-fade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .portal-page-fade {
          animation: portal-page-fade 220ms ease-out;
        }
        .portal-shell {
          grid-template-columns: minmax(0, 1fr);
        }
        @media (min-width: 900px) {
          .portal-shell {
            grid-template-columns: minmax(0, 1fr) 0px;
            transition: grid-template-columns 200ms ease-out;
          }
          .portal-shell-open {
            grid-template-columns: minmax(0, 1fr) 320px;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .portal-page-fade { animation: none !important; }
          .portal-shell { transition: none !important; }
        }
      `}</style>

      {!railOpen && (
        <button
          type="button"
          onClick={() => setRailWithPersist(true)}
          aria-label="Open project progress"
          aria-expanded={railOpen}
          className="fixed right-6 top-6 z-30 grid h-7 w-7 place-items-center rounded-full border border-[#C5CEC8] bg-[#F1F4F1] text-[#16263A] transition-colors duration-200 ease-out hover:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
        >
          <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}

      {/* Main column (1fr) */}
      <main className="min-w-0 w-full">
        {/* 1. Centered document column & sheet */}
        <div className="w-full min-[900px]:px-6 min-[900px]:pt-16 min-[900px]:pb-24">
          <div className="mx-auto w-full max-w-[780px] bg-[#F8FAF8] px-6 py-8 min-[900px]:rounded-[4px] min-[900px]:border min-[900px]:border-[#C5CEC8] min-[900px]:p-[clamp(24px,5vw,64px)]">
            {/* 2. Title */}
            <div>
              <h1 className="font-bricolage text-[34px] font-semibold leading-[1.14] tracking-[-0.025em] text-[#16263A]">
                {mainTitle}
              </h1>
              {effectiveBrief && effectiveBrief.title !== projectName && (
                <p className="mt-1.5 text-[13px] text-[#5B6B7A]">{projectName}</p>
              )}
            </div>

          {/* 3. Sign-off block */}
          <section
            aria-label="Approval status"
            className="mt-7 grid grid-cols-2 gap-6"
          >
            <div className="border-t border-[#16263A] pt-2.5">
              <p className="text-[13px] font-medium text-[#5B6B7A]">Builder</p>
              <p className="mt-1 flex items-center gap-1.5 text-[14px] font-semibold text-[#16263A]">
                {signOff.builderApproved && (
                  <Check
                    className="h-4 w-4 shrink-0 text-[#2B3FD6] stroke-[2.2]"
                    aria-hidden="true"
                  />
                )}
                <span>{signOff.builderLabel}</span>
              </p>
            </div>

            <div className="border-t border-[#16263A] pt-2.5">
              <p className="text-[13px] font-medium text-[#5B6B7A]">You</p>
              <p className="mt-1 flex items-center gap-1.5 text-[14px] font-semibold text-[#16263A]">
                {signOff.clientApproved && (
                  <Check
                    className="h-4 w-4 shrink-0 text-[#2B3FD6] stroke-[2.2]"
                    aria-hidden="true"
                  />
                )}
                <span>{signOff.clientLabel}</span>
              </p>
            </div>
          </section>

          {/* Submitted confirmation */}
          {submitted && sentRound ? (
            <section className="mt-8 border-t border-[#C5CEC8] pt-6">
              <h2 className="text-[18px] font-semibold text-[#16263A]">
                Thank you, your answers have been sent
              </h2>
              <p className="mt-1.5 font-literata text-[15.5px] leading-[1.6] text-[#5B6B7A]">
                The builder is reviewing your responses and updating the project brief.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  router.refresh();
                }}
                className="mt-5 rounded-[4px] border border-[#16263A] px-4 py-2 text-[13px] font-medium text-[#16263A] transition-colors hover:bg-[#16263A] hover:text-[#F1F4F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
              >
                View project status
              </button>
            </section>
          ) : sentRound ? (
            /* Active clarification questionnaire */
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-8 space-y-6">
              {sentRound.questions.map((q, idx) => {
                const entry = getAnswer(q.id);
                const answerId = `${baseId}-q-${q.id}-answer`;
                const urlsId = `${baseId}-q-${q.id}-urls`;

                return (
                  <div
                    key={q.id}
                    className="border-t border-[#C5CEC8] pt-5"
                  >
                    <div className="flex items-baseline justify-between gap-4">
                      <h2 className="text-[15px] font-semibold leading-snug text-[#16263A]">
                        <span className="mr-2 tabular-nums text-[#5B6B7A]">
                          {idx + 1}.
                        </span>
                        {q.text}
                      </h2>
                      <span className="shrink-0 text-[12px] text-[#5B6B7A]">
                        {q.is_required ? 'Required' : 'Optional'}
                      </span>
                    </div>

                    {q.context && (
                      <p className="mt-1.5 font-literata text-[14px] leading-relaxed text-[#5B6B7A]">
                        {q.context}
                      </p>
                    )}

                    <div className="mt-4 space-y-3">
                      {q.answer_type === 'single_choice' && q.options.length > 0 && (
                        <div className="space-y-2">
                          {q.options.map((opt) => {
                            const checked = entry.selectedOptions[0] === opt;
                            return (
                              <label
                                key={opt}
                                className={cn(
                                  'flex cursor-pointer items-center gap-2.5 rounded-[4px] border px-3.5 py-2.5 text-[14px] transition-colors',
                                  checked
                                    ? 'border-[#16263A] font-medium text-[#16263A]'
                                    : 'border-[#C5CEC8] text-[#16263A] hover:border-[#16263A]'
                                )}
                              >
                                <input
                                  type="radio"
                                  name={`q-${q.id}`}
                                  checked={checked}
                                  onChange={() =>
                                    updateAnswer(q.id, { selectedOptions: [opt] })
                                  }
                                  className="h-4 w-4 accent-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {q.answer_type === 'multi_choice' && q.options.length > 0 && (
                        <div className="space-y-2">
                          {q.options.map((opt) => {
                            const checked = entry.selectedOptions.includes(opt);
                            return (
                              <label
                                key={opt}
                                className={cn(
                                  'flex cursor-pointer items-center gap-2.5 rounded-[4px] border px-3.5 py-2.5 text-[14px] transition-colors',
                                  checked
                                    ? 'border-[#16263A] font-medium text-[#16263A]'
                                    : 'border-[#C5CEC8] text-[#16263A] hover:border-[#16263A]'
                                )}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleMultiOption(q.id, opt)}
                                  className="h-4 w-4 accent-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor={answerId}
                          className="mb-1 block text-[12px] font-medium text-[#5B6B7A]"
                        >
                          {q.answer_type === 'text' ? 'Your answer' : 'Additional details (optional)'}
                        </label>
                        <textarea
                          id={answerId}
                          rows={q.answer_type === 'text' ? 3 : 2}
                          value={entry.answerText}
                          onChange={(e) =>
                            updateAnswer(q.id, { answerText: e.target.value })
                          }
                          placeholder={
                            q.answer_type === 'text'
                              ? 'Type your answer…'
                              : 'Optional details or notes…'
                          }
                          className="w-full rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2.5 font-literata text-[14.5px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={urlsId}
                          className="mb-1 block text-[12px] font-medium text-[#5B6B7A]"
                        >
                          Reference links (optional)
                        </label>
                        <input
                          id={urlsId}
                          type="text"
                          value={entry.urlsText}
                          onChange={(e) =>
                            updateAnswer(q.id, { urlsText: e.target.value })
                          }
                          placeholder="https://example.com"
                          className="w-full rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2 text-[13px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="border-t border-[#C5CEC8] pt-5">
                <label
                  htmlFor={`${baseId}-extra-note`}
                  className="block text-[14px] font-semibold text-[#16263A]"
                >
                  Anything else you&apos;d like to add?
                </label>
                <p className="mt-1 text-[13px] text-[#5B6B7A]">
                  Optional notes, new requirements, or changes you have in mind.
                </p>
                <textarea
                  id={`${baseId}-extra-note`}
                  rows={3}
                  value={extraNote}
                  onChange={(e) => setExtraNote(e.target.value)}
                  placeholder="Share any additional context…"
                  className="mt-3 w-full rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2.5 font-literata text-[14.5px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-center gap-2 border-l-2 border-[#16263A] pl-3 text-[13px] font-medium text-[#16263A]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#16263A]" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end border-t border-[#C5CEC8] pt-5">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-[4px] bg-[#16263A] px-5 py-2.5 text-[13px] font-semibold text-[#F1F4F1] transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{submitting ? 'Submitting…' : 'Submit answers'}</span>
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* 4. Summary paragraph */}
              {summaryText && (
                <p className="mt-7 w-full max-w-[65ch] font-literata text-[16.5px] leading-[1.68] text-[#16263A]">
                  {summaryText}
                </p>
              )}

              {/* Builder note if present */}
              {effectiveBrief?.noteToClient && (
                <div className="mt-5 w-full max-w-[65ch] border-l-2 border-[#16263A] pl-3.5 font-literata text-[14.5px] leading-[1.6] text-[#16263A]">
                  <span className="font-bricolage text-[13px] font-medium text-[#5B6B7A]">
                    Note from builder:{' '}
                  </span>
                  {effectiveBrief.noteToClient}
                </div>
              )}

              {/* 5. Brief sections as definition list */}
              {briefSections.length > 0 && (
                <dl className="mt-8 border-t border-[#C5CEC8]">
                  {briefSections.map((section) => {
                    const label = normalizeSectionHeading(section.heading);
                    const mutedItems = isNotIncludedHeading(section.heading);

                    return (
                      <div
                        key={section.heading}
                        className="grid grid-cols-1 gap-y-2 border-b border-[#C5CEC8] py-8 sm:grid-cols-[132px_1fr] sm:gap-x-6"
                      >
                        <dt className="font-bricolage text-[13px] font-semibold text-[#16263A]">
                          {label}
                        </dt>
                        <dd className="min-w-0">
                          <ul className="space-y-2">
                            {section.items.map((item, idx) => (
                              <li
                                key={idx}
                                className={cn(
                                  'font-literata text-[15px] leading-[1.6]',
                                  mutedItems ? 'text-[#5B6B7A]' : 'text-[#16263A]'
                                )}
                              >
                                {item.text}
                              </li>
                            ))}
                          </ul>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              )}

              {briefResultMessage && (
                <div
                  role="status"
                  className="mt-6 flex items-center gap-2 border-l-2 border-[#2B3FD6] pl-3.5 text-[13px] font-medium text-[#16263A]"
                >
                  <Check className="h-4 w-4 shrink-0 text-[#2B3FD6]" aria-hidden="true" />
                  <span>{briefResultMessage}</span>
                </div>
              )}

              {/* Interactive approval actions when awaiting client */}
              {effectiveBrief?.status === 'awaiting_client' && (
                <section
                  aria-label="Brief decision"
                  className="mt-6 space-y-4 border-t border-[#16263A] pt-5"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={briefBusy}
                      aria-pressed={briefAction === 'approve'}
                      onClick={() => {
                        setBriefAction('approve');
                        setBriefError(null);
                      }}
                      className={cn(
                        'rounded-[4px] px-4 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6] disabled:opacity-50',
                        briefAction === 'approve'
                          ? 'bg-[#2B3FD6] text-[#F1F4F1]'
                          : 'bg-[#16263A] text-[#F1F4F1] hover:opacity-90'
                      )}
                    >
                      Approve brief
                    </button>
                    <button
                      type="button"
                      disabled={briefBusy}
                      aria-pressed={briefAction === 'request_changes'}
                      onClick={() => {
                        setBriefAction('request_changes');
                        setFeedbackText('');
                        setBriefError(null);
                      }}
                      className={cn(
                        'rounded-[4px] border px-4 py-2 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6] disabled:opacity-50',
                        briefAction === 'request_changes'
                          ? 'border-[#16263A] bg-[#16263A]/5 text-[#16263A]'
                          : 'border-[#C5CEC8] text-[#16263A] hover:border-[#16263A]'
                      )}
                    >
                      Suggest changes
                    </button>
                    <button
                      type="button"
                      disabled={briefBusy}
                      aria-pressed={briefAction === 'reject'}
                      onClick={() => {
                        setBriefAction('reject');
                        setFeedbackText('');
                        setBriefError(null);
                      }}
                      className={cn(
                        'rounded-[4px] border px-4 py-2 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6] disabled:opacity-50',
                        briefAction === 'reject'
                          ? 'border-[#16263A] bg-[#16263A]/5 text-[#16263A]'
                          : 'border-[#C5CEC8] text-[#5B6B7A] hover:border-[#16263A] hover:text-[#16263A]'
                      )}
                    >
                      Reject
                    </button>
                  </div>

                  {briefAction === 'approve' && (
                    <form
                      onSubmit={(e) => void handleApproveBrief(e)}
                      className="space-y-3 border-t border-[#C5CEC8] pt-4"
                    >
                      <label
                        htmlFor={`${baseId}-approve-name`}
                        className="block text-[13px] font-medium text-[#16263A]"
                      >
                        Your full name to confirm approval
                      </label>
                      <input
                        id={`${baseId}-approve-name`}
                        type="text"
                        required
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="e.g. Asha Mehta"
                        className="w-full max-w-[360px] rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2 text-[14px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                      />
                      {briefError && (
                        <p role="alert" className="text-[13px] font-medium text-[#16263A]">
                          {briefError}
                        </p>
                      )}
                      <div className="flex items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={briefBusy || !clientName.trim()}
                          className="rounded-[4px] bg-[#2B3FD6] px-4 py-2 text-[13px] font-semibold text-[#F1F4F1] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        >
                          {briefBusy ? 'Approving…' : 'Confirm approval'}
                        </button>
                        <button
                          type="button"
                          disabled={briefBusy}
                          onClick={() => setBriefAction(null)}
                          className="rounded-[4px] border border-[#C5CEC8] px-3.5 py-2 text-[13px] font-medium text-[#5B6B7A] hover:border-[#16263A] hover:text-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {briefAction === 'request_changes' && (
                    <form
                      onSubmit={(e) => void handleRequestChanges(e)}
                      className="space-y-3 border-t border-[#C5CEC8] pt-4"
                    >
                      <label
                        htmlFor={`${baseId}-changes-text`}
                        className="block text-[13px] font-medium text-[#16263A]"
                      >
                        What changes would you like?
                      </label>
                      <textarea
                        id={`${baseId}-changes-text`}
                        required
                        rows={3}
                        value={feedbackText}
                        onChange={(e) => setFeedbackText(e.target.value)}
                        placeholder="Describe the updates needed…"
                        className="w-full rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2 font-literata text-[14.5px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                      />
                      <div>
                        <label
                          htmlFor={`${baseId}-changes-name`}
                          className="mb-1 block text-[12px] font-medium text-[#5B6B7A]"
                        >
                          Your name (optional)
                        </label>
                        <input
                          id={`${baseId}-changes-name`}
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Your name (optional)"
                          className="w-full max-w-[360px] rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2 text-[13px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        />
                      </div>
                      {briefError && (
                        <p role="alert" className="text-[13px] font-medium text-[#16263A]">
                          {briefError}
                        </p>
                      )}
                      <div className="flex items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={briefBusy || !feedbackText.trim()}
                          className="rounded-[4px] bg-[#16263A] px-4 py-2 text-[13px] font-semibold text-[#F1F4F1] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        >
                          {briefBusy ? 'Sending…' : 'Send change request'}
                        </button>
                        <button
                          type="button"
                          disabled={briefBusy}
                          onClick={() => setBriefAction(null)}
                          className="rounded-[4px] border border-[#C5CEC8] px-3.5 py-2 text-[13px] font-medium text-[#5B6B7A] hover:border-[#16263A] hover:text-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {briefAction === 'reject' && (
                    <form
                      onSubmit={(e) => void handleRejectBrief(e)}
                      className="space-y-3 border-t border-[#C5CEC8] pt-4"
                    >
                      <label
                        htmlFor={`${baseId}-reject-reason`}
                        className="block text-[13px] font-medium text-[#16263A]"
                      >
                        Reason for rejecting (optional)
                      </label>
                      <textarea
                        id={`${baseId}-reject-reason`}
                        rows={2}
                        value={feedbackText}
                        onChange={(e) => setFeedbackText(e.target.value)}
                        placeholder="Share why you are rejecting this version…"
                        className="w-full rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2 font-literata text-[14.5px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                      />
                      <div>
                        <label
                          htmlFor={`${baseId}-reject-name`}
                          className="mb-1 block text-[12px] font-medium text-[#5B6B7A]"
                        >
                          Your name (optional)
                        </label>
                        <input
                          id={`${baseId}-reject-name`}
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Your name (optional)"
                          className="w-full max-w-[360px] rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2 text-[13px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        />
                      </div>
                      {briefError && (
                        <p role="alert" className="text-[13px] font-medium text-[#16263A]">
                          {briefError}
                        </p>
                      )}
                      <div className="flex items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={briefBusy}
                          className="rounded-[4px] bg-[#16263A] px-4 py-2 text-[13px] font-semibold text-[#F1F4F1] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        >
                          {briefBusy ? 'Submitting…' : 'Confirm reject'}
                        </button>
                        <button
                          type="button"
                          disabled={briefBusy}
                          onClick={() => setBriefAction(null)}
                          className="rounded-[4px] border border-[#C5CEC8] px-3.5 py-2 text-[13px] font-medium text-[#5B6B7A] hover:border-[#16263A] hover:text-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              )}

              {/* Shared draft feedback form */}
              {effectiveBrief?.status === 'shared' && (
                <section
                  aria-label="Draft feedback"
                  className="mt-6 border-t border-[#16263A] pt-5"
                >
                  <form
                    onSubmit={(e) => void handleRequestChanges(e)}
                    className="space-y-3"
                  >
                    <label
                      htmlFor={`${baseId}-shared-feedback`}
                      className="block text-[13px] font-medium text-[#16263A]"
                    >
                      Suggest changes or leave feedback on this draft
                    </label>
                    <textarea
                      id={`${baseId}-shared-feedback`}
                      rows={2}
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Share feedback with the builder…"
                      className="w-full rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2 font-literata text-[14.5px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        aria-label="Your name (optional)"
                        type="text"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Your name (optional)"
                        className="min-w-[180px] flex-1 rounded-[4px] border border-[#C5CEC8] bg-transparent px-3.5 py-2 text-[13px] text-[#16263A] placeholder:text-[#5B6B7A] focus-visible:border-[#16263A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                      />
                      <button
                        type="submit"
                        disabled={briefBusy || !feedbackText.trim()}
                        className="rounded-[4px] bg-[#16263A] px-4 py-2 text-[13px] font-semibold text-[#F1F4F1] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3FD6]"
                      >
                        {briefBusy ? 'Sending…' : 'Send feedback'}
                      </button>
                    </div>
                    {briefError && (
                      <p role="alert" className="text-[13px] font-medium text-[#16263A]">
                        {briefError}
                      </p>
                    )}
                  </form>
                </section>
              )}

              {/* 6. Your answers (read-only) */}
              {latestAnsweredRound && latestAnsweredRound.items.length > 0 && (
                <section aria-label="Your answers" className="mt-10">
                  <div className="flex items-center justify-between gap-4 border-t border-[#16263A] pt-3">
                    <h2 className="text-[15px] font-semibold text-[#16263A]">
                      Your answers
                    </h2>
                    <span className="flex items-center gap-1.5 text-[13px] text-[#5B6B7A]">
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Round {latestAnsweredRound.round_no}, read-only</span>
                    </span>
                  </div>

                  <div className="mt-5 space-y-6">
                    {latestAnsweredRound.items.map((item, idx) => (
                      <div key={idx} className="w-full">
                        <p className="text-[13px] font-medium text-[#5B6B7A]">
                          {item.question}
                        </p>
                        <div className="mt-1.5 space-y-1.5 border-l-2 border-[#2B3FD6] pl-3.5 font-literata text-[15px] leading-[1.6] text-[#16263A]">
                          {item.selectedOptions.length > 0 && (
                            <p>{item.selectedOptions.join('; ')}</p>
                          )}
                          {item.answerText && (
                            <p className="whitespace-pre-wrap">{item.answerText}</p>
                          )}
                          {item.referenceUrls.length > 0 && (
                            <p className="text-[13.5px] text-[#5B6B7A]">
                              {item.referenceUrls.join(', ')}
                            </p>
                          )}
                          {!item.answerText && item.selectedOptions.length === 0 && (
                            <p className="italic text-[#5B6B7A]">
                              No answer provided
                            </p>
                          )}
                        </div>
                      </div>
                    ))}

                    {latestAnsweredRound.extraNote && (
                      <div className="w-full">
                        <p className="text-[13px] font-medium text-[#5B6B7A]">
                          Additional note
                        </p>
                        <div className="mt-1.5 border-l-2 border-[#2B3FD6] pl-3.5 font-literata text-[15px] leading-[1.6] text-[#16263A]">
                          <p className="whitespace-pre-wrap">
                            {latestAnsweredRound.extraNote}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </>
          )}
          </div>
        </div>
      </main>

      {/* Right column: Progress rail */}
      <PortalProgressRail
        projectStatus={projectStatus}
        briefStatus={effectiveBrief?.status ?? null}
        statusLabel={topRightLabel}
        isOpen={railOpen}
        onClose={() => setRailWithPersist(false)}
      />
    </div>
  );
}
