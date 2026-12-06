import { getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type {
  BriefSnapshotRow,
  ChangeProposalRow,
  ChangeType,
  ProposalResolution,
  ProposalStatus,
  SnapshotContent,
} from '../types';

/**
 * Lists change proposals for a project, optionally filtered by review status.
 */
export async function listProjectProposals(
  projectId: string,
  status?: ProposalStatus
): Promise<ChangeProposalRow[]> {
  const db = getSupabaseAdmin();
  let query = db
    .from('change_proposals')
    .select('*')
    .eq('project_id', projectId);

  if (status) {
    query = query.eq('status', status);
  }

  const result = await query.order('created_at', { ascending: true });
  return unwrap<ChangeProposalRow[]>(result, 'listProjectProposals');
}

/**
 * Inserts AI-generated change proposals from client response reconciliation.
 */
export async function insertChangeProposals(
  proposals: Array<{
    projectId: string;
    linkId?: string | null;
    requirementId: string | null;
    changeType: ChangeType;
    previousText?: string | null;
    proposedText?: string | null;
    supportingQuote: string;
    reason: string;
    resolution?: ProposalResolution;
  }>
): Promise<ChangeProposalRow[]> {
  if (proposals.length === 0) return [];

  const db = getSupabaseAdmin();
  const payload = proposals.map((p) => ({
    project_id: p.projectId,
    link_id: p.linkId ?? null,
    requirement_id: p.changeType === 'addition' ? null : p.requirementId,
    change_type: p.changeType,
    previous_text: p.previousText ?? null,
    proposed_text: p.proposedText ?? null,
    supporting_quote: p.supportingQuote,
    reason: p.reason,
    resolution: p.resolution ?? 'specified',
  }));

  const result = await db.from('change_proposals').insert(payload).select('*');
  return unwrap<ChangeProposalRow[]>(result, 'insertChangeProposals');
}

/**
 * Records the builder's decision on a proposal (accept, reject, or edit-then-accept).
 */
export async function updateProposalDecision(
  proposalId: string,
  projectId: string,
  decision: {
    status: ProposalStatus;
    finalText?: string | null;
  }
): Promise<ChangeProposalRow | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('change_proposals')
    .update({
      status: decision.status,
      final_text: decision.finalText ?? null,
      reviewed_at:
        decision.status === 'pending' ? null : new Date().toISOString(),
    })
    .eq('id', proposalId)
    .eq('project_id', projectId)
    .select('*')
    .maybeSingle();

  return unwrapNullable<ChangeProposalRow>(result, 'updateProposalDecision');
}

/**
 * Lists all brief snapshots for a project in version order.
 */
export async function listProjectSnapshots(
  projectId: string
): Promise<BriefSnapshotRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('brief_snapshots')
    .select('*')
    .eq('project_id', projectId)
    .order('version', { ascending: true });

  return unwrap<BriefSnapshotRow[]>(result, 'listProjectSnapshots');
}

/**
 * Returns the next sequential snapshot version number for a project.
 */
export async function getNextSnapshotVersion(
  projectId: string
): Promise<number> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('brief_snapshots')
    .select('version')
    .eq('project_id', projectId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  const latest = unwrapNullable<{ version: number }>(
    result,
    'getNextSnapshotVersion'
  );
  return (latest?.version ?? 0) + 1;
}

/**
 * Saves an immutable snapshot of the brief before or after changes are applied.
 */
export async function createBriefSnapshot(input: {
  projectId: string;
  version: number;
  label?: string | null;
  content: SnapshotContent;
}): Promise<BriefSnapshotRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('brief_snapshots')
    .insert({
      project_id: input.projectId,
      version: input.version,
      label: input.label ?? null,
      content: input.content,
    })
    .select('*')
    .single();

  return unwrap<BriefSnapshotRow>(result, 'createBriefSnapshot');
}
