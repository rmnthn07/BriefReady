import { getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type {
  BuilderDashboardProjectRow,
  ProjectEventRow,
  ProjectEventType,
  ProjectRow,
  ProjectStatus,
} from '../types';

/**
 * Lists projects for the logged-in builder from the builder_dashboard_projects view.
 */
export async function listBuilderProjects(
  builderId: string,
  options?: { includeArchived?: boolean }
): Promise<BuilderDashboardProjectRow[]> {
  const db = getSupabaseAdmin();
  let query = db
    .from('builder_dashboard_projects')
    .select('*')
    .eq('builder_id', builderId);

  if (!options?.includeArchived) {
    query = query.is('archived_at', null);
  }

  const result = await query.order('updated_at', { ascending: false });
  return unwrap<BuilderDashboardProjectRow[]>(result, 'listBuilderProjects');
}

/**
 * Lists non-archived projects needing the builder's attention
 * (pending AI change proposals or client change-request/rejection on active brief).
 */
export async function listAttentionProjects(
  builderId: string
): Promise<BuilderDashboardProjectRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builder_dashboard_projects')
    .select('*')
    .eq('builder_id', builderId)
    .is('archived_at', null)
    .or(
      'pending_changes.gt.0,active_brief_status.in.(changes_requested,rejected)'
    )
    .order('updated_at', { ascending: false });

  return unwrap<BuilderDashboardProjectRow[]>(result, 'listAttentionProjects');
}

/**
 * Ownership-checked project lookup. Returns null if the project does not exist
 * or belongs to a different builder.
 */
export async function getProjectById(
  projectId: string,
  builderId: string
): Promise<ProjectRow | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('projects')
    .select('*')
    .eq('id', projectId)
    .eq('builder_id', builderId)
    .maybeSingle();

  return unwrapNullable<ProjectRow>(result, 'getProjectById');
}

/**
 * Creates a new project with an immutable original_request.
 */
export async function createProject(input: {
  builderId: string;
  clientId?: string | null;
  name: string;
  originalRequest: string;
}): Promise<ProjectRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('projects')
    .insert({
      builder_id: input.builderId,
      client_id: input.clientId ?? null,
      name: input.name.trim(),
      original_request: input.originalRequest,
    })
    .select('*')
    .single();

  return unwrap<ProjectRow>(result, 'createProject');
}

/**
 * Updates mutable project fields (original_request is locked by DB trigger).
 */
export async function updateProject(
  projectId: string,
  builderId: string,
  patch: {
    name?: string;
    clientId?: string | null;
    overview?: string | null;
    vagueTerms?: string[];
    decisions?: string[];
    status?: ProjectStatus;
    archivedAt?: string | null;
  }
): Promise<ProjectRow | null> {
  const db = getSupabaseAdmin();
  const updates: Record<string, unknown> = {};

  if (patch.name !== undefined) updates.name = patch.name.trim();
  if (patch.clientId !== undefined) updates.client_id = patch.clientId;
  if (patch.overview !== undefined) updates.overview = patch.overview;
  if (patch.vagueTerms !== undefined) updates.vague_terms = patch.vagueTerms;
  if (patch.decisions !== undefined) updates.decisions = patch.decisions;
  if (patch.status !== undefined) updates.status = patch.status;
  if (patch.archivedAt !== undefined) updates.archived_at = patch.archivedAt;

  const result = await db
    .from('projects')
    .update(updates)
    .eq('id', projectId)
    .eq('builder_id', builderId)
    .select('*')
    .maybeSingle();

  return unwrapNullable<ProjectRow>(result, 'updateProject');
}

/**
 * Appends an activity event for the builder's dashboard feed.
 */
export async function logProjectEvent(input: {
  projectId: string;
  builderId: string;
  eventType: ProjectEventType;
  detail?: Record<string, unknown>;
}): Promise<ProjectEventRow> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('project_events')
    .insert({
      project_id: input.projectId,
      builder_id: input.builderId,
      event_type: input.eventType,
      detail: input.detail ?? {},
    })
    .select('*')
    .single();

  return unwrap<ProjectEventRow>(result, 'logProjectEvent');
}

export interface ProjectEventWithName extends ProjectEventRow {
  projects: { name: string } | null;
}

/**
 * Fetches recent activity events for the logged-in builder's dashboard.
 */
export async function listBuilderActivityFeed(
  builderId: string,
  limit = 20
): Promise<ProjectEventWithName[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('project_events')
    .select('*, projects(name)')
    .eq('builder_id', builderId)
    .order('created_at', { ascending: false })
    .limit(limit);

  return unwrap<ProjectEventWithName[]>(result, 'listBuilderActivityFeed');
}
