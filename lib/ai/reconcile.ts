import { z } from "zod";
import type { PromptPair } from "./pipeline.ts";
import type {
  ChangeType,
  ProposalResolution,
  RequirementCategory,
  ScopeOutcome,
} from "../db/types.ts";

export const ReconcileProposalSchema = z.object({
  change_type: z.enum(["clarification", "addition", "modification", "rejection"]),
  requirement_id: z.string().trim().min(1).nullable(),
  proposed_text: z.string().nullable(),
  supporting_quote: z.string().trim().min(1),
  reason: z.string().trim().min(1),
  resolution: z.enum(["specified", "not_required"]),
});

export const ReconcileOutputSchema = z.object({
  proposals: z.array(ReconcileProposalSchema).max(15),
});

export type ReconcileOutput = z.infer<typeof ReconcileOutputSchema>;

export const RECONCILE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["proposals"],
  properties: {
    proposals: {
      type: "array",
      maxItems: 15,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "change_type",
          "requirement_id",
          "proposed_text",
          "supporting_quote",
          "reason",
          "resolution",
        ],
        properties: {
          change_type: {
            type: "string",
            enum: ["clarification", "addition", "modification", "rejection"],
          },
          requirement_id: { type: ["string", "null"] },
          proposed_text: { type: ["string", "null"] },
          supporting_quote: { type: "string" },
          reason: { type: "string" },
          resolution: {
            type: "string",
            enum: ["specified", "not_required"],
          },
        },
      },
    },
  },
};

export interface ReconcilePromptRequirement {
  id: string;
  req_key: string;
  description: string;
  category: RequirementCategory;
  scope_outcome: ScopeOutcome;
}

export interface ReconcilePromptQuestion {
  id: string;
  requirement_id: string;
  req_key: string | null;
  text: string;
}

export interface ReconcilePromptResponse {
  question_id: string | null;
  answer_text: string | null;
  selected_options: string[];
  reference_urls: string[];
}

export interface ReconcileInput {
  originalRequest: string;
  requirements: ReconcilePromptRequirement[];
  questions: ReconcilePromptQuestion[];
  responses: ReconcilePromptResponse[];
}

export interface VerifiedProposal {
  requirement_id: string | null;
  req_key: string | null;
  change_type: ChangeType;
  previous_text: string | null;
  proposed_text: string | null;
  supporting_quote: string;
  reason: string;
  resolution: ProposalResolution;
}

const NON_COMMITTAL_PATTERNS = [
  /^(n\/?a|none|nothing|skip|pass|tbd|idk)$/i,
  /^(i\s+don'?t\s+know|not\s+sure|no\s+idea|unsure|maybe|later|decide\s+later)$/i,
  /^(up\s+to\s+you|whatever\s+you\s+think|you\s+decide|please\s+suggest|not\s+sure,?\s*please\s+suggest)$/i,
];

export function isNonCommittalAnswer(text: string): boolean {
  const cleaned = text.trim().replace(/[.!?]+$/g, "").trim();
  if (!cleaned) return true;
  return NON_COMMITTAL_PATTERNS.some((re) => re.test(cleaned));
}

function normalizeForMatch(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function collectAnswerTexts(responses: ReconcilePromptResponse[]): string[] {
  const texts: string[] = [];
  for (const r of responses) {
    const opts = (r.selected_options ?? []).map((s) => s.trim()).filter(Boolean);
    const ans = r.answer_text?.trim() ?? "";
    const urls = (r.reference_urls ?? []).map((s) => s.trim()).filter(Boolean);

    if (ans) texts.push(ans);
    for (const opt of opts) texts.push(opt);
    for (const url of urls) texts.push(url);

    // Match the exact "; " format emitted by buildReconcilePrompt for selected_options.
    if (opts.length > 0) {
      texts.push(opts.join("; "));
    }

    const joinedSemicolon = [
      opts.length > 0 ? opts.join("; ") : "",
      ans,
      ...urls,
    ]
      .filter(Boolean)
      .join(" ");
    if (joinedSemicolon) texts.push(joinedSemicolon);

    const joinedSpace = [...opts, ans, ...urls].filter(Boolean).join(" ");
    if (joinedSpace && joinedSpace !== joinedSemicolon) {
      texts.push(joinedSpace);
    }
  }
  return texts;
}

export function findSupportingQuote(
  quote: string,
  answerTexts: string[]
): string | null {
  const trimmed = quote.trim();
  if (!trimmed || isNonCommittalAnswer(trimmed)) return null;

  for (const ans of answerTexts) {
    if (ans.includes(trimmed)) {
      return trimmed;
    }
  }

  const normQuote = normalizeForMatch(trimmed);
  if (!normQuote || isNonCommittalAnswer(normQuote)) return null;

  for (const ans of answerTexts) {
    if (normalizeForMatch(ans).includes(normQuote)) {
      return trimmed;
    }
  }

  // Tolerate harmless trailing punctuation differences (e.g. model added/dropped a period).
  const strippedQuote = normQuote.replace(/[.,;!?]+$/g, "").trim();
  if (strippedQuote && strippedQuote !== normQuote && !isNonCommittalAnswer(strippedQuote)) {
    for (const ans of answerTexts) {
      if (normalizeForMatch(ans).includes(strippedQuote)) {
        return trimmed;
      }
    }
  }

  return null;
}

const RECONCILE_SYSTEM_PROMPT = `Turn client answers into proposed changes to a project brief. JSON only. Proposals only, never a rewritten brief.
Types:
- clarification: makes an unclear/missing item specific (resolution "specified"), or says a missing item is not needed (resolution "not_required", proposed_text null).
- modification: changes a confirmed item.
- rejection: client drops a confirmed or unclear item (proposed_text null). Never for missing items.
- addition: new scope not covered by any item (requirement_id null). Never merge new scope into an existing item.
Rules:
- requirement_id: a key from the list, or null for addition.
- supporting_quote: exact substring of the client's text.
- proposed_text: the full updated requirement, ≤15 words.
- reason ≤15 words.
- Skip blank or non-committal answers ("not sure", "up to you", "skip"). One proposal per change. Max 15.`;

export function buildReconcilePrompt(input: ReconcileInput): PromptPair {
  const reqLines = input.requirements
    .filter((r) => r.scope_outcome === "active")
    .map((r) => `${r.req_key}|${r.category}|${r.description}`);

  const qById = new Map(input.questions.map((q) => [q.id, q]));
  const answerLines: string[] = [];

  for (const resp of input.responses) {
    const parts: string[] = [];
    if (resp.selected_options.length > 0) {
      parts.push(resp.selected_options.join("; "));
    }
    if (resp.answer_text?.trim()) {
      parts.push(resp.answer_text.trim());
    }
    if (resp.reference_urls.length > 0) {
      parts.push(resp.reference_urls.join(" "));
    }
    if (parts.length === 0) continue;

    if (resp.question_id && qById.has(resp.question_id)) {
      const q = qById.get(resp.question_id)!;
      answerLines.push(`[${q.req_key ?? "unlinked"}] Q: ${q.text}`);
      answerLines.push(`A: ${parts.join(" ")}`);
    } else {
      answerLines.push(`[note] ${parts.join(" ")}`);
    }
  }

  return {
    system: RECONCILE_SYSTEM_PROMPT,
    user: [
      "Requirements (key|category|text):",
      ...reqLines,
      "Answers:",
      ...answerLines,
    ].join("\n"),
  };
}

export function validateReconcileSemantics(
  input: ReconcileInput,
  output: ReconcileOutput
): string | null {
  if (output.proposals.length > 15) {
    return `Too many proposals (${output.proposals.length}); maximum is 15.`;
  }

  const reqKeys = new Set(
    input.requirements.map((r) => r.req_key.toUpperCase())
  );
  const answerTexts = collectAnswerTexts(input.responses);

  for (let i = 0; i < output.proposals.length; i++) {
    const p = output.proposals[i];
    if (p.change_type === "addition") {
      if (p.requirement_id !== null) {
        return `Proposal #${i + 1} is an addition and must have requirement_id: null.`;
      }
    } else {
      if (!p.requirement_id || !reqKeys.has(p.requirement_id.toUpperCase())) {
        return `Proposal #${i + 1} references unknown requirement_id "${p.requirement_id ?? ""}".`;
      }
    }

    if (!findSupportingQuote(p.supporting_quote, answerTexts)) {
      return `Proposal #${i + 1} supporting_quote "${p.supporting_quote}" was not found verbatim in any non-committal client answer.`;
    }
  }

  return null;
}

export function verifyReconcileOutput(
  input: ReconcileInput,
  output: ReconcileOutput
): VerifiedProposal[] {
  const reqByKey = new Map(
    input.requirements.map((r) => [r.req_key.toUpperCase(), r])
  );
  const answerTexts = collectAnswerTexts(input.responses);
  const verified: VerifiedProposal[] = [];

  for (const p of output.proposals.slice(0, 15)) {
    const quote = findSupportingQuote(p.supporting_quote, answerTexts);
    if (!quote) continue;

    if (p.change_type === "addition") {
      const proposed = p.proposed_text?.trim() || quote;
      verified.push({
        requirement_id: null,
        req_key: null,
        change_type: "addition",
        previous_text: null,
        proposed_text: proposed,
        supporting_quote: quote,
        reason: p.reason.trim(),
        resolution: "specified",
      });
      continue;
    }

    if (!p.requirement_id) continue;
    const req = reqByKey.get(p.requirement_id.toUpperCase());
    if (!req) continue;

    let changeType: ChangeType = p.change_type;
    let resolution: ProposalResolution = p.resolution;
    let proposedText = p.proposed_text?.trim() || null;

    if (changeType === "rejection" && req.category === "missing") {
      changeType = "clarification";
      resolution = "not_required";
      proposedText = p.proposed_text?.trim() || req.description;
    }

    if (changeType === "rejection") {
      proposedText = null;
    } else if (!proposedText && resolution === "specified") {
      continue;
    }

    verified.push({
      requirement_id: req.id,
      req_key: req.req_key,
      change_type: changeType,
      previous_text: req.description,
      proposed_text: proposedText,
      supporting_quote: quote,
      reason: p.reason.trim(),
      resolution,
    });
  }

  return verified;
}
