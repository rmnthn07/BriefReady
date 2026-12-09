import "server-only";
import type { ZodType } from "zod";
import { getEnv } from "@/lib/env";
import {
  AiValidationError,
  UpstreamAiError,
  runJsonPipeline,
  type PromptPair,
  type TokenUsage,
} from "./pipeline";

const AI_FETCH_TIMEOUT_MS = 25_000;

export { AiValidationError, UpstreamAiError };

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

interface ProviderSettings {
  temperature: number;
  maxOutputTokens: number;
  jsonSchema?: Record<string, unknown>;
  schemaName: string;
}

interface ProviderResponse {
  provider: "gemini" | "groq";
  text: string;
  usage?: TokenUsage;
}

const TASK_DEFAULTS: Record<string, { temperature: number; maxOutputTokens: number }> = {
  analyse: { temperature: 0, maxOutputTokens: 1500 },
  question: { temperature: 0.3, maxOutputTokens: 300 },
  reconcile: { temperature: 0, maxOutputTokens: 1500 },
  finalise_wording: { temperature: 0, maxOutputTokens: 1500 },
};

/**
 * Converts a strict JSON Schema object (with `additionalProperties` and `["string", "null"]`)
 * into Gemini's OpenAPI 3.0 `responseSchema` format (`nullable: true`, uppercase types, no `additionalProperties`).
 */
export function toGeminiSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(schema)) {
    if (key === "additionalProperties") continue;

    if (key === "type") {
      if (Array.isArray(value)) {
        const nonNull = value.filter((v) => v !== "null");
        if (value.includes("null")) out.nullable = true;
        if (nonNull.length > 0) out.type = String(nonNull[0]).toUpperCase();
      } else if (typeof value === "string") {
        out.type = value.toUpperCase();
      }
      continue;
    }

    if (key === "properties" && value && typeof value === "object" && !Array.isArray(value)) {
      const props: Record<string, unknown> = {};
      for (const [propKey, propVal] of Object.entries(value as Record<string, unknown>)) {
        props[propKey] =
          propVal && typeof propVal === "object" && !Array.isArray(propVal)
            ? toGeminiSchema(propVal as Record<string, unknown>)
            : propVal;
      }
      out.properties = props;
      continue;
    }

    if (key === "items" && value && typeof value === "object" && !Array.isArray(value)) {
      out.items = toGeminiSchema(value as Record<string, unknown>);
      continue;
    }

    out[key] = value;
  }

  return out;
}

async function callGemini(
  prompt: PromptPair,
  model: string,
  settings: ProviderSettings
): Promise<ProviderResponse> {
  const env = getEnv();
  const apiKey = (env.LLM_PROVIDER === "gemini" ? env.LLM_API_KEY : undefined) ?? env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY");
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const generationConfig: Record<string, unknown> = {
    temperature: settings.temperature,
    maxOutputTokens: settings.maxOutputTokens,
    responseMimeType: "application/json",
  };
  if (settings.jsonSchema) {
    generationConfig.responseSchema = toGeminiSchema(settings.jsonSchema);
  }

  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: prompt.user }] }],
    generationConfig,
  };
  if (prompt.system) {
    body.systemInstruction = { parts: [{ text: prompt.system }] };
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(AI_FETCH_TIMEOUT_MS),
  });

  if (!res.ok) {
    if (res.status === 429 || res.status === 503) {
      throw new UpstreamAiError(`Gemini API ${res.status}`, {
        statusCode: res.status,
        provider: "gemini",
      });
    }
    throw new UpstreamAiError(`Gemini API ${res.status}`, {
      statusCode: 502,
      provider: "gemini",
    });
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
  };

  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini returned an empty response");
  }

  return {
    provider: "gemini",
    text,
    usage: {
      promptTokens: json.usageMetadata?.promptTokenCount,
      responseTokens: json.usageMetadata?.candidatesTokenCount,
    },
  };
}

async function callGroq(
  prompt: PromptPair,
  model: string,
  settings: ProviderSettings
): Promise<ProviderResponse> {
  const env = getEnv();
  const apiKey = (env.LLM_PROVIDER === "groq" ? env.LLM_API_KEY : undefined) ?? env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY");
  }

  const responseFormat = settings.jsonSchema
    ? {
      type: "json_schema",
      json_schema: {
        name: settings.schemaName,
        strict: true,
        schema: settings.jsonSchema,
      },
    }
    : { type: "json_object" };

  const messages: Array<{ role: "system" | "user"; content: string }> = [];
  if (prompt.system) {
    messages.push({ role: "system", content: prompt.system });
  }
  messages.push({ role: "user", content: prompt.user });

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(AI_FETCH_TIMEOUT_MS),
    body: JSON.stringify({
      model,
      temperature: settings.temperature,
      max_tokens: settings.maxOutputTokens,
      ...(model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
      response_format: responseFormat,
      messages,
    }),
  });

  if (!res.ok) {
    if (res.status === 429 || res.status === 503) {
      throw new UpstreamAiError(`Groq API ${res.status}`, {
        statusCode: res.status,
        provider: "groq",
      });
    }
    throw new UpstreamAiError(`Groq API ${res.status}`, {
      statusCode: 502,
      provider: "groq",
    });
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
    };
  };

  const text = json.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error("Groq returned an empty response");
  }

  return {
    provider: "groq",
    text,
    usage: {
      promptTokens: json.usage?.prompt_tokens,
      responseTokens: json.usage?.completion_tokens,
    },
  };
}

async function callConfiguredProvider(
  prompt: PromptPair,
  _task: string,
  settings: ProviderSettings
): Promise<ProviderResponse> {
  const env = getEnv();
  const provider = env.LLM_PROVIDER;
  const configuredModel = env.LLM_MODEL;

  let response: ProviderResponse;
  if (provider === "groq") {
    response = await callGroq(prompt, configuredModel || DEFAULT_GROQ_MODEL, settings);
  } else {
    try {
      response = await callGemini(
        prompt,
        configuredModel || DEFAULT_GEMINI_MODEL,
        settings
      );
    } catch (primaryErr) {
      if (env.GROQ_API_KEY) {
        response = await callGroq(prompt, DEFAULT_GROQ_MODEL, settings);
      } else {
        throw primaryErr;
      }
    }
  }

  return response;
}

/**
 * Server-only structured JSON generator using LLM_PROVIDER / LLM_MODEL
 * (Gemini primary, Groq openai/gpt-oss-120b fallback).
 */
export async function generateJson<T>(
  prompt: string | PromptPair,
  zodSchema: ZodType<T>,
  options: {
    task: string;
    jsonSchema?: Record<string, unknown>;
    temperature?: number;
    maxOutputTokens?: number;
    semanticValidate?: (value: T) => void;
  }
): Promise<T> {
  const defaults = TASK_DEFAULTS[options.task] ?? {
    temperature: 0,
    maxOutputTokens: 1500,
  };
  const settings: ProviderSettings = {
    temperature: options.temperature ?? defaults.temperature,
    maxOutputTokens: options.maxOutputTokens ?? defaults.maxOutputTokens,
    jsonSchema: options.jsonSchema,
    schemaName: options.task,
  };

  return runJsonPipeline(prompt, zodSchema, {
    task: options.task,
    semanticValidate: options.semanticValidate,
    callModel: (p) => callConfiguredProvider(p, options.task, settings),
  });
}
