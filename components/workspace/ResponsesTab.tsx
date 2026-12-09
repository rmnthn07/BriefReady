'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  ChangeProposalRow,
  QuestionRoundRow,
  QuestionRow,
  RequirementRow,
  ResponseRow,
} from '@/lib/db/types';

interface ResponsesTabProps {
  projectId: string;
  rounds: Array<QuestionRoundRow & { questions: QuestionRow[] }>;
  responses: ResponseRow[];
  requirements: RequirementRow[];
  proposals: ChangeProposalRow[];
}

export function ResponsesTab({
  projectId,
  rounds,
  responses,
  requirements,
  proposals,
}: ResponsesTabProps) {
  const router = useRouter();
  const [reconciling, setReconciling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleRounds = [...rounds]
    .filter((round) => round.status === 'sent' || round.status === 'answered')
    .sort((a, b) => b.round_no - a.round_no);

  const latestAnsweredRound = visibleRounds.find(
    (round) => round.status === 'answered'
  );
  const latestAnsweredProposals = latestAnsweredRound
    ? proposals.filter((p) => p.round_id === latestAnsweredRound.id)
    : [];
  const isLatestReconciled = Boolean(
    latestAnsweredRound &&
      (latestAnsweredRound.reconciled_at !== null ||
        latestAnsweredProposals.length > 0)
  );

  const reqKeyById = new Map(requirements.map((req) => [req.id, req.req_key]));

  async function handleReconcile(roundId: string) {
    setReconciling(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roundId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (res.status === 504) {
          throw new Error('The AI request timed out. Please try again.');
        }
        throw new Error(data.error ?? 'Unable to reconcile client answers.');
      }
      router.push(`/projects/${projectId}/review?roundId=${roundId}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reconcile client answers.'
      );
      setReconciling(false);
    }
  }

  if (visibleRounds.length === 0) {
    return (
      <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-6 py-12 text-center">
        <p className="text-[13px] font-semibold text-ink">No responses yet</p>
        <p className="mt-1 text-[12px] text-muted">
          Send a round of questions to collect your client&apos;s answers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {latestAnsweredRound && (
        <div className="flex items-center justify-end gap-2">
          {isLatestReconciled ? (
            <Link
              href={`/projects/${projectId}/review?roundId=${latestAnsweredRound.id}`}
              className="rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white transition hover:opacity-90"
            >
              Review changes
            </Link>
          ) : (
            <button
              type="button"
              disabled={reconciling}
              onClick={() => void handleReconcile(latestAnsweredRound.id)}
              className="rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {reconciling ? 'Reconciling…' : 'Reconcile answers'}
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-tray px-4 py-3 text-[12px] text-ink"
        >
          <span>{error}</span>
          {latestAnsweredRound && !isLatestReconciled && (
            <button
              type="button"
              disabled={reconciling}
              onClick={() => void handleReconcile(latestAnsweredRound.id)}
              className="rounded-full bg-ink px-3.5 py-1.5 text-[11px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {reconciling ? 'Retrying…' : 'Retry'}
            </button>
          )}
        </div>
      )}

      {visibleRounds.map((round) => {
        const roundResponses = responses.filter((r) => r.round_id === round.id);
        const extraNotes = roundResponses.filter((r) => r.question_id === null);

        return (
          <section key={round.id} className="space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <h3 className="text-[13px] font-semibold text-ink">
                Round {round.round_no}
              </h3>
              <span className="rounded-full bg-tray px-2.5 py-0.5 text-[11px] font-medium text-muted">
                {round.status === 'sent' ? 'Sent' : 'Answered'}
              </span>
            </div>

            {round.status === 'sent' ? (
              <div className="rounded-2xl border border-dashed border-line bg-tray/40 px-4 py-6 text-center text-[12px] text-muted">
                Waiting for the client&apos;s answers
              </div>
            ) : (
              <div className="space-y-3">
                {round.questions.map((question) => {
                  const answer = roundResponses.find(
                    (r) => r.question_id === question.id
                  );
                  const reqKey = question.requirement_id
                    ? reqKeyById.get(question.requirement_id)
                    : undefined;

                  return (
                    <div
                      key={question.id}
                      className="rounded-2xl border border-line bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-[13px] font-medium text-ink">
                          {question.text}
                        </p>
                        {reqKey && (
                          <span className="shrink-0 rounded-full bg-tray px-2 py-0.5 text-[11px] font-semibold text-muted">
                            {reqKey}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 space-y-2 text-[13px] text-ink">
                        {answer ? (
                          <>
                            {answer.selected_options.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {answer.selected_options.map((opt) => (
                                  <span
                                    key={opt}
                                    className="rounded-full border border-line bg-tray/60 px-2.5 py-1 text-[12px] font-medium text-ink"
                                  >
                                    {opt}
                                  </span>
                                ))}
                              </div>
                            )}

                            {answer.answer_text && (
                              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                                {answer.answer_text}
                              </p>
                            )}

                            {answer.reference_urls.length > 0 && (
                              <ul className="space-y-1 pt-1">
                                {answer.reference_urls.map((url) => (
                                  <li key={url}>
                                    <a
                                      href={url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-[12px] text-muted underline decoration-line underline-offset-2 hover:text-ink"
                                    >
                                      {url}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {answer.selected_options.length === 0 &&
                              !answer.answer_text &&
                              answer.reference_urls.length === 0 && (
                                <p className="text-[12px] text-muted">
                                  No answer provided.
                                </p>
                              )}
                          </>
                        ) : (
                          <p className="text-[12px] text-muted">
                            No answer provided.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}

                {extraNotes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-2xl border border-line bg-tray/40 p-4"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Client extra note
                    </p>
                    {note.answer_text && (
                      <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                        {note.answer_text}
                      </p>
                    )}
                    {note.reference_urls.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {note.reference_urls.map((url) => (
                          <li key={url}>
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[12px] text-muted underline decoration-line underline-offset-2 hover:text-ink"
                            >
                              {url}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
