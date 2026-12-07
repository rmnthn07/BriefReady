import { assertOk, getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type {
  BuilderRow,
  BuilderSessionRow,
  PublicBuilder,
} from '../types';

const PUBLIC_BUILDER_COLUMNS =
  'id, email, display_name, is_active, created_at, last_login_at';

/**
 * Creates a new builder account with a pre-hashed password (argon2id or bcrypt).
 */
export async function createBuilder(input: {
  email: string;
  displayName: string;
  passwordHash: string;
}): Promise<PublicBuilder> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .insert({
      email: input.email.trim(),
      display_name: input.displayName.trim(),
      password_hash: input.passwordHash,
    })
    .select(PUBLIC_BUILDER_COLUMNS)
    .single();

  return unwrap<PublicBuilder>(result, 'createBuilder');
}

/**
 * Looks up a builder by email (case-insensitive via citext), including password_hash
 * for login verification. Returns null if not found.
 */
export async function getBuilderByEmailForAuth(
  email: string
): Promise<BuilderRow | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .select('*')
    .eq('email', email.trim())
    .maybeSingle();

  return unwrapNullable<BuilderRow>(result, 'getBuilderByEmailForAuth');
}

/**
 * Fetches a builder's public profile by ID (omits password_hash).
 */
export async function getBuilderById(
  builderId: string
): Promise<PublicBuilder | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .select(PUBLIC_BUILDER_COLUMNS)
    .eq('id', builderId)
    .maybeSingle();

  return unwrapNullable<PublicBuilder>(result, 'getBuilderById');
}

/**
 * Updates a builder's display name or email.
 */
export async function updateBuilderProfile(
  builderId: string,
  patch: { displayName?: string; email?: string }
): Promise<PublicBuilder> {
  const db = getSupabaseAdmin();
  const updates: Record<string, unknown> = {};
  if (patch.displayName !== undefined) {
    updates.display_name = patch.displayName.trim();
  }
  if (patch.email !== undefined) {
    updates.email = patch.email.trim();
  }

  const result = await db
    .from('builders')
    .update(updates)
    .eq('id', builderId)
    .select(PUBLIC_BUILDER_COLUMNS)
    .single();

  return unwrap<PublicBuilder>(result, 'updateBuilderProfile');
}

/**
 * Updates a builder's password hash (call after verifying old password or reset flow).
 */
export async function updateBuilderPasswordHash(
  builderId: string,
  passwordHash: string
): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .update({ password_hash: passwordHash })
    .eq('id', builderId);

  assertOk(result, 'updateBuilderPasswordHash');
}

/**
 * Records the timestamp of the builder's most recent successful login.
 */
export async function touchBuilderLastLogin(builderId: string): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .update({ last_login_at: new Date().toISOString() })
    .eq('id', builderId);

  assertOk(result, 'touchBuilderLastLogin');
}

/**
 * Marks all notifications as seen for the given builder.
 */
export async function markBuilderNotificationsSeen(
  builderId: string
): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .update({ notifications_seen_at: new Date().toISOString() })
    .eq('id', builderId);

  assertOk(result, 'markBuilderNotificationsSeen');
}

/**
 * Activates or deactivates a builder account (builders are never hard-deleted).
 */
export async function setBuilderActive(
  builderId: string,
  isActive: boolean
): Promise<PublicBuilder> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .update({ is_active: isActive })
    .eq('id', builderId)
    .select(PUBLIC_BUILDER_COLUMNS)
    .single();

  return unwrap<PublicBuilder>(result, 'setBuilderActive');
}

/**
 * Creates a new builder session storing only the SHA-256 hash of the session token.
 */
export async function createBuilderSession(input: {
  builderId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string | null;
}): Promise<BuilderSessionRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builder_sessions')
    .insert({
      builder_id: input.builderId,
      token_hash: input.tokenHash,
      expires_at: input.expiresAt.toISOString(),
      user_agent: input.userAgent ?? null,
    })
    .select('*')
    .single();

  return unwrap<BuilderSessionRow>(result, 'createBuilderSession');
}

/**
 * Resolves an active, non-revoked, non-expired session and its active builder.
 * Returns null if the token is missing, revoked, expired, or the builder is inactive.
 */
export async function getActiveSessionWithBuilder(tokenHash: string): Promise<{
  session: BuilderSessionRow;
  builder: PublicBuilder;
} | null> {
  const db = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  const sessionResult = await db
    .from('builder_sessions')
    .select('*')
    .eq('token_hash', tokenHash)
    .eq('revoked', false)
    .gt('expires_at', nowIso)
    .maybeSingle();

  const session = unwrapNullable<BuilderSessionRow>(
    sessionResult,
    'getActiveSessionWithBuilder:session'
  );
  if (!session) return null;

  const builderResult = await db
    .from('builders')
    .select(PUBLIC_BUILDER_COLUMNS)
    .eq('id', session.builder_id)
    .eq('is_active', true)
    .maybeSingle();

  const builder = unwrapNullable<PublicBuilder>(
    builderResult,
    'getActiveSessionWithBuilder:builder'
  );
  if (!builder) return null;

  return { session, builder };
}

/**
 * Revokes a single session by its token hash (logout).
 */
export async function revokeBuilderSession(tokenHash: string): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builder_sessions')
    .update({ revoked: true })
    .eq('token_hash', tokenHash);

  assertOk(result, 'revokeBuilderSession');
}

/**
 * Revokes all sessions for a builder (e.g., password change or account deactivation).
 */
export async function revokeAllBuilderSessions(builderId: string): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builder_sessions')
    .update({ revoked: true })
    .eq('builder_id', builderId)
    .eq('revoked', false);

  assertOk(result, 'revokeAllBuilderSessions');
}
