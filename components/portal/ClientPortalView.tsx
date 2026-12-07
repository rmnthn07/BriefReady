'use client';

import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Send } from 'lucide-react';
import Card from '@/components/ui/Card';
import type { AnswerType } from '@/lib/db/types';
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

export interface PublicBriefDTO {
  version: number;
  status: string;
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
  sentRound: PublicRoundDTO | null;
  brief: PublicBriefDTO | null;
}

export function ClientPortalView({
  token,
  projectName,
  sentRound,
  brief,
}: ClientPortalViewProps) {
  const [answers, setAnswers] = useState<
    Record<string, { answerText: string; selectedOptions: string[]; urlsText: string }>
  >({});
  const [extraNote, setExtraNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit your answers.'
      );
    } finally {
      setSubmitting(false);
    }
  }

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
          {sentRound && !submitted && (
            <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-muted shadow-pill">
              Round {sentRound.round_no}
            </span>
          )}
        </header>

        {submitted ? (
          <Card className="p-8 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-[#37694b]" />
            <h2 className="mt-3 font-display text-[18px] font-semibold text-ink">
              Thank you — your answers have been sent
            </h2>
            <p className="mt-1.5 text-[13px] text-muted">
              We&apos;ll review your responses and update the project brief.
            </p>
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
        ) : brief ? (
          <Card className="space-y-5 p-6">
            <div className="border-b border-line pb-4">
              <h2 className="font-display text-[18px] font-semibold text-ink">
                {brief.title}
              </h2>
              {brief.summary && (
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                  {brief.summary}
                </p>
              )}
            </div>
            {brief.sections.map((section) => (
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
          </Card>
        ) : (
          <Card className="p-8 text-center">
            <h2 className="font-display text-[16px] font-semibold text-ink">
              All caught up
            </h2>
            <p className="mt-1.5 text-[13px] text-muted">
              Nothing needs your input right now. Check back later for updates.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
