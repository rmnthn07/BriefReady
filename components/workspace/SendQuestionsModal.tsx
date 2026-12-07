'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Link2, RefreshCw, Send, X } from 'lucide-react';
import type { QuestionRoundRow, QuestionRow } from '@/lib/db/types';

interface SendQuestionsModalProps {
  open: boolean;
  projectId: string;
  round: (QuestionRoundRow & { questions: QuestionRow[] }) | null;
  portalLinkExists: boolean;
  onPortalLinkCreated: () => void;
  onRoundSent: (updatedRound: QuestionRoundRow) => void;
  onClose: () => void;
}

export function SendQuestionsModal({
  open,
  projectId,
  round,
  portalLinkExists,
  onPortalLinkCreated,
  onRoundSent,
  onClose,
}: SendQuestionsModalProps) {
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [creatingLink, setCreatingLink] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setError(null);
      return;
    }

    if (portalLinkExists || linkUrl) return;

    let cancelled = false;
    async function ensurePortalLink() {
      setCreatingLink(true);
      setError(null);
      try {
        const res = await fetch(`/api/projects/${projectId}/portal-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        const data = (await res.json()) as {
          exists?: boolean;
          created?: boolean;
          url?: string | null;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? 'Unable to create the client portal link.');
        }
        if (cancelled) return;
        if (data.url) {
          setLinkUrl(data.url);
        }
        onPortalLinkCreated();
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to create the client portal link.'
          );
        }
      } finally {
        if (!cancelled) {
          setCreatingLink(false);
        }
      }
    }

    void ensurePortalLink();
    return () => {
      cancelled = true;
    };
  }, [open, projectId, portalLinkExists, linkUrl, onPortalLinkCreated]);

  if (!open || !round) return null;

  async function handleCreateNewLink() {
    setCreatingLink(true);
    setError(null);
    setCopied(false);
    try {
      const res = await fetch(`/api/projects/${projectId}/portal-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceNew: true }),
      });
      const data = (await res.json()) as {
        url?: string | null;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? 'Unable to create a new client portal link.');
      }
      setLinkUrl(data.url);
      onPortalLinkCreated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create a new client portal link.'
      );
    } finally {
      setCreatingLink(false);
    }
  }

  async function handleCopy() {
    if (!linkUrl) return;
    try {
      await navigator.clipboard.writeText(linkUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy the link. Please copy it manually.');
    }
  }

  async function handleConfirmSend() {
    if (!round) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/rounds/${round.id}/send`,
        {
          method: 'POST',
        }
      );
      const data = (await res.json()) as {
        round?: QuestionRoundRow;
        error?: string;
      };
      if (!res.ok || !data.round) {
        throw new Error(data.error ?? 'Unable to send this round.');
      }
      onRoundSent(data.round);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to send this round.'
      );
    } finally {
      setSending(false);
    }
  }

  const questionCount = round.questions.length;
  const hasActiveLink = portalLinkExists || Boolean(linkUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-questions-title"
    >
      <div className="w-full max-w-[480px] rounded-[24px] border border-line bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="send-questions-title"
              className="font-heading text-[18px] font-semibold tracking-tight text-ink"
            >
              Send Round {round.round_no}
            </h2>
            <p className="mt-1 text-[12px] text-muted">
              {questionCount} {questionCount === 1 ? 'question' : 'questions'} ready for your client.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-muted transition hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {creatingLink ? (
            <div className="rounded-2xl border border-line bg-tray/50 px-4 py-4 text-[12px] text-muted">
              Creating your client&apos;s portal link…
            </div>
          ) : linkUrl ? (
            <div className="space-y-2.5 rounded-2xl border border-line bg-tray/50 p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium text-ink">
                <Link2 className="h-3.5 w-3.5 text-muted" />
                <span>Client portal link</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={linkUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Client portal link"
                  className="min-w-0 flex-1 rounded-full border border-line bg-white px-3.5 py-2 text-[12px] text-ink outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-2 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-muted">
                This is the client&apos;s link for the whole project. Save it now.
              </p>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-line bg-tray/50 p-4">
              <p className="text-[13px] text-ink">
                Your client will see the new questions at the same link.
              </p>
              <button
                type="button"
                onClick={handleCreateNewLink}
                disabled={creatingLink || sending}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Create a new link</span>
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-line bg-tray px-3.5 py-2.5 text-[12px] text-ink">
              {error}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="rounded-full border border-line bg-white px-4 py-2 text-[12px] font-medium text-ink shadow-pill transition hover:bg-tray disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmSend}
            disabled={creatingLink || sending || !hasActiveLink || questionCount === 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sending ? 'Sending…' : `Send round ${round.round_no}`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
