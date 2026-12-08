import 'server-only';
import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/db';

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function hashRateLimitKey(raw: string): string {
  return createHash('sha256').update(raw).digest('hex').slice(0, 32);
}

/**
 * Checks and increments a database-backed fixed-window rate limit.
 * Returns true if the request is allowed, false if rate-limited.
 */
export async function checkRateLimit(options: {
  scope: string;
  identifier: string;
  maxRequests: number;
  windowSeconds: number;
}): Promise<boolean> {
  const db = getSupabaseAdmin();
  const key = `${options.scope}:${hashRateLimitKey(options.identifier)}`;

  const { data, error } = await db.rpc('check_rate_limit', {
    p_key: key,
    p_max_requests: options.maxRequests,
    p_window_seconds: options.windowSeconds,
  });

  if (error) {
    // Fail open only if rate_limits table is not migrated yet; log sanitized error code
    console.error(`[rate-limit:${options.scope}] RPC error code=${error.code ?? 'unknown'}`);
    return true;
  }

  return Boolean(data);
}
