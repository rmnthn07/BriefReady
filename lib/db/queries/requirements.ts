import { assertOk, DbError, getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type {
  EvidenceSource,
  RequirementCategory,
  RequirementKind,
  RequirementRow,
  ScopeOutcome,
} from '../types';

/**
 * Lists all requirements for a project ordered by creation time.
 */
export async function listProjectRequirements(
  projectId: string
): Promise<RequirementRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('requirements')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: true });

  return unwrap<RequirementRow[]>(result, 'listProjectRequirements');
}

/** Returns a requirement by id so API routes can verify its owning project. */
export async function getRequirementById(
  requirementId: string
): Promise<RequirementRow | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('requirements')
    .select('*')
    .eq('id', requirementId)
    .maybeSingle();
  return unwrapNullable<RequirementRow>(result, 'getRequirementById');
}

/**
 * Bulk-inserts requirements (e.g., from AI analysis or accepted additions).
 */
export async function insertRequirements(
  rows: Array<{
    projectId: string;
    reqKey: string;
    kind: RequirementKind;
    description: string;
    category: RequirementCategory;
    evidenceQuote?: string | null;
    evidenceSource?: EvidenceSource;
    clarificationNote?: string | null;
    isNewScope?: boolean;
    scopeOutcome?: ScopeOutcome;
    editedByBuilder?: boolean;
    flagged?: boolean;
    originProposalId?: string | null;
  }>
): Promise<RequirementRow[]> {
  if (rows.length === 0) return [];

  const db = getSupabaseAdmin();
  const payload = rows.map((r) => ({
    project_id: r.projectId,
    req_key: r.reqKey,
    kind: r.kind,
    description: r.description,
    category: r.category,
    evidence_quote: r.category === 'missing' ? null : (r.evidenceQuote ?? null),
    evidence_source: r.evidenceSource ?? 'original',
    clarification_note: r.clarificationNote ?? null,
    is_new_scope: r.isNewScope ?? false,
    scope_outcome: r.scopeOutcome ?? 'active',
    edited_by_builder: r.editedByBuilder ?? false,
    flagged: r.flagged ?? false,
    origin_proposal_id: r.originProposalId ?? null,
  }));

  const result = await db.from('requirements').insert(payload).select('*');
  return unwrap<RequirementRow[]>(result, 'insertRequirements');
}

/**
 * Creates a single requirement manually added by the builder (evidence_source = 'builder').
 */
export async function createManualRequirement(input: {
  projectId: string;
  reqKey: string;
  kind: RequirementKind;
  description: string;
  category: RequirementCategory;
  clarificationNote?: string | null;
  flagged?: boolean;
}): Promise<RequirementRow> {
  const [created] = await insertRequirements([
    {
      ...input,
      evidenceSource: 'builder',
      evidenceQuote: null,
      editedByBuilder: false,
    },
  ]);
  return created;
}

/** Creates a manual requirement using the next available R key in the project. */
export async function createManualRequirementWithNextKey(input: {
  projectId: string;
  kind: RequirementKind;
  description: string;
  category: RequirementCategory;
}): Promise<RequirementRow> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await listProjectRequirements(input.projectId);
    const highestKey = existing.reduce((highest, item) => {
      const match = item.req_key.match(/^R(\d+)$/i);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);

    try {
      return await createManualRequirement({ ...input, reqKey: `R${highestKey + 1}` });
    } catch (error) {
      if (!(error instanceof DbError) || error.code !== '23505' || attempt === 2) {
        throw error;
      }
    }
  }

  throw new Error('Unable to assign a requirement key. Try again.');
}

/** Returns whether each project requirement is referenced by a question or proposal. */
export async function getProjectRequirementUsage(
  projectId: string,
  requirementIds: string[]
): Promise<Record<string, boolean>> {
  if (requirementIds.length === 0) return {};

  const db = getSupabaseAdmin();
  const [questionResult, proposalResult] = await Promise.all([
    db
      .from('questions')
      .select('requirement_id')
      .eq('project_id', projectId)
      .in('requirement_id', requirementIds),
    db
      .from('change_proposals')
      .select('requirement_id')
      .eq('project_id', projectId)
      .in('requirement_id', requirementIds),
  ]);

  const questionRows = unwrap<Array<{ requirement_id: string }>>(
    questionResult,
    'getProjectRequirementUsage:questions'
  );
  const proposalRows = unwrap<Array<{ requirement_id: string }>>(
    proposalResult,
    'getProjectRequirementUsage:proposals'
  );
  const referencedIds = new Set([
    ...questionRows.map((row) => row.requirement_id),
    ...proposalRows.map((row) => row.requirement_id),
  ]);

  return Object.fromEntries(requirementIds.map((id) => [id, referencedIds.has(id)]));
}

/**
 * Updates a requirement (description, classification, scope outcome, flag, etc.).
 */
export async function updateRequirement(
  requirementId: string,
  projectId: string,
  patch: {
    kind?: RequirementKind;
    description?: string;
    category?: RequirementCategory;
    evidenceQuote?: string | null;
    evidenceSource?: EvidenceSource;
    clarificationNote?: string | null;
    isNewScope?: boolean;
    scopeOutcome?: ScopeOutcome;
    editedByBuilder?: boolean;
    flagged?: boolean;
    originProposalId?: string | null;
  }
): Promise<RequirementRow | null> {
  const db = getSupabaseAdmin();
  const updates: Record<string, unknown> = {};

  if (patch.kind !== undefined) updates.kind = patch.kind;
  if (patch.description !== undefined) updates.description = patch.description;
  if (patch.category !== undefined) updates.category = patch.category;
  if (patch.evidenceQuote !== undefined)
    updates.evidence_quote = patch.evidenceQuote;
  if (patch.evidenceSource !== undefined)
    updates.evidence_source = patch.evidenceSource;
  if (patch.clarificationNote !== undefined)
    updates.clarification_note = patch.clarificationNote;
  if (patch.isNewScope !== undefined) updates.is_new_scope = patch.isNewScope;
  if (patch.scopeOutcome !== undefined)
    updates.scope_outcome = patch.scopeOutcome;
  if (patch.editedByBuilder !== undefined)
    updates.edited_by_builder = patch.editedByBuilder;
  if (patch.flagged !== undefined) updates.flagged = patch.flagged;
  if (patch.originProposalId !== undefined)
    updates.origin_proposal_id = patch.originProposalId;

  const result = await db
    .from('requirements')
    .update(updates)
    .eq('id', requirementId)
    .eq('project_id', projectId)
    .select('*')
    .maybeSingle();

  return unwrapNullable<RequirementRow>(result, 'updateRequirement');
}

/**
 * Deletes a requirement belonging to the given project.
 */
export async function deleteRequirement(
  requirementId: string,
  projectId: string
): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('requirements')
    .delete()
    .eq('id', requirementId)
    .eq('project_id', projectId);

  assertOk(result, 'deleteRequirement');
}
