import { z } from "zod";
import { findRanges, type HighlightInputItem } from "../highlight/findRanges.ts";
import { runJsonPipeline, type ModelCaller, type PromptPair } from "./pipeline.ts";

export const AnalyseRequirementSchema = z.object({
  kind: z.enum([
    "feature",
    "deliverable",
    "constraint",
    "deadline",
    "responsibility",
    "decision",
  ]),
  description: z.string().trim().min(1),
  category: z.enum(["confirmed", "unclear", "missing"]),
  evidence_quote: z.string().nullable(),
  clarification_note: z.string().nullable(),
});

export const AnalyseOutputSchema = z.object({
  overview: z.string().trim().min(1),
  requirements: z.array(AnalyseRequirementSchema).min(1),
  vague_terms: z.array(z.string().trim().min(1)),
  unresolved_decisions: z.array(z.string().trim().min(1)),
});

export type AnalyseOutput = z.infer<typeof AnalyseOutputSchema>;

export const ANALYSE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["overview", "requirements", "vague_terms", "unresolved_decisions"],
  properties: {
    overview: { type: "string" },
    requirements: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "kind",
          "description",
          "category",
          "evidence_quote",
          "clarification_note",
        ],
        properties: {
          kind: {
            type: "string",
            enum: [
              "feature",
              "deliverable",
              "constraint",
              "deadline",
              "responsibility",
              "decision",
            ],
          },
          description: { type: "string" },
          category: {
            type: "string",
            enum: ["confirmed", "unclear", "missing"],
          },
          evidence_quote: { type: ["string", "null"] },
          clarification_note: { type: ["string", "null"] },
        },
      },
    },
    vague_terms: { type: "array", items: { type: "string" } },
    unresolved_decisions: { type: "array", items: { type: "string" } },
  },
};

const ANALYSE_SYSTEM_PROMPT = `Extract project requirements from a client request. JSON only.
- Use only the request text. Never invent or assume.
- confirmed = stated and specific. unclear = stated but vague. missing = needed to start this project but not stated.
- kind: feature, deliverable, constraint, deadline (timing), responsibility (who does what), decision (a choice the client must make).
- evidence_quote: exact substring copied from the request for confirmed/unclear; null for missing.
- clarification_note: what must be clarified, ≤15 words; null for confirmed.
- description ≤10 words. One item per distinct need, no duplicates. At most 6 missing items, most important first.
- overview ≤30 words, stated facts only, else "To be confirmed".
- vague_terms: exact phrases from the request. unresolved_decisions: ≤6 items, ≤8 words each.`;

export function buildAnalysePrompt(originalRequest: string): PromptPair {
  return {
    system: ANALYSE_SYSTEM_PROMPT,
    user: `Request:\n"""\n${originalRequest}\n"""`,
  };
}

export interface VerifiedRequirementInsert {
  req_key: string;
  kind: z.infer<typeof AnalyseRequirementSchema>["kind"];
  description: string;
  category: "confirmed" | "unclear" | "missing";
  evidence_quote: string | null;
  clarification_note: string | null;
}

export interface VerifiedAnalyseResult {
  overview: string;
  vague_terms: string[];
  decisions: string[];
  requirements: VerifiedRequirementInsert[];
  warnings: string[];
}

/**
 * Verifies every Confirmed/Unclear quote against `originalRequest` using findRanges.
 * Items whose quote cannot be matched are downgraded to Missing (quote removed)
 * or dropped if they duplicate an existing Missing requirement.
 */
export function verifyAnalyseOutput(
  originalRequest: string,
  parsed: AnalyseOutput
): VerifiedAnalyseResult {
  const quoteItems: HighlightInputItem[] = [];
  parsed.requirements.forEach((req, idx) => {
    if (
      (req.category === "confirmed" || req.category === "unclear") &&
      req.evidence_quote?.trim()
    ) {
      quoteItems.push({
        requirementId: String(idx),
        quote: req.evidence_quote,
        category: req.category,
      });
    }
  });

  const { unmatchedIds } = findRanges(originalRequest, quoteItems);
  const unmatchedSet = new Set(unmatchedIds);

  const seenMissingDescriptions = new Set<string>();
  const verified: VerifiedRequirementInsert[] = [];
  let downgradedCount = 0;

  // First record existing missing descriptions for duplicate detection
  for (const req of parsed.requirements) {
    if (req.category === "missing") {
      seenMissingDescriptions.add(req.description.trim().toLowerCase());
    }
  }

  parsed.requirements.forEach((req, idx) => {
    const idStr = String(idx);

    if (req.category === "missing") {
      verified.push({
        req_key: "",
        kind: req.kind,
        description: req.description,
        category: "missing",
        evidence_quote: null,
        clarification_note:
          req.clarification_note?.trim() || "Information not provided in request.",
      });
      return;
    }

    const hasQuote = Boolean(req.evidence_quote?.trim());
    const quoteMatched = hasQuote && !unmatchedSet.has(idStr);

    if (!quoteMatched) {
      downgradedCount += 1;
      const normDesc = req.description.trim().toLowerCase();
      if (seenMissingDescriptions.has(normDesc)) {
        return; // drop duplicate after downgrade
      }
      seenMissingDescriptions.add(normDesc);
      verified.push({
        req_key: "",
        kind: req.kind,
        description: req.description,
        category: "missing",
        evidence_quote: null,
        clarification_note:
          req.clarification_note?.trim() ||
          "Supporting quote could not be verified in the original request.",
      });
      return;
    }

    verified.push({
      req_key: "",
      kind: req.kind,
      description: req.description,
      category: req.category,
      evidence_quote: req.evidence_quote!.trim(),
      clarification_note:
        req.category === "unclear"
          ? req.clarification_note?.trim() || "Clarification needed from client."
          : req.clarification_note?.trim() || null,
    });
  });

  // Assign sequential R1..Rn keys
  const numbered = verified.map((r, i) => ({
    ...r,
    req_key: `R${i + 1}`,
  }));

  const warnings: string[] = [];
  if (downgradedCount > 0) {
    warnings.push(
      downgradedCount === 1
        ? "1 quote could not be verified and was moved to Missing."
        : `${downgradedCount} quotes could not be verified and were moved to Missing.`
    );
  }

  return {
    overview: parsed.overview,
    vague_terms: parsed.vague_terms,
    decisions: parsed.unresolved_decisions,
    requirements: numbered,
    warnings,
  };
}

/**
 * Pure test-friendly runner that executes the JSON pipeline with a supplied caller
 * and applies verifyAnalyseOutput.
 */
export async function runAnalyseWithCaller(
  originalRequest: string,
  callModel: ModelCaller
): Promise<VerifiedAnalyseResult> {
  const parsed = await runJsonPipeline(
    buildAnalysePrompt(originalRequest),
    AnalyseOutputSchema,
    {
      task: "analyse",
      callModel,
    }
  );
  return verifyAnalyseOutput(originalRequest, parsed);
}
