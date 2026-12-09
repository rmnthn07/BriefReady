import 'server-only';
import type { ZodType } from "zod";

export class AiValidationError extends Error {
  readonly task: string;
  readonly attempts: number;

  constructor(message: string, options: { task: string; attempts: number }) {
    super(message);
    this.name = "AiValidationError";
    this.task = options.task;
    this.attempts = options.attempts;
  }
}

export class UpstreamAiError extends Error {
  readonly statusCode: number;
  readonly provider: string;

  constructor(message: string, options: { statusCode: number; provider: string }) {
    super(message);
    this.name = "UpstreamAiError";
    this.statusCode = options.statusCode;
    this.provider = options.provider;
  }
}

export interface PromptPair {
  system: string;
  user: string;
}

export interface TokenUsage {
  promptTokens?: number;
  responseTokens?: number;
}

export type ModelCallOutput =
  | string
  | {
      text: string;
      usage?: TokenUsage;
    };

export type ModelCaller = (prompt: PromptPair) => Promise<ModelCallOutput>;

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1).trim();
  }
  return trimmed;
}

function isTruncatedJson(text: string, errMessage: string): boolean {
  if (!text) return true;
  if (/unexpected end of json/i.test(errMessage)) return true;
  const openBraces = (text.match(/\{/g) ?? []).length;
  const closeBraces = (text.match(/\}/g) ?? []).length;
  return openBraces > closeBraces;
}

function toPromptPair(prompt: string | PromptPair): PromptPair {
  return typeof prompt === "string" ? { system: "", user: prompt } : prompt;
}

/**
 * Pure JSON generation pipeline:
 * call -> parse JSON -> Zod validate -> semantic validate ->
 * on failure retry once with the validation error appended as one extra user line ->
 * on second failure throw AiValidationError.
 */
export async function runJsonPipeline<T>(
  prompt: string | PromptPair,
  zodSchema: ZodType<T>,
  options: {
    task: string;
    callModel: ModelCaller;
    semanticValidate?: (value: T) => void;
    onUsage?: (usage: TokenUsage) => void;
  }
): Promise<T> {
  const basePrompt = toPromptPair(prompt);
  let currentPrompt: PromptPair = basePrompt;
  let lastError = "Unknown AI validation failure";

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const result = await options.callModel(currentPrompt);
      const raw = typeof result === "string" ? result : result.text;
      if (typeof result !== "string" && result.usage && options.onUsage) {
        options.onUsage(result.usage);
      }

      const jsonText = extractJsonText(raw);

      let parsedUnknown: unknown;
      try {
        parsedUnknown = JSON.parse(jsonText);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Invalid JSON";
        if (isTruncatedJson(jsonText, msg)) {
          throw new Error(`JSON truncated error: ${msg}`);
        }
        throw new Error(`JSON parse error: ${msg}`);
      }

      const zodResult = zodSchema.safeParse(parsedUnknown);
      if (!zodResult.success) {
        const issues = zodResult.error.issues
          .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
          .join("; ");
        throw new Error(`Schema validation error: ${issues}`);
      }

      if (options.semanticValidate) {
        options.semanticValidate(zodResult.data);
      }

      return zodResult.data;
    } catch (err) {
      if (err instanceof UpstreamAiError) {
        throw err;
      }
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt === 1) {
        currentPrompt = {
          system: basePrompt.system,
          user: `${basePrompt.user}\nPrevious output failed validation: ${lastError}. Fix only these and return the full JSON.`,
        };
      }
    }
  }

  throw new AiValidationError(
    `AI task "${options.task}" failed after 2 attempts: ${lastError}`,
    { task: options.task, attempts: 2 }
  );
}
