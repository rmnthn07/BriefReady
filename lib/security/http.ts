import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import type { ZodType } from 'zod';

const DEFAULT_MAX_BODY_BYTES = 128 * 1024; // 128 KB

export type ParseBodyResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

/**
 * Reads, size-limits, parses, and Zod-validates a JSON request body.
 */
export async function parseJsonBody<T>(
  request: NextRequest,
  schema: ZodType<T>,
  options?: { maxBytes?: number; invalidMessage?: string }
): Promise<ParseBodyResult<T>> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BODY_BYTES;
  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Request payload is too large.' },
          { status: 413 }
        ),
      };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unable to read request body.' },
        { status: 400 }
      ),
    };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Request payload is too large.' },
        { status: 413 }
      ),
    };
  }

  let rawJson: unknown = {};
  if (rawText.trim().length > 0) {
    try {
      rawJson = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Invalid JSON request body.' },
          { status: 400 }
        ),
      };
    }
  }

  const parsed = schema.safeParse(rawJson);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: options?.invalidMessage ?? 'Invalid request payload.' },
        { status: 400 }
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

/**
 * Logs only sanitized error metadata (never secrets, tokens, cookies, or full request bodies).
 */
export function safeLogError(context: string, err: unknown): void {
  if (err && typeof err === 'object') {
    const name = 'name' in err ? String((err as { name?: unknown }).name ?? 'Error') : 'Error';
    const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
    const msg = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
    const safeMsg = msg.slice(0, 200);
    console.error(`[${context}] ${name}${code ? ` (${code})` : ''}: ${safeMsg}`);
    return;
  }
  console.error(`[${context}] Unknown error`);
}
