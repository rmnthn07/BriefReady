import "server-only";
import { z } from "zod";

const emptyToUndefined = (val: unknown) => {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const envSchema = z
  .object({
    SUPABASE_URL: z.preprocess(
      emptyToUndefined,
      z
        .string({ error: "SUPABASE_URL is required" })
        .url("SUPABASE_URL must be a valid URL")
    ),
    SUPABASE_SERVICE_ROLE_KEY: z.preprocess(
      emptyToUndefined,
      z
        .string({ error: "SUPABASE_SERVICE_ROLE_KEY is required" })
        .min(1, "SUPABASE_SERVICE_ROLE_KEY is required")
    ),
    LLM_PROVIDER: z.preprocess(
      (v) => {
        const s = emptyToUndefined(v);
        return s ? s.toLowerCase() : "gemini";
      },
      z.enum(["gemini", "groq"], {
        error: "LLM_PROVIDER must be 'gemini' or 'groq'",
      })
    ),
    LLM_MODEL: z.preprocess(emptyToUndefined, z.string().optional()),
    LLM_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    GROQ_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    SESSION_SECRET: z.preprocess(
      emptyToUndefined,
      z
        .string({ error: "SESSION_SECRET is required" })
        .min(32, "SESSION_SECRET must be at least 32 characters")
    ),
    REGISTRATION_CODE: z.preprocess(emptyToUndefined, z.string().optional()),
    APP_BASE_URL: z.preprocess(
      emptyToUndefined,
      z.string().url("APP_BASE_URL must be a valid URL").optional()
    ),
  })
  .superRefine((data, ctx) => {
    if (data.LLM_PROVIDER === "gemini" && !data.LLM_API_KEY && !data.GEMINI_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["LLM_API_KEY"],
        message: "LLM_API_KEY (or GEMINI_API_KEY) is required when LLM_PROVIDER=gemini",
      });
    }
    if (data.LLM_PROVIDER === "groq" && !data.LLM_API_KEY && !data.GROQ_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["LLM_API_KEY"],
        message: "LLM_API_KEY (or GROQ_API_KEY) is required when LLM_PROVIDER=groq",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

function formatMissingEnvError(error: z.ZodError): Error {
  const names = Array.from(
    new Set(
      error.issues.map((issue) =>
        issue.path.length > 0 ? String(issue.path[0]) : "UNKNOWN"
      )
    )
  );
  return new Error(
    `Missing or invalid server environment variables: ${names.join(", ")}. Check .env.example for required names.`
  );
}

/**
 * Validates and returns typed server-only environment variables.
 * Never logs or includes secret values in error messages.
 */
export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw formatMissingEnvError(parsed.error);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

/**
 * Validates environment variables at server startup.
 * Skips throwing only during Next.js static build phase when runtime secrets may not be injected yet.
 */
export function validateEnvOnStartup(): void {
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return;
  }
  getEnv();
}
