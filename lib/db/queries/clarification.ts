import { assertOk, getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type {
  AnswerType,
  QuestionPriority,
  QuestionRow,
  QuestionSource,
  ResponseRow,
  ShareLinkKind,
  ShareLinkRow,
} from '../types';

/**
 * Lists all clarification questions for a project ordered by position.
 */
export async function listProjectQuestions(
  projectId: string
): Promise<QuestionRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('questions')
    .select('*')
    .eq('project_id', projectId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });

  return unwrap<QuestionRow[]>(result, 'listProjectQuestions');
}

/**
 * Fetches specific questions by ID for a client share link (allow-listed fields can be projected in route).
 */
export async function listQuestionsByIds(
  questionIds: string[]
): Promise<QuestionRow[]> {
  if (questionIds.length === 0) return [];
  const db = getSupabaseAdmin();
  const result = await db
    .from('questions')
    .select('*')
    .in('id', questionIds)
    .order('position', { ascending: true });

  return unwrap<QuestionRow[]>(result, 'listQuestionsByIds');
}

/**
 * Creates a clarification question (manual or accepted AI draft).
 */
export async function createQuestion(input: {
  projectId: string;
  requirementId: string;
  text: string;
  context?: string | null;
  answerType?: AnswerType;
  options?: string[];
  isRequired?: boolean;
  priority?: QuestionPriority;
  source?: QuestionSource;
  builderIntent?: string | null;
  position?: number;
}): Promise<QuestionRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('questions')
    .insert({
      project_id: input.projectId,
      requirement_id: input.requirementId,
      text: input.text,
      context: input.context ?? null,
      answer_type: input.answerType ?? 'text',
      options: input.options ?? [],
      is_required: input.isRequired ?? true,
      priority: input.priority ?? 'medium',
      source: input.source ?? 'manual',
      builder_intent: input.builderIntent ?? null,
      position: input.position ?? 0,
    })
    .select('*')
    .single();

  return unwrap<QuestionRow>(result, 'createQuestion');
}

/**
 * Updates an existing clarification question.
 */
export async function updateQuestion(
  questionId: string,
  projectId: string,
  patch: {
    text?: string;
    context?: string | null;
    answerType?: AnswerType;
    options?: string[];
    isRequired?: boolean;
    priority?: QuestionPriority;
    position?: number;
  }
): Promise<QuestionRow | null> {
  const db = getSupabaseAdmin();
  const updates: Record<string, unknown> = {};

  if (patch.text !== undefined) updates.text = patch.text;
  if (patch.context !== undefined) updates.context = patch.context;
  if (patch.answerType !== undefined) updates.answer_type = patch.answerType;
  if (patch.options !== undefined) updates.options = patch.options;
  if (patch.isRequired !== undefined) updates.is_required = patch.isRequired;
  if (patch.priority !== undefined) updates.priority = patch.priority;
  if (patch.position !== undefined) updates.position = patch.position;

  const result = await db
    .from('questions')
    .update(updates)
    .eq('id', questionId)
    .eq('project_id', projectId)
    .select('*')
    .maybeSingle();

  return unwrapNullable<QuestionRow>(result, 'updateQuestion');
}

/**
 * Deletes a clarification question.
 */
export async function deleteQuestion(
  questionId: string,
  projectId: string
): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('questions')
    .delete()
    .eq('id', questionId)
    .eq('project_id', projectId);

  assertOk(result, 'deleteQuestion');
}

/**
 * Creates a token-based share link storing only the SHA-256 hash of the random token.
 */
export async function createShareLink(input: {
  projectId: string;
  tokenHash: string;
  kind: ShareLinkKind;
  round?: number;
  questionIds?: string[];
  expiresAt?: string | null;
}): Promise<ShareLinkRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('share_links')
    .insert({
      project_id: input.projectId,
      token_hash: input.tokenHash,
      kind: input.kind,
      round: input.round ?? 1,
      question_ids: input.questionIds ?? [],
      expires_at: input.expiresAt ?? null,
    })
    .select('*')
    .single();

  return unwrap<ShareLinkRow>(result, 'createShareLink');
}

/**
 * Resolves a share link by its SHA-256 token hash (returns null if missing, revoked, or expired).
 */
export async function getActiveShareLinkByTokenHash(
  tokenHash: string
): Promise<ShareLinkRow | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('share_links')
    .select('*')
    .eq('token_hash', tokenHash)
    .eq('revoked', false)
    .maybeSingle();

  const link = unwrapNullable<ShareLinkRow>(
    result,
    'getActiveShareLinkByTokenHash'
  );
  if (!link) return null;

  if (link.expires_at && new Date(link.expires_at) <= new Date()) {
    return null;
  }

  return link;
}

/**
 * Lists all share links for a project.
 */
export async function listProjectShareLinks(
  projectId: string
): Promise<ShareLinkRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('share_links')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });

  return unwrap<ShareLinkRow[]>(result, 'listProjectShareLinks');
}

/**
 * Revokes a share link so it can no longer be accessed by a client.
 */
export async function revokeShareLink(
  linkId: string,
  projectId: string
): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('share_links')
    .update({ revoked: true })
    .eq('id', linkId)
    .eq('project_id', projectId);

  assertOk(result, 'revokeShareLink');
}

/**
 * Saves client responses for a link and marks the link submitted.
 */
export async function saveClientResponses(
  linkId: string,
  answers: Array<{
    questionId: string | null;
    answerText?: string | null;
    selectedOptions?: string[];
    referenceUrls?: string[];
  }>
): Promise<ResponseRow[]> {
  const db = getSupabaseAdmin();

  const payload = answers.map((a) => ({
    link_id: linkId,
    question_id: a.questionId,
    answer_text: a.answerText ?? null,
    selected_options: a.selectedOptions ?? [],
    reference_urls: a.referenceUrls ?? [],
  }));

  const inserted =
    payload.length > 0
      ? unwrap<ResponseRow[]>(
          await db.from('responses').insert(payload).select('*'),
          'saveClientResponses:insert'
        )
      : [];

  const updateResult = await db
    .from('share_links')
    .update({ submitted_at: new Date().toISOString() })
    .eq('id', linkId);

  assertOk(updateResult, 'saveClientResponses:markSubmitted');
  return inserted;
}

/**
 * Lists all responses submitted through a specific share link.
 */
export async function listResponsesByLink(
  linkId: string
): Promise<ResponseRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('responses')
    .select('*')
    .eq('link_id', linkId)
    .order('created_at', { ascending: true });

  return unwrap<ResponseRow[]>(result, 'listResponsesByLink');
}
