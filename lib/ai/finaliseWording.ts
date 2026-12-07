import { z } from "zod";
import type {
  FinalBriefContent,
  RequirementCategory,
  ScopeOutcome,
} from "../db/types.ts";

export const FINAL_BRIEF_HEADINGS = [
  "Scope",
  "Deliverables",
  "Constraints",
  "Timeline",
  "Responsibilities",
  "Out of scope",
  "Open items",
] as const;

export type FinalBriefHeading = (typeof FINAL_BRIEF_HEADINGS)[number];

export const FinaliseWordingItemSchema = z.object({
  text: z.string().trim().min(1),
  requirement_ids: z.array(z.string().trim().min(1)).min(1),
});

export const FinaliseWordingSectionSchema = z.object({
  heading: z.enum(FINAL_BRIEF_HEADINGS),
  items: z.array(FinaliseWordingItemSchema).min(1),
});

export const FinaliseWordingOutputSchema = z.object({
  title: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  sections: z.array(FinaliseWordingSectionSchema).min(1),
});

export type FinaliseWordingOutput = z.infer<typeof FinaliseWordingOutputSchema>;

export const FINALISE_WORDING_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["title", "summary", "sections"],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["heading", "items"],
        properties: {
          heading: {
            type: "string",
            enum: [...FINAL_BRIEF_HEADINGS],
          },
          items: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["text", "requirement_ids"],
              properties: {
                text: { type: "string" },
                requirement_ids: {
                  type: "array",
                  minItems: 1,
                  items: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
  },
};

export interface FinaliseWordingRequirement {
  id: string;
  req_key: string;
  kind: string;
  description: string;
  category: RequirementCategory;
  scope_outcome: ScopeOutcome;
  evidence_quote: string | null;
  evidence_source: string;
  is_new_scope: boolean;
}

export interface FinaliseWordingInput {
  projectName: string;
  clientName: string | null;
  overview: string | null;
  requirements: FinaliseWordingRequirement[];
}

export function buildFinaliseWordingPrompt(input: FinaliseWordingInput): string {
  const reqLines = input.requirements.map((r) => {
    const parts = [
      `${r.req_key}`,
      `kind=${r.kind}`,
      `category=${r.category}`,
      `scope=${r.scope_outcome}`,
      r.is_new_scope ? "new_scope=true" : null,
      `text="${r.description}"`,
      r.evidence_quote ? `quote="${r.evidence_quote}" (${r.evidence_source})` : null,
    ].filter(Boolean);
    return `- ${parts.join(" | ")}`;
  });

  return [
    "You are drafting a clean, professional final project brief from verified requirements.",
    "This is wording only. Never invent features, numbers, dates, or proper nouns not present in the source requirements.",
    "Return JSON only matching the schema.",
    "",
    "Rules:",
    "1. Every item MUST include non-empty requirement_ids referencing keys from the list below (e.g. R1, R2).",
    "2. Every active 'confirmed' requirement MUST appear at least once in Scope, Deliverables, Constraints, Timeline, or Responsibilities.",
    "3. Active 'unclear' or 'missing' requirements MUST appear ONLY under 'Open items', phrased as 'To be confirmed: ...'.",
    "4. Requirements with scope='not_required' or scope='removed_by_client' MUST appear ONLY under 'Out of scope'.",
    "5. Any numbers or proper nouns in your summary and items MUST appear in the project name or source requirements below.",
    "6. Omit empty sections.",
    "",
    `Project: ${input.projectName}`,
    input.clientName ? `Client: ${input.clientName}` : null,
    input.overview ? `Overview: ${input.overview}` : null,
    "",
    "Requirements:",
    ...reqLines,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

function extractNumbers(text: string): string[] {
  return text.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
}

export function validateFinaliseWordingSemantics(
  input: FinaliseWordingInput,
  output: FinaliseWordingOutput
): string | null {
  const reqByKey = new Map(
    input.requirements.map((r) => [r.req_key.toUpperCase(), r])
  );

  const sourceCorpus = [
    input.projectName,
    input.clientName ?? "",
    input.overview ?? "",
    ...input.requirements.flatMap((r) => [
      r.req_key,
      r.description,
      r.evidence_quote ?? "",
    ]),
  ]
    .join(" ")
    .toLowerCase();

  const coveredActiveConfirmed = new Set<string>();

  for (const num of extractNumbers(output.summary)) {
    if (!sourceCorpus.includes(num)) {
      return `Summary mentions number "${num}" not present in source requirements.`;
    }
  }

  for (const section of output.sections) {
    for (const item of section.items) {
      if (item.requirement_ids.length === 0) {
        return `Item "${item.text}" in "${section.heading}" has no requirement_ids.`;
      }

      for (const num of extractNumbers(item.text)) {
        if (!sourceCorpus.includes(num)) {
          return `Item "${item.text}" mentions number "${num}" not present in source requirements.`;
        }
      }

      for (const rawKey of item.requirement_ids) {
        const key = rawKey.toUpperCase();
        const req = reqByKey.get(key);
        if (!req) {
          return `Unknown requirement_id "${rawKey}" in "${section.heading}".`;
        }

        const isOutOfScope = req.scope_outcome !== "active";
        const isOpen = req.scope_outcome === "active" && req.category !== "confirmed";

        if (isOutOfScope && section.heading !== "Out of scope") {
          return `${key} is ${req.scope_outcome} and must appear only under "Out of scope".`;
        }
        if (isOpen && section.heading !== "Open items") {
          return `${key} is ${req.category} and must appear only under "Open items".`;
        }
        if (
          !isOutOfScope &&
          !isOpen &&
          (section.heading === "Out of scope" || section.heading === "Open items")
        ) {
          return `${key} is active and confirmed and should not be under "${section.heading}".`;
        }
        if (!isOutOfScope && !isOpen) {
          coveredActiveConfirmed.add(key);
        }
      }
    }
  }

  for (const req of input.requirements) {
    if (req.scope_outcome === "active" && req.category === "confirmed") {
      if (!coveredActiveConfirmed.has(req.req_key.toUpperCase())) {
        return `Active confirmed requirement ${req.req_key} is missing from the brief.`;
      }
    }
  }

  return null;
}

export function normalizeFinaliseWordingContent(
  input: FinaliseWordingInput,
  output: FinaliseWordingOutput
): FinalBriefContent {
  const reqByKey = new Map(
    input.requirements.map((r) => [r.req_key.toUpperCase(), r])
  );

  const sectionMap = new Map<FinalBriefHeading, FinalBriefContent["sections"][number]>();
  for (const heading of FINAL_BRIEF_HEADINGS) {
    sectionMap.set(heading, { heading, title: heading, items: [] });
  }

  const coveredConfirmed = new Set<string>();
  const coveredOpen = new Set<string>();
  const coveredOut = new Set<string>();

  for (const section of output.sections) {
    for (const item of section.items) {
      const validKeys = Array.from(
        new Set(
          item.requirement_ids
            .map((k) => k.toUpperCase())
            .filter((k) => reqByKey.has(k))
        )
      );
      if (validKeys.length === 0) continue;

      const confirmedKeys = validKeys.filter((k) => {
        const r = reqByKey.get(k)!;
        return r.scope_outcome === "active" && r.category === "confirmed";
      });
      if (confirmedKeys.length > 0 && section.heading !== "Out of scope" && section.heading !== "Open items") {
        confirmedKeys.forEach((k) => coveredConfirmed.add(k));
        const firstReq = reqByKey.get(confirmedKeys[0])!;
        sectionMap.get(section.heading)!.items.push({
          text: item.text.trim(),
          requirement_id: firstReq.id,
          requirement_ids: confirmedKeys,
          req_key: confirmedKeys.join(", "),
        });
      }

      const openKeys = validKeys.filter((k) => {
        const r = reqByKey.get(k)!;
        return r.scope_outcome === "active" && r.category !== "confirmed";
      });
      for (const k of openKeys) {
        if (!coveredOpen.has(k)) {
          coveredOpen.add(k);
          const r = reqByKey.get(k)!;
          const text = item.text.trim().toLowerCase().startsWith("to be confirmed")
            ? item.text.trim()
            : `To be confirmed: ${r.description}`;
          sectionMap.get("Open items")!.items.push({
            text,
            requirement_id: r.id,
            requirement_ids: [k],
            req_key: k,
          });
        }
      }

      const outKeys = validKeys.filter((k) => reqByKey.get(k)!.scope_outcome !== "active");
      for (const k of outKeys) {
        if (!coveredOut.has(k)) {
          coveredOut.add(k);
          const r = reqByKey.get(k)!;
          sectionMap.get("Out of scope")!.items.push({
            text:
              section.heading === "Out of scope"
                ? item.text.trim()
                : r.description,
            requirement_id: r.id,
            requirement_ids: [k],
            req_key: k,
          });
        }
      }
    }
  }

  // Ensure every requirement appears in its proper bucket.
  for (const r of input.requirements) {
    const key = r.req_key.toUpperCase();
    if (r.scope_outcome !== "active") {
      if (!coveredOut.has(key)) {
        sectionMap.get("Out of scope")!.items.push({
          text: r.description,
          requirement_id: r.id,
          requirement_ids: [key],
          req_key: key,
        });
      }
    } else if (r.category !== "confirmed") {
      if (!coveredOpen.has(key)) {
        sectionMap.get("Open items")!.items.push({
          text: `To be confirmed: ${r.description}`,
          requirement_id: r.id,
          requirement_ids: [key],
          req_key: key,
        });
      }
    } else if (!coveredConfirmed.has(key)) {
      sectionMap.get("Scope")!.items.push({
        text: r.description,
        requirement_id: r.id,
        requirement_ids: [key],
        req_key: key,
      });
    }
  }

  return {
    title: output.title.trim(),
    summary: output.summary.trim(),
    overview: output.summary.trim(),
    sections: Array.from(sectionMap.values()).filter((s) => s.items.length > 0),
  };
}

export function renderFinalBriefMarkdown(
  content: FinalBriefContent,
  fallbackTitle = "Project Brief"
): string {
  const lines: string[] = [`# ${content.title || fallbackTitle}`, ""];
  const summary = content.summary ?? content.overview;
  if (summary) {
    lines.push(summary, "");
  }
  for (const section of content.sections ?? []) {
    const heading = section.heading ?? section.title ?? "Section";
    lines.push(`## ${heading}`, "");
    for (const item of section.items ?? []) {
      const keys = item.requirement_ids?.join(", ") || item.req_key;
      const prefix = keys ? `**${keys}** — ` : "";
      lines.push(`- ${prefix}${item.text}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim();
}
