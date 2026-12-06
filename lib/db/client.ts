import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Error thrown by database query helpers with operation context and optional Postgres code.
 */
export class DbError extends Error {
  readonly code?: string;
  readonly details?: string;

  constructor(
    message: string,
    options?: { code?: string; details?: string }
  ) {
    super(message);
    this.name = 'DbError';
    this.code = options?.code;
    this.details = options?.details;
  }
}

interface PostgrestErrorLike {
  message: string;
  code?: string;
  details?: string;
}

const globalForSupabase = globalThis as unknown as {
  __briefReadySupabase?: SupabaseClient;
};

/**
 * Returns a server-only Supabase client authenticated with the service-role key.
 * Never import or call this from browser/client code.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== 'undefined') {
    throw new Error('getSupabaseAdmin() must only be called on the server');
  }

  if (globalForSupabase.__briefReadySupabase) {
    return globalForSupabase.__briefReadySupabase;
  }

  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables'
    );
  }

  const client = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  if (process.env.NODE_ENV !== 'production') {
    globalForSupabase.__briefReadySupabase = client;
  }

  return client;
}

/**
 * Unwraps a Supabase query response expected to return data, throwing DbError on failure.
 */
export function unwrap<T>(
  result: { data: T | null; error: PostgrestErrorLike | null },
  context: string
): T {
  if (result.error) {
    throw new DbError(`${context}: ${result.error.message}`, {
      code: result.error.code,
      details: result.error.details,
    });
  }
  if (result.data === null) {
    throw new DbError(`${context}: no data returned`);
  }
  return result.data;
}

/**
 * Unwraps a Supabase maybeSingle() query response, returning null when no row matches.
 */
export function unwrapNullable<T>(
  result: { data: T | null; error: PostgrestErrorLike | null },
  context: string
): T | null {
  if (result.error) {
    throw new DbError(`${context}: ${result.error.message}`, {
      code: result.error.code,
      details: result.error.details,
    });
  }
  return result.data;
}

/**
 * Asserts a Supabase mutation with no returned payload succeeded.
 */
export function assertOk(
  result: { error: PostgrestErrorLike | null },
  context: string
): void {
  if (result.error) {
    throw new DbError(`${context}: ${result.error.message}`, {
      code: result.error.code,
      details: result.error.details,
    });
  }
}
