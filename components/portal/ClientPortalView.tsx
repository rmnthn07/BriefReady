'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Clock, Send } from 'lucide-react';
import Card from '@/components/ui/Card';
import type { AnswerType, ProjectStatus } from '@/lib/db/types';
import { cn } from '@/lib/cn';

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

const STATUS_BADGE: Record<ProjectStatus, string> = {
  draft: 'In progress',
  clarifying: 'Awaiting answers',
  reconciling: 'Reviewing your answers',
  updated: 'Brief updated',
  finalised: 'Finalised',
};

function getActivityMessage(
  status: ProjectStatus,
  brief: PublicBriefDTO | null
): { title: string; body: string } {
  if (brief) {
    if (brief.status === 'final') {
      return {
        title: `Final brief approved (v${brief.version})`,
        body: 'Both you and the builder have approved this project brief.',
      };
    }
    if (brief.status === 'awaiting_client') {
      return {
        title: `Final brief ready for review (v${brief.version})`,
        body: 'The builder has approved this version and shared it with you.',
      };
    }
    return {
      title: `Brief draft shared (v${brief.version})`,
      body: 'The builder shared this draft for your review.',
    };
  }

  switch (status) {
    case 'reconciling':
      return {
        title: 'Builder is reviewing your answers',
        body: 'Your responses have been received. The builder is reconciling them into the project brief.',
      };
    case 'updated':
      return {
        title: 'Project brief updated',
        body: 'Your feedback has been applied to the brief. The builder is preparing the final draft.',
      };
    case 'finalised':
      return {
        title: 'Project brief finalised',
        body: 'The final project brief has been completed.',
      };
    default:
      return {
        title: 'Builder is reviewing the project',
        body: 'No action is needed from you right now. New questions or the final brief will appear here.',
      };
  }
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
      setBriefResultMessage(
        'Your feedback has been sent to the builder.'
      );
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

  const activity = getActivityMessage(projectStatus, effectiveBrief);

  return (
    <div className="min-h-dvh bg-canvas px-3 py-4 md:px-6 md:py-6">
      <div className="mx-auto max-w-[760px] rounded-[28px] bg-frame p-4 md:rounded-[32px] md:p-7">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
              Client Portal
            </p>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-ink">
              {projectName}
            </h1>
          </div>
          {sentRound && !submitted ? (
            <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-muted shadow-pill">
              Round {sentRound.round_no}
            </span>
          ) : (
            <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-muted shadow-pill">
              {STATUS_BADGE[projectStatus]}
            </span>
          )}
        </header>

        {submitted && sentRound ? (
          <Card className="p-8 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-[#37694b]" />
            <h2 className="mt-3 font-display text-[18px] font-semibold text-ink">
              Thank you — your answers have been sent
            </h2>
            <p className="mt-1.5 text-[13px] text-muted">
              The builder is reviewing your responses and updating the project brief.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                router.refresh();
              }}
              className="mt-5 rounded-full border border-line bg-white px-4 py-2 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray"
            >
              View project status
            </button>
          </Card>
        ) : sentRound ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {sentRound.questions.map((q, idx) => {
              const entry = getAnswer(q.id);
              return (
                <Card key={q.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-[14px] font-semibold leading-snug text-ink">
                      <span className="mr-2 text-muted">{idx + 1}.</span>
                      {q.text}
                    </h2>
                    <span className="shrink-0 rounded-full bg-tray px-2.5 py-0.5 text-[10px] font-medium text-muted">
                      {q.is_required ? 'Required' : 'Optional'}
                    </span>
                  </div>
                  {q.context && (
                    <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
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
                                'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] transition',
                                checked
                                  ? 'border-ink bg-tray/60 font-medium text-ink'
                                  : 'border-line bg-white text-ink hover:bg-tray/30'
                              )}
                            >
                              <input
                                type="radio"
                                name={`q-${q.id}`}
                                checked={checked}
                                onChange={() =>
                                  updateAnswer(q.id, { selectedOptions: [opt] })
                                }
                                className="h-4 w-4 accent-ink"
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
                                'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] transition',
                                checked
                                  ? 'border-ink bg-tray/60 font-medium text-ink'
                                  : 'border-line bg-white text-ink hover:bg-tray/30'
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleMultiOption(q.id, opt)}
                                className="h-4 w-4 accent-ink"
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <textarea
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
                      className="w-full rounded-xl border border-line bg-tray/35 px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-ink"
                    />

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">
                        Reference links (optional, http/https)
                      </label>
                      <input
                        type="text"
                        value={entry.urlsText}
                        onChange={(e) =>
                          updateAnswer(q.id, { urlsText: e.target.value })
                        }
                        placeholder="https://example.com"
                        className="w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[12px] text-ink outline-none focus:border-ink"
                      />
                    </div>
                  </div>
                </Card>
              );
            })}

            <Card className="p-5">
              <label className="block text-[13px] font-semibold text-ink">
                Anything else you&apos;d like to add?
              </label>
              <p className="mt-1 text-[11px] text-muted">
                Optional notes, new requirements, or changes you have in mind.
              </p>
              <textarea
                rows={3}
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder="Share any additional context…"
                className="mt-3 w-full rounded-xl border border-line bg-tray/35 px-3.5 py-2.5 text-[13px] text-ink outline-none focus:border-ink"
              />
            </Card>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-[12px] text-ink"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-muted" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-2.5 text-[13px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? 'Submitting…' : 'Submit answers'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Live status card */}
            <Card className="flex items-start gap-3 p-5">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <h2 className="text-[14px] font-semibold text-ink">
                  {activity.title}
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  {activity.body}
                </p>
              </div>
            </Card>

            {/* Final brief view (when shared / awaiting_client / final) */}
            {effectiveBrief ? (
              <Card className="space-y-5 p-6">
                <div className="border-b border-line pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-[18px] font-semibold text-ink">
                      {effectiveBrief.title}
                    </h2>
                    <span className="rounded-full bg-tray px-2.5 py-0.5 text-[11px] font-medium text-muted">
                      v{effectiveBrief.version}
                    </span>
                  </div>
                  {effectiveBrief.summary && (
                    <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                      {effectiveBrief.summary}
                    </p>
                  )}
                  {effectiveBrief.noteToClient && (
                    <div className="mt-3 rounded-xl border border-line bg-tray/50 px-3.5 py-2.5 text-[12px] text-ink">
                      <span className="font-medium text-muted">Note from builder: </span>
                      {effectiveBrief.noteToClient}
                    </div>
                  )}
                </div>
                {effectiveBrief.sections.map((section) => (
                  <section key={section.heading} className="space-y-2">
                    <h3 className="text-[13px] font-semibold text-ink">
                      {section.heading}
                    </h3>
                    <ul className="space-y-1.5">
                      {section.items.map((item, idx) => (
                        <li
                          key={idx}
                          className="rounded-xl bg-tray/50 px-3.5 py-2.5 text-[13px] text-ink"
                        >
                          {item.text}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}

                {briefResultMessage && (
                  <div className="flex items-center gap-2 rounded-2xl border border-line bg-tray/60 px-4 py-3 text-[12px] font-medium text-ink">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#37694b]" />
                    <span>{briefResultMessage}</span>
                  </div>
                )}

                {effectiveBrief.status === 'awaiting_client' && (
                  <div className="space-y-4 border-t border-line pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={briefBusy}
                        onClick={() => {
                          setBriefAction('approve');
                          setBriefError(null);
                        }}
                        className={cn(
                          'rounded-full px-4 py-2 text-[12px] font-semibold transition',
                          briefAction === 'approve'
                            ? 'bg-ink text-white'
                            : 'bg-ink text-white hover:opacity-90'
                        )}
                      >
                        Approve brief
                      </button>
                      <button
                        type="button"
                        disabled={briefBusy}
                        onClick={() => {
                          setBriefAction('request_changes');
                          setBriefError(null);
                        }}
                        className="rounded-full border border-line bg-white px-4 py-2 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray"
                      >
                        Suggest changes
                      </button>
                      <button
                        type="button"
                        disabled={briefBusy}
                        onClick={() => {
                          setBriefAction('reject');
                          setBriefError(null);
                        }}
                        className="rounded-full border border-line bg-white px-4 py-2 text-[12px] font-medium text-muted transition hover:bg-tray hover:text-ink"
                      >
                        Reject
                      </button>
                    </div>

                    {briefAction === 'approve' && (
                      <form
                        onSubmit={(e) => void handleApproveBrief(e)}
                        className="space-y-3 rounded-2xl border border-line bg-tray/40 p-4"
                      >
                        <label className="block text-[12px] font-medium text-ink">
                          Your full name to confirm approval
                        </label>
                        <input
                          type="text"
                          required
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="e.g. Asha Mehta"
                          className="w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[13px] text-ink outline-none focus:border-ink"
                        />
                        {briefError && (
                          <p role="alert" className="text-[12px] text-ink">
                            {briefError}
                          </p>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={briefBusy || !clientName.trim()}
                            className="rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
                          >
                            {briefBusy ? 'Approving…' : 'Confirm approval'}
                          </button>
                          <button
                            type="button"
                            disabled={briefBusy}
                            onClick={() => setBriefAction(null)}
                            className="rounded-full border border-line bg-white px-3.5 py-2 text-[12px] font-medium text-muted"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {briefAction === 'request_changes' && (
                      <form
                        onSubmit={(e) => void handleRequestChanges(e)}
                        className="space-y-3 rounded-2xl border border-line bg-tray/40 p-4"
                      >
                        <label className="block text-[12px] font-medium text-ink">
                          What changes would you like?
                        </label>
                        <textarea
                          required
                          rows={3}
                          value={feedbackText}
                          onChange={(e) => setFeedbackText(e.target.value)}
                          placeholder="Describe the updates needed…"
                          className="w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[13px] text-ink outline-none focus:border-ink"
                        />
                        <input
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Your name (optional)"
                          className="w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[12px] text-ink outline-none focus:border-ink"
                        />
                        {briefError && (
                          <p role="alert" className="text-[12px] text-ink">
                            {briefError}
                          </p>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={briefBusy || !feedbackText.trim()}
                            className="rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
                          >
                            {briefBusy ? 'Sending…' : 'Send change request'}
                          </button>
                          <button
                            type="button"
                            disabled={briefBusy}
                            onClick={() => setBriefAction(null)}
                            className="rounded-full border border-line bg-white px-3.5 py-2 text-[12px] font-medium text-muted"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {briefAction === 'reject' && (
                      <form
                        onSubmit={(e) => void handleRejectBrief(e)}
                        className="space-y-3 rounded-2xl border border-line bg-tray/40 p-4"
                      >
                        <label className="block text-[12px] font-medium text-ink">
                          Reason for rejecting (optional)
                        </label>
                        <textarea
                          rows={2}
                          value={feedbackText}
                          onChange={(e) => setFeedbackText(e.target.value)}
                          placeholder="Share why you are rejecting this version…"
                          className="w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[13px] text-ink outline-none focus:border-ink"
                        />
                        <input
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Your name (optional)"
                          className="w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[12px] text-ink outline-none focus:border-ink"
                        />
                        {briefError && (
                          <p role="alert" className="text-[12px] text-ink">
                            {briefError}
                          </p>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={briefBusy}
                            className="rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
                          >
                            {briefBusy ? 'Submitting…' : 'Confirm reject'}
                          </button>
                          <button
                            type="button"
                            disabled={briefBusy}
                            onClick={() => setBriefAction(null)}
                            className="rounded-full border border-line bg-white px-3.5 py-2 text-[12px] font-medium text-muted"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {effectiveBrief.status === 'shared' && (
                  <div className="space-y-3 border-t border-line pt-4">
                    <form
                      onSubmit={(e) => void handleRequestChanges(e)}
                      className="space-y-2.5"
                    >
                      <label className="block text-[12px] font-medium text-ink">
                        Suggest changes or leave feedback on this draft
                      </label>
                      <textarea
                        rows={2}
                        value={feedbackText}
                        onChange={(e) => setFeedbackText(e.target.value)}
                        placeholder="Share feedback with the builder…"
                        className="w-full rounded-xl border border-line bg-tray/35 px-3.5 py-2 text-[13px] text-ink outline-none focus:border-ink"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Your name (optional)"
                          className="min-w-[180px] flex-1 rounded-xl border border-line bg-white px-3.5 py-2 text-[12px] text-ink outline-none focus:border-ink"
                        />
                        <button
                          type="submit"
                          disabled={briefBusy || !feedbackText.trim()}
                          className="rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
                        >
                          {briefBusy ? 'Sending…' : 'Send feedback'}
                        </button>
                      </div>
                      {briefError && (
                        <p role="alert" className="text-[12px] text-ink">
                          {briefError}
                        </p>
                      )}
                    </form>
                  </div>
                )}
              </Card>
            ) : (
              /* Read-only current project scope while builder is reconciling / updating */
              (projectOverview || activeItems.length > 0 || outOfScopeItems.length > 0) && (
                <Card className="space-y-4 p-6">
                  <h2 className="font-display text-[16px] font-semibold text-ink">
                    Current project brief (read-only)
                  </h2>
                  {projectOverview && (
                    <p className="rounded-xl bg-tray/60 px-4 py-3 text-[13px] leading-relaxed text-ink">
                      {projectOverview}
                    </p>
                  )}
                  {activeItems.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted">
                        Scope &amp; requirements
                      </h3>
                      <ul className="space-y-1.5">
                        {activeItems.map((desc, idx) => (
                          <li
                            key={idx}
                            className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-[13px] text-ink"
                          >
                            {desc}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {outOfScopeItems.length > 0 && (
                    <section className="space-y-2 pt-2">
                      <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted">
                        Out of scope
                      </h3>
                      <ul className="space-y-1.5">
                        {outOfScopeItems.map((desc, idx) => (
                          <li
                            key={idx}
                            className="rounded-xl bg-tray/40 px-3.5 py-2 text-[12px] text-muted"
                          >
                            {desc}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </Card>
              )
            )}

            {/* Read-only summary of the client's submitted answers */}
            {latestAnsweredRound && latestAnsweredRound.items.length > 0 && (
              <Card className="space-y-3 p-6">
                <div className="flex items-center justify-between border-b border-line pb-2.5">
                  <h2 className="text-[13px] font-semibold text-ink">
                    Your submitted answers · Round {latestAnsweredRound.round_no}
                  </h2>
                  <span className="rounded-full bg-tray px-2.5 py-0.5 text-[10px] font-medium text-muted">
                    Read-only
                  </span>
                </div>
                <div className="space-y-3">
                  {latestAnsweredRound.items.map((item, idx) => (
                    <div key={idx} className="space-y-1 border-b border-line/60 pb-2.5 last:border-b-0 last:pb-0">
                      <p className="text-[12px] font-medium text-muted">
                        {item.question}
                      </p>
                      {item.selectedOptions.length > 0 && (
                        <p className="text-[13px] text-ink">
                          {item.selectedOptions.join('; ')}
                        </p>
                      )}
                      {item.answerText && (
                        <p className="whitespace-pre-wrap text-[13px] text-ink">
                          {item.answerText}
                        </p>
                      )}
                      {item.referenceUrls.length > 0 && (
                        <p className="text-[12px] text-muted">
                          {item.referenceUrls.join(', ')}
                        </p>
                      )}
                      {!item.answerText && item.selectedOptions.length === 0 && (
                        <p className="text-[12px] italic text-muted">No answer provided</p>
                      )}
                    </div>
                  ))}
                  {latestAnsweredRound.extraNote && (
                    <div className="space-y-1 pt-1">
                      <p className="text-[12px] font-medium text-muted">
                        Additional note
                      </p>
                      <p className="whitespace-pre-wrap text-[13px] text-ink">
                        {latestAnsweredRound.extraNote}
                      </p>
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
