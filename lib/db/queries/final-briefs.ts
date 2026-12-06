import { getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type {
  ApprovalActor,
  ApprovalEvent,
  ApprovalLogRow,
  ApprovalRole,
  FeedbackKind,
  FinalBriefContent,
  FinalBriefRow,
  FinalBriefStatus,
  VersionApprovalRow,
  VersionFeedbackRow,
} from '../types';

/**
 * Returns the single active (non-superseded) final-brief version for a project, or null.
 */
export async function getActiveFinalBrief(
  projectId: string
): Promise<FinalBriefRow | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('final_briefs')
    .select('*')
    .eq('project_id', projectId)
    .neq('status', 'superseded')
    .maybeSingle();

  return unwrapNullable<FinalBriefRow>(result, 'getActiveFinalBrief');
}

/**
 * Lists all final-brief versions for a project, newest first.
 */
export async function listFinalBriefs(
  projectId: string
): Promise<FinalBriefRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('final_briefs')
    .select('*')
    .eq('project_id', projectId)
    .order('version', { ascending: false });

  return unwrap<FinalBriefRow[]>(result, 'listFinalBriefs');
}

/**
 * Fetches a single final-brief version by ID.
 */
export async function getFinalBriefById(
  versionId: string
): Promise<FinalBriefRow | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('final_briefs')
    .select('*')
    .eq('id', versionId)
    .maybeSingle();

  return unwrapNullable<FinalBriefRow>(result, 'getFinalBriefById');
}

/**
 * Creates a new Draft final-brief version.
 */
export async function createFinalBriefDraft(input: {
  projectId: string;
  version: number;
  content: FinalBriefContent;
  markdown?: string | null;
  snapshotId?: string | null;
  parentVersionId?: string | null;
  createdBy: string;
}): Promise<FinalBriefRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('final_briefs')
    .insert({
      project_id: input.projectId,
      version: input.version,
      status: 'draft',
      content: input.content,
      markdown: input.markdown ?? null,
      snapshot_id: input.snapshotId ?? null,
      parent_version_id: input.parentVersionId ?? null,
      created_by: input.createdBy,
    })
    .select('*')
    .single();

  return unwrap<FinalBriefRow>(result, 'createFinalBriefDraft');
}

/**
 * Updates content/markdown of a Draft final brief (DB trigger rejects if status != 'draft').
 */
export async function updateFinalBriefDraft(
  versionId: string,
  projectId: string,
  patch: { content?: FinalBriefContent; markdown?: string | null }
): Promise<FinalBriefRow | null> {
  const db = getSupabaseAdmin();
  const updates: Record<string, unknown> = {};
  if (patch.content !== undefined) updates.content = patch.content;
  if (patch.markdown !== undefined) updates.markdown = patch.markdown;

  const result = await db
    .from('final_briefs')
    .update(updates)
    .eq('id', versionId)
    .eq('project_id', projectId)
    .select('*')
    .maybeSingle();

  return unwrapNullable<FinalBriefRow>(result, 'updateFinalBriefDraft');
}

/**
 * Updates status or client_link_id on a final-brief version.
 */
export async function updateFinalBriefStatus(
  versionId: string,
  status: FinalBriefStatus,
  options?: { clientLinkId?: string | null }
): Promise<FinalBriefRow> {
  const db = getSupabaseAdmin();
  const updates: Record<string, unknown> = { status };
  if (options?.clientLinkId !== undefined) {
    updates.client_link_id = options.clientLinkId;
  }

  const result = await db
    .from('final_briefs')
    .update(updates)
    .eq('id', versionId)
    .select('*')
    .single();

  return unwrap<FinalBriefRow>(result, 'updateFinalBriefStatus');
}

/**
 * Records a builder or client approval for a final-brief version.
 */
export async function recordVersionApproval(input: {
  versionId: string;
  role: ApprovalRole;
  builderId?: string | null;
  clientId?: string | null;
  approverName?: string | null;
  linkId?: string | null;
}): Promise<VersionApprovalRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('version_approvals')
    .insert({
      version_id: input.versionId,
      role: input.role,
      builder_id: input.role === 'builder' ? (input.builderId ?? null) : null,
      client_id: input.clientId ?? null,
      approver_name: input.approverName ?? null,
      link_id: input.linkId ?? null,
    })
    .select('*')
    .single();

  return unwrap<VersionApprovalRow>(result, 'recordVersionApproval');
}

/**
 * Lists approvals recorded on a final-brief version.
 */
export async function listVersionApprovals(
  versionId: string
): Promise<VersionApprovalRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('version_approvals')
    .select('*')
    .eq('version_id', versionId)
    .order('approved_at', { ascending: true });

  return unwrap<VersionApprovalRow[]>(result, 'listVersionApprovals');
}

/**
 * Calls the PostgreSQL finalise_version(p_version_id) transaction function.
 * Returns true only if both builder and client have approved the exact version.
 */
export async function finaliseVersion(versionId: string): Promise<boolean> {
  const db = getSupabaseAdmin();
  const result = await db.rpc('finalise_version', {
    p_version_id: versionId,
  });

  return unwrap<boolean>(result, 'finaliseVersion');
}

/**
 * Records client change-request or rejection feedback on a version.
 */
export async function addVersionFeedback(input: {
  versionId: string;
  kind: FeedbackKind;
  comment?: string | null;
  authorName?: string | null;
  linkId?: string | null;
}): Promise<VersionFeedbackRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('version_feedback')
    .insert({
      version_id: input.versionId,
      kind: input.kind,
      comment: input.comment ?? null,
      author_name: input.authorName ?? null,
      link_id: input.linkId ?? null,
    })
    .select('*')
    .single();

  return unwrap<VersionFeedbackRow>(result, 'addVersionFeedback');
}

/**
 * Lists feedback entries for a final-brief version.
 */
export async function listVersionFeedback(
  versionId: string
): Promise<VersionFeedbackRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('version_feedback')
    .select('*')
    .eq('version_id', versionId)
    .order('created_at', { ascending: true });

  return unwrap<VersionFeedbackRow[]>(result, 'listVersionFeedback');
}

/**
 * Appends an immutable entry to approval_log.
 */
export async function appendApprovalLog(input: {
  projectId: string;
  versionId?: string | null;
  builderId?: string | null;
  actor: ApprovalActor;
  event: ApprovalEvent;
}): Promise<ApprovalLogRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('approval_log')
    .insert({
      project_id: input.projectId,
      version_id: input.versionId ?? null,
      builder_id: input.builderId ?? null,
      actor: input.actor,
      event: input.event,
    })
    .select('*')
    .single();

  return unwrap<ApprovalLogRow>(result, 'appendApprovalLog');
}

/**
 * Lists the append-only approval history for a project, newest first.
 */
export async function listApprovalLog(
  projectId: string
): Promise<ApprovalLogRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('approval_log')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });

  return unwrap<ApprovalLogRow[]>(result, 'listApprovalLog');
}
