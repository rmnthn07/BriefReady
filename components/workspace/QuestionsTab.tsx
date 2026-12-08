"use client";
import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Trash2, X } from 'lucide-react';
import type { AnswerType, QuestionPriority, QuestionRow, QuestionRoundRow, RequirementRow } from '@/lib/db';
import ClientQuestionView from '@/components/questions/ClientQuestionView';
import { cn } from '@/lib/cn';
import { findRanges } from '@/lib/highlight/findRanges';

type Round = QuestionRoundRow & { questions: QuestionRow[] };
type Draft = { text: string; context: string; answerType: AnswerType; options: string[]; priority: QuestionPriority; isRequired: boolean };
const initialDraft = (): Draft => ({ text: '', context: '', answerType: 'text', options: [], priority: 'medium', isRequired: true });
const field = 'w-full rounded-lg border border-line bg-white px-3 py-2.5 text-[12px] text-ink outline-none focus:border-ink/40 focus:ring-2 focus:ring-ink/10';
const chip = 'rounded-full bg-tray px-2.5 py-1 text-[10px] font-medium text-muted';

export default function QuestionsTab({ projectId, originalRequest, requirements, rounds, askAboutId, onDismissAsk, onRoundsChange, onRequirementFlagged }: { projectId: string; originalRequest: string; requirements: RequirementRow[]; rounds: Round[]; askAboutId: string | null; onDismissAsk: () => void; onRoundsChange: (rounds: Round[]) => void; onRequirementFlagged: (id: string) => void }) {
  const [requirementId, setRequirementId] = useState<string | null>(null);
  const [editing, setEditing] = useState<QuestionRow | null>(null);
  const [intent, setIntent] = useState('');
  const [draft, setDraft] = useState<Draft>(initialDraft());
  const [source, setSource] = useState<'ai' | 'manual'>('manual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  const [optionInput, setOptionInput] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});
  const [listError, setListError] = useState<string | null>(null);
  const current = rounds.find((round) => round.status === 'draft');
  const history = rounds.filter((round) => round.status !== 'draft');
  const requirement = requirements.find((item) => item.id === requirementId) ?? null;
  const quoteMatched = requirement?.evidence_source === 'original' && Boolean(requirement.evidence_quote) && findRanges(originalRequest, [{ requirementId: requirement.id, quote: requirement.evidence_quote!, category: requirement.category === 'confirmed' ? 'confirmed' : 'unclear' }]).unmatchedIds.length === 0;
  const canAsk = useMemo(() => requirements.filter((item) => item.scope_outcome === 'active' && (item.category === 'unclear' || item.category === 'missing')), [requirements]);

  useEffect(() => { if (askAboutId && requirements.some((item) => item.id === askAboutId)) openNew(askAboutId); }, [askAboutId, requirements]);

  function openNew(id: string) { setRequirementId(id); setEditing(null); setIntent(''); setDraft(initialDraft()); setSource('manual'); setShowEditor(false); setError(''); }
  function openEdit(question: QuestionRow) { setRequirementId(question.requirement_id); setEditing(question); setIntent(question.builder_intent ?? ''); setDraft({ text: question.text, context: question.context ?? '', answerType: question.answer_type, options: question.options ?? [], priority: question.priority, isRequired: question.is_required }); setSource(question.source); setShowEditor(true); setError(''); }
  async function generate() {
    if (!requirementId || intent.trim().length < 3) { setError('Add what you want to find out first.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/questions/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requirementId, intent }) });
      const data = (await response.json().catch(() => ({}))) as {
        question?: string;
        context?: string;
        answer_type?: AnswerType;
        options?: string[];
        error?: string;
      };
      if (!response.ok) {
        if (response.status === 504) throw new Error('The AI request timed out. Please try again.');
        throw new Error(data.error ?? 'Unable to generate a question.');
      }
      setDraft((value) => ({ ...value, text: data.question ?? '', context: data.context ?? '', answerType: data.answer_type ?? 'text', options: data.options ?? [] })); setSource('ai');
      setShowEditor(true);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to generate a question.'); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!requirementId || !draft.text.trim()) { setError('Write the question before adding it.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetch(editing ? `/api/questions/${editing.id}` : '/api/questions', { method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editing ? { ...draft, position: editing.position } : { projectId, requirementId, ...draft, source, builderIntent: intent || null }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Unable to save this question.');
      if (editing) onRoundsChange(rounds.map((round) => ({ ...round, questions: round.questions.map((question) => question.id === editing.id ? data.question : question) })));
      else { const round = data.round as QuestionRoundRow; const question = data.question as QuestionRow; const next = rounds.some((item) => item.id === round.id) ? rounds.map((item) => item.id === round.id ? { ...item, questions: [...item.questions, question] } : item) : [...rounds, { ...round, questions: [question] }]; onRoundsChange(next); onRequirementFlagged(requirementId); }
      close();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save this question.'); }
    finally { setBusy(false); }
  }
  function close() { setRequirementId(null); setEditing(null); setPreview(false); setShowEditor(false); onDismissAsk(); }
  async function remove(question: QuestionRow) {
    setDeletingId(question.id);
    setCardErrors((current) => ({ ...current, [question.id]: '' }));
    try {
      const response = await fetch(`/api/questions/${question.id}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setCardErrors((current) => ({ ...current, [question.id]: data.error ?? 'Unable to delete this question.' }));
        return;
      }
      setConfirmDeleteId(null);
      onRoundsChange(rounds.map((round) => ({ ...round, questions: round.questions.filter((item) => item.id !== question.id) })));
    } catch {
      setCardErrors((current) => ({ ...current, [question.id]: 'Unable to delete this question.' }));
    } finally {
      setDeletingId(null);
    }
  }
  async function move(round: Round, index: number, direction: -1 | 1) {
    const destination = index + direction; if (destination < 0 || destination >= round.questions.length) return;
    setListError(null);
    const reordered = [...round.questions]; [reordered[index], reordered[destination]] = [reordered[destination], reordered[index]];
    const updatedRounds = rounds.map((item) => item.id === round.id ? { ...item, questions: reordered.map((question, position) => ({ ...question, position })) } : item);
    onRoundsChange(updatedRounds);
    try {
      const results = await Promise.all(reordered.map((question, position) => fetch(`/api/questions/${question.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: question.text, context: question.context, answerType: question.answer_type, options: question.options, isRequired: question.is_required, priority: question.priority, position }) })));
      if (results.some((response) => !response.ok)) {
        onRoundsChange(rounds);
        setListError('Unable to reorder these questions. The previous order was restored.');
      }
    } catch {
      onRoundsChange(rounds);
      setListError('Unable to reorder these questions. The previous order was restored.');
    }
  }
  function renderRound(round: Round, readOnly: boolean) {
    const title = `Round ${round.round_no} · ${round.status === 'draft' ? 'Draft' : round.status === 'sent' ? 'Sent · waiting for answers' : 'Answered'} · ${round.questions.length} questions`;
    return <section key={round.id} className="space-y-3"><h2 className="text-[13px] font-semibold text-ink">{title}</h2>{round.questions.map((question, index) => { const linked = requirements.find((r) => r.id === question.requirement_id); const confirmingDelete = confirmDeleteId === question.id; const cardError = cardErrors[question.id]; return <article key={question.id} className="rounded-xl border border-line bg-white p-4"><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h3 className="text-[13px] font-semibold leading-snug text-ink">{question.text}</h3><p className="mt-2 text-[11px] leading-relaxed text-muted">{linked ? <><strong className="font-semibold text-ink">{linked.req_key}</strong> · {linked.description}</> : 'Requirement unavailable'}</p><div className="mt-3 flex flex-wrap gap-1.5"><span className={chip}>{question.priority[0].toUpperCase() + question.priority.slice(1)} priority</span><span className={chip}>{question.is_required ? 'Required' : 'Optional'}</span><span className={chip}>{question.source === 'ai' ? 'AI' : 'Manual'}</span></div></div>{!readOnly ? <div className="flex shrink-0 items-center gap-1"><button type="button" onClick={() => void move(round, index, -1)} aria-label="Move question up" disabled={index === 0} className="rounded-md p-2 text-muted hover:bg-tray disabled:opacity-30"><ArrowUp size={14}/></button><button type="button" onClick={() => void move(round, index, 1)} aria-label="Move question down" disabled={index === round.questions.length - 1} className="rounded-md p-2 text-muted hover:bg-tray disabled:opacity-30"><ArrowDown size={14}/></button><button type="button" onClick={() => openEdit(question)} className="rounded-md px-2 py-1.5 text-[11px] font-medium text-ink hover:bg-tray">Edit</button><button type="button" onClick={() => { setConfirmDeleteId(confirmingDelete ? null : question.id); setCardErrors((c) => ({ ...c, [question.id]: '' })); }} className="rounded-md px-2 py-1.5 text-[11px] font-medium text-muted hover:bg-tray">Delete</button></div> : null}</div>{confirmingDelete ? <div role="alertdialog" aria-label="Confirm deletion" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-tray px-3 py-2.5"><span className="text-[11px] font-medium text-ink">Delete this question?</span><div className="flex items-center gap-2"><button type="button" disabled={deletingId === question.id} onClick={() => setConfirmDeleteId(null)} className="rounded-lg px-2.5 py-1 text-[10px] font-medium text-muted hover:bg-white disabled:opacity-50">Cancel</button><button type="button" disabled={deletingId === question.id} onClick={() => void remove(question)} className="inline-flex items-center gap-1 rounded-lg bg-ink px-3 py-1 text-[10px] font-semibold text-white disabled:opacity-50"><Trash2 size={11} />{deletingId === question.id ? 'Deleting…' : 'Delete'}</button></div></div> : null}{cardError ? <p role="alert" className="mt-2 flex items-center gap-1.5 text-[11px] text-ink"><AlertCircle size={13} className="shrink-0 text-muted" />{cardError}</p> : null}</article>; })}</section>;
  }
  return <div className="relative min-h-full space-y-6">
    {listError ? <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-line bg-tray px-4 py-3 text-[12px] text-ink"><span className="flex items-center gap-2"><AlertCircle size={14} className="shrink-0 text-muted" />{listError}</span><button type="button" onClick={() => setListError(null)} aria-label="Dismiss notice" className="text-muted hover:text-ink"><X size={14} /></button></div> : null}
    {current?.questions.length ? renderRound(current, false) : <div className="space-y-3">{current ? <h2 className="text-[13px] font-semibold text-ink">Round {current.round_no} · Draft · 0 questions</h2> : null}<div className="rounded-xl border border-dashed border-line px-5 py-10 text-center"><p className="text-[13px] font-medium text-ink">No questions yet. Use Ask about this on any Unclear or Missing item.</p><div className="mt-4 flex flex-wrap justify-center gap-2">{canAsk.map((item) => <button key={item.id} type="button" onClick={() => openNew(item.id)} className="rounded-full border border-line px-3 py-1.5 text-[11px] font-medium text-ink hover:bg-tray">Ask about {item.req_key}</button>)}</div></div></div>}
    {history.map((round) => renderRound(round, true))}
      {requirement ? <div className="absolute inset-0 z-20 rounded-2xl bg-ink/10" onClick={close}><aside role="dialog" aria-modal="true" aria-labelledby="question-drawer-title" onClick={(event) => event.stopPropagation()} className="absolute inset-y-0 right-0 flex w-full max-w-[520px] flex-col overflow-y-auto bg-white shadow-[-12px_0_36px_-28px_rgba(20,20,20,.4)] ring-1 ring-black/[0.04]"><header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4"><div><h2 id="question-drawer-title" className="text-[16px] font-semibold text-ink">Ask about this</h2><div className="mt-2 flex items-center gap-2"><span className="text-[11px] font-semibold text-muted">{requirement.req_key}</span><span className="rounded-full bg-tray px-2 py-0.5 text-[10px] font-medium capitalize text-muted">{requirement.category}</span></div></div><button type="button" onClick={close} aria-label="Close" className="rounded-full p-2 text-muted hover:bg-tray"><X size={17}/></button></header><div className="space-y-4 px-5 py-4"><p className="text-[13px] leading-relaxed text-ink">{requirement.description}</p><div className="rounded-lg border border-line bg-tray/40 px-3 py-2 text-[11px] leading-relaxed text-muted">{requirement.category === 'missing' ? 'No source text. Not mentioned in the request.' : `Evidence: “${requirement.evidence_quote ?? ''}”${quoteMatched ? '' : ' · not found in the request.'}`}</div>{!editing ? <><label className="block text-[12px] font-medium text-ink">What do you want to find out?<textarea value={intent} onChange={(event) => setIntent(event.target.value)} rows={3} className={`${field} mt-1.5 resize-y`} placeholder="e.g. ask which gateway, is UPI required" /></label><div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void generate()} className="rounded-lg bg-ink px-3.5 py-2.5 text-[11px] font-semibold text-white disabled:opacity-50">{busy ? 'Generating…' : 'Generate with AI'}</button><button type="button" onClick={() => { setSource('manual'); setShowEditor(true); }} className="rounded-lg px-3 py-2.5 text-[11px] font-medium text-ink hover:bg-tray">Write manually</button></div></> : null}
      {showEditor ? <div className="space-y-4 rounded-xl bg-tray/60 p-4"><label className="block text-[11px] font-medium text-ink">Question<textarea value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} rows={3} className={`${field} mt-1.5 resize-y`} /></label><label className="block text-[11px] font-medium text-ink">Why we ask<textarea value={draft.context} onChange={(event) => setDraft({ ...draft, context: event.target.value })} rows={2} className={`${field} mt-1.5 resize-y`} /></label><div><span className="mb-1.5 block text-[11px] font-medium text-ink">Answer type</span><div className="flex flex-wrap gap-1 rounded-lg bg-white p-1">{([['text','Text'],['single_choice','Single choice'],['multi_choice','Multi']] as const).map(([value,label]) => <button key={value} type="button" onClick={() => setDraft({ ...draft, answerType: value })} className={cn('rounded-md px-2.5 py-1.5 text-[10px] font-medium',draft.answerType === value ? 'bg-ink text-white' : 'text-muted hover:text-ink')}>{label}</button>)}</div></div>{draft.answerType !== 'text' ? <div className="space-y-2"><label className="block text-[11px] font-medium text-ink">Options</label>{draft.options.map((option,index) => <div key={`${index}-${option}`} className="flex gap-2"><input className={field} value={option} onChange={(event) => setDraft({ ...draft, options: draft.options.map((value,i) => i === index ? event.target.value : value) })}/><button type="button" onClick={() => setDraft({ ...draft, options: draft.options.filter((_,i) => i !== index) })} className="px-2 text-muted">×</button></div>)}<div className="flex gap-2"><input className={field} value={optionInput} onChange={(event) => setOptionInput(event.target.value)} placeholder="Add an option"/><button type="button" onClick={() => { if (optionInput.trim()) { setDraft({ ...draft, options: [...draft.options, optionInput.trim()] }); setOptionInput(''); } }} className="rounded-lg border border-line px-3 text-[11px]">Add</button></div></div> : null}<div><span className="mb-1.5 block text-[11px] font-medium text-ink">Priority</span><div className="flex gap-1 rounded-lg bg-white p-1">{(['high','medium','low'] as const).map((value) => <button key={value} type="button" onClick={() => setDraft({ ...draft, priority: value })} className={cn('flex-1 rounded-md py-1.5 text-[10px] font-medium capitalize',draft.priority === value ? 'bg-ink text-white' : 'text-muted')}>{value}</button>)}</div></div><label className="flex items-center justify-between text-[11px] font-medium text-ink">Required<input type="checkbox" checked={draft.isRequired} onChange={(event) => setDraft({ ...draft, isRequired: event.target.checked })} className="h-4 w-4 accent-ink" /></label></div> : null}
      {error ? <div role="alert" className="flex items-center gap-2 rounded-lg border border-line bg-tray p-3 text-[11px] leading-relaxed text-ink"><AlertCircle size={13} className="shrink-0 text-muted" /><span>{error}</span>{!editing ? <button type="button" onClick={() => void generate()} className="ml-auto underline">Retry</button> : null}</div> : null}</div><footer className="mt-auto flex items-center justify-between gap-2 border-t border-line px-5 py-4"><button type="button" onClick={() => setPreview(true)} className="rounded-lg px-3 py-2 text-[11px] font-medium text-ink hover:bg-tray">Preview as client</button><button type="button" disabled={busy || !draft.text.trim()} onClick={() => void save()} className="rounded-lg bg-ink px-4 py-2.5 text-[11px] font-semibold text-white disabled:opacity-40">{busy ? 'Saving…' : editing ? 'Save changes' : `Add to round ${current?.round_no ?? (history.reduce((max, round) => Math.max(max, round.round_no), 0) + 1)}`}</button></footer></aside></div> : null}
    {preview && requirement ? <div className="absolute inset-0 z-30 grid place-items-center rounded-2xl bg-ink/20 p-5" onClick={() => setPreview(false)}><div role="dialog" aria-modal="true" aria-label="Client preview" onClick={(event) => event.stopPropagation()} className="w-full max-w-md rounded-2xl bg-tray p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-[14px] font-semibold text-ink">Preview as client</h2><button type="button" onClick={() => setPreview(false)} aria-label="Close preview" className="rounded-full p-1.5 text-muted hover:bg-white"><X size={16}/></button></div><ClientQuestionView question={draft.text} context={draft.context} answerType={draft.answerType} options={draft.options} required={draft.isRequired}/></div></div> : null}
  </div>;
}
