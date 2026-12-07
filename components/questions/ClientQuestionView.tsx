"use client";
import type { AnswerType } from '@/lib/db';

export default function ClientQuestionView({ question, answerType, options, required, context }: { question: string; answerType: AnswerType; options: string[]; required: boolean; context?: string }) {
  return <div className="space-y-4 rounded-xl border border-line bg-white p-5">
    <div><div className="flex items-start gap-2"><h3 className="flex-1 text-[14px] font-semibold leading-snug text-ink">{question || 'Your question will appear here'}</h3><span className="text-[10px] text-muted">{required ? 'Required' : 'Optional'}</span></div>{context ? <p className="mt-2 text-[12px] leading-relaxed text-muted">{context}</p> : null}</div>
    {answerType === 'text' ? <textarea disabled placeholder="Type your answer" rows={3} className="w-full resize-none rounded-lg border border-line bg-tray/40 px-3 py-2 text-[12px] text-muted" /> : <div className="space-y-2">{options.map((option, index) => <label key={`${option}-${index}`} className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2.5 text-[12px] text-ink"><input type={answerType === 'single_choice' ? 'radio' : 'checkbox'} disabled name="question-preview" />{option}</label>)}</div>}
  </div>;
}
