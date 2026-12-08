import 'server-only';
import { z } from 'zod';
import type { RequirementRow } from '@/lib/db';
import type { PromptPair } from './pipeline';

export const QuestionDraftSchema = z.object({
  question: z.string().trim().min(8).max(500),
  context: z.string().trim().max(1000).default(''),
  answer_type: z.enum(['text', 'single_choice', 'multi_choice']),
  options: z.array(z.string().trim().min(1).max(120)).max(12).default([]),
});

export const QUESTION_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    question: { type: 'string' },
    context: { type: 'string' },
    answer_type: { type: 'string', enum: ['text', 'single_choice', 'multi_choice'] },
    options: { type: 'array', items: { type: 'string' } },
  },
  required: ['question', 'context', 'answer_type', 'options'],
};

const QUESTION_SYSTEM_PROMPT = `Write one clarification question a non-technical client can answer. JSON only.
- Follow the builder's intent. Ask only about this requirement. No jargon, no invented facts.
- question ≤25 words. context: why we ask, ≤15 words, plain language.
- Use single_choice or multi_choice when likely answers are predictable (2–5 short options); otherwise text with options [].`;

export function buildQuestionPrompt(input: {
  requirement: RequirementRow;
  intent: string;
  request: string;
}): PromptPair {
  const lines = [
    `Intent: ${input.intent}`,
    `Requirement (${input.requirement.category}): ${input.requirement.description}`,
  ];
  if (input.requirement.evidence_quote?.trim()) {
    lines.push(`Evidence: "${input.requirement.evidence_quote.trim()}"`);
  }
  if (input.requirement.category === 'missing') {
    lines.push(`Request: ${input.request.slice(0, 1200)}`);
  }

  return {
    system: QUESTION_SYSTEM_PROMPT,
    user: lines.join('\n'),
  };
}
