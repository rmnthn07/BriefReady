import { getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type {
  ApprovalLogRow,
  BriefSnapshotRow,
  BuilderDashboardClientRow,
  BuilderDashboardProjectRow,
  ChangeProposalRow,
  FinalBriefRow,
  ProjectEventRow,
  ProjectRow,
  ProjectStatus,
  QuestionRoundRow,
  QuestionRow,
  RequirementCategory,
  RequirementRow,
  ResponseRow,
  VersionApprovalRow,
  VersionFeedbackRow,
} from '../types';
import { getProjectRequirementUsage } from './requirements';

export interface NotificationItem {
  id: number;
  project_id: string;
  project_name: string;
  event_type: string;
  created_at: string;
  unread: boolean;
}

export interface NotificationFeed {
  items: NotificationItem[];
  unreadCount: number;
}

export interface DashboardOverviewStats {
  activeProjectsCount: number;
  thisMonthCreatedCount: number;
  lastMonthCreatedCount: number;
  awaitingClientCount: number;
  needsActionCount: number;
  stageCounts: Record<ProjectStatus, number>;
  requirementCounts: Record<RequirementCategory, number>;
  recentEvents: Array<ProjectEventRow & { projects: { name: string } | null }>;
  attentionProjects: BuilderDashboardProjectRow[];
}

export interface BuilderRequirementItem extends RequirementRow {
  projects: {
    id: string;
    name: string;
    builder_id: string;
    archived_at: string | null;
  };
}

export interface InsightsRawData {
  projects: BuilderDashboardProjectRow[];
  finalisedBriefs: Array<{
    project_id: string;
    finalised_at: string;
    project_created_at: string;
  }>;
  questionLinks: Array<{
    created_at: string;
    submitted_at: string | null;
    revoked: boolean;
  }>;
  requirements: BuilderRequirementItem[];
}

export interface WorkspaceProjectBundle {
  project: ProjectRow;
  client: { id: string; name: string; company: string | null } | null;
  requirements: RequirementRow[];
  requirementUsage: Record<string, boolean>;
  questionRounds: Array<QuestionRoundRow & { questions: QuestionRow[] }>;
  portalLinkExists: boolean;
  responses: ResponseRow[];
  proposals: ChangeProposalRow[];
  snapshots: BriefSnapshotRow[];
  finalBriefs: FinalBriefRow[];
  versionApprovals: VersionApprovalRow[];
  versionFeedback: VersionFeedbackRow[];
  approvalLogs: ApprovalLogRow[];
}

export interface BuilderApprovalItem extends FinalBriefRow {
  project_name: string;
  client_name: string | null;
  client_company: string | null;
  builder_approved_at: string | null;
  client_approved_at: string | null;
  client_approver_name: string | null;
}

const CLIENT_NOTIFICATION_EVENTS = [
  'responses_received',
  'changes_requested',
  'rejected',
  'client_approved',
  'finalised',
];

/**
 * Fetches recent client/approval notifications and unread count for the header bell.
 */
export async function getNotificationFeed(
  builderId: string
): Promise<NotificationFeed> {
  const db = getSupabaseAdmin();

  let seenAt: string | null = null;
  const seenRes = await db
    .from('builders')
    .select('notifications_seen_at')
    .eq('id', builderId)
    .maybeSingle();

  if (!seenRes.error && seenRes.data) {
    seenAt =
      (seenRes.data as { notifications_seen_at?: string | null })
        .notifications_seen_at ?? null;
  }

  const eventsRes = await db
    .from('project_events')
    .select('id, project_id, event_type, created_at, projects(name)')
    .eq('builder_id', builderId)
    .in('event_type', CLIENT_NOTIFICATION_EVENTS)
    .order('created_at', { ascending: false })
    .limit(12);

  if (eventsRes.error) {
    throw new Error(`getNotificationFeed: ${eventsRes.error.message}`);
  }

  const rows = (eventsRes.data ?? []) as Array<{
    id: number;
    project_id: string;
    event_type: string;
    created_at: string;
    projects: { name: string } | Array<{ name: string }> | null;
  }>;

  const seenMs = seenAt ? new Date(seenAt).getTime() : 0;
  let unreadCount = 0;

  const items: NotificationItem[] = rows.map((r) => {
    const unread = !seenAt || new Date(r.created_at).getTime() > seenMs;
    if (unread) unreadCount += 1;
    const projName = Array.isArray(r.projects)
      ? r.projects[0]?.name
      : r.projects?.name;
    return {
      id: r.id,
      project_id: r.project_id,
      project_name: projName ?? 'Project',
      event_type: r.event_type,
      created_at: r.created_at,
      unread,
    };
  });

  return { items, unreadCount };
}

/**
 * Counts non-archived projects for the builder whose active final brief
 * is in 'changes_requested' or 'rejected' (used for the Approvals sidebar badge).
 */
export async function getApprovalsAttentionCount(
  builderId: string
): Promise<number> {
  const db = getSupabaseAdmin();
  const { count, error } = await db
    .from('builder_dashboard_projects')
    .select('project_id', { count: 'exact', head: true })
    .eq('builder_id', builderId)
    .is('archived_at', null)
    .in('active_brief_status', ['changes_requested', 'rejected']);

  if (error) {
    throw new Error(`getApprovalsAttentionCount: ${error.message}`);
  }

  return count ?? 0;
}

/**
 * Lists non-archived projects owned by the given builder from builder_dashboard_projects.
 */
export async function listDashboardProjects(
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
  return unwrap<BuilderDashboardProjectRow[]>(result, 'listDashboardProjects');
}

/**
 * Lists clients owned by the given builder from builder_dashboard_clients.
 */
export async function listDashboardClients(
  builderId: string,
  options?: { includeArchived?: boolean }
): Promise<BuilderDashboardClientRow[]> {
  const db = getSupabaseAdmin();
  let query = db
    .from('builder_dashboard_clients')
    .select('*')
    .eq('builder_id', builderId);

  if (!options?.includeArchived) {
    query = query.eq('is_archived', false);
  }

  const result = await query.order('last_activity', {
    ascending: false,
    nullsFirst: false,
  });

  return unwrap<BuilderDashboardClientRow[]>(result, 'listDashboardClients');
}

/**
 * Lists all active requirements across non-archived projects owned by the builder.
 */
export async function listDashboardRequirements(
  builderId: string
): Promise<BuilderRequirementItem[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('requirements')
    .select('*, projects!inner(id, name, builder_id, archived_at)')
    .eq('projects.builder_id', builderId)
    .is('projects.archived_at', null)
    .order('created_at', { ascending: false });

  return unwrap<BuilderRequirementItem[]>(result, 'listDashboardRequirements');
}

/**
 * Lists all non-superseded final-brief versions across non-archived projects
 * owned by the builder, enriched with client info and separate builder/client approvals.
 */
export async function listDashboardApprovals(
  builderId: string
): Promise<BuilderApprovalItem[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('final_briefs')
    .select(
      '*, projects!inner(id, name, builder_id, archived_at, clients(name, company))'
    )
    .eq('projects.builder_id', builderId)
    .is('projects.archived_at', null)
    .neq('status', 'superseded')
    .order('updated_at', { ascending: false });

  if (result.error) {
    throw new Error(`listDashboardApprovals: ${result.error.message}`);
  }

  const briefs = (result.data ?? []) as Array<
    FinalBriefRow & {
      projects:
        | {
            id: string;
            name: string;
            clients:
              | { name: string; company: string | null }
              | Array<{ name: string; company: string | null }>
              | null;
          }
        | Array<{
            id: string;
            name: string;
            clients:
              | { name: string; company: string | null }
              | Array<{ name: string; company: string | null }>
              | null;
          }>;
    }
  >;

  if (briefs.length === 0) return [];

  const versionIds = briefs.map((b) => b.id);
  const approvalsRes = await db
    .from('version_approvals')
    .select('version_id, role, approved_at, approver_name')
    .in('version_id', versionIds);

  if (approvalsRes.error) {
    throw new Error(
      `listDashboardApprovals:approvals: ${approvalsRes.error.message}`
    );
  }

  const approvalMap = new Map<
    string,
    {
      builder_approved_at: string | null;
      client_approved_at: string | null;
      client_approver_name: string | null;
    }
  >();

  for (const a of approvalsRes.data ?? []) {
    const entry = approvalMap.get(a.version_id) ?? {
      builder_approved_at: null,
      client_approved_at: null,
      client_approver_name: null,
    };
    if (a.role === 'builder') {
      entry.builder_approved_at = a.approved_at;
    } else if (a.role === 'client') {
      entry.client_approved_at = a.approved_at;
      entry.client_approver_name = a.approver_name;
    }
    approvalMap.set(a.version_id, entry);
  }

  return briefs.map((b) => {
    const proj = Array.isArray(b.projects) ? b.projects[0] : b.projects;
    const cli = proj?.clients
      ? Array.isArray(proj.clients)
        ? proj.clients[0]
        : proj.clients
      : null;
    const approvals = approvalMap.get(b.id);

    return {
      id: b.id,
      project_id: b.project_id,
      version: b.version,
      status: b.status,
      content: b.content,
      markdown: b.markdown,
      snapshot_id: b.snapshot_id,
      client_link_id: b.client_link_id,
      parent_version_id: b.parent_version_id,
      created_by: b.created_by,
      created_at: b.created_at,
      updated_at: b.updated_at,
      shared_at: b.shared_at ?? null,
      finalised_at: b.finalised_at,
      project_name: proj?.name ?? 'Project',
      client_name: cli?.name ?? null,
      client_company: cli?.company ?? null,
      builder_approved_at: approvals?.builder_approved_at ?? null,
      client_approved_at: approvals?.client_approved_at ?? null,
      client_approver_name: approvals?.client_approver_name ?? null,
    };
  });
}

/**
 * Lists non-archived projects linked to a specific client and owned by the builder.
 */
export async function listClientProjects(
  clientId: string,
  builderId: string
): Promise<BuilderDashboardProjectRow[]> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builder_dashboard_projects')
    .select('*')
    .eq('builder_id', builderId)
    .eq('client_id', clientId)
    .is('archived_at', null)
    .order('updated_at', { ascending: false });

  return unwrap<BuilderDashboardProjectRow[]>(result, 'listClientProjects');
}

/**
 * Ownership-checked project lookup for dashboard routes (returns null -> 404 if not owned).
 */
export async function getOwnedProject(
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

  return unwrapNullable<ProjectRow>(result, 'getOwnedProject');
}

/**
 * Searches the logged-in builder's projects and clients for the header search pill.
 */
export async function searchBuilderWorkspace(
  builderId: string,
  query: string
): Promise<{
  projects: BuilderDashboardProjectRow[];
  clients: BuilderDashboardClientRow[];
}> {
  const q = query.trim().toLowerCase();
  if (!q) return { projects: [], clients: [] };

  const [allProjects, allClients] = await Promise.all([
    listDashboardProjects(builderId),
    listDashboardClients(builderId, { includeArchived: false }),
  ]);

  const projects = allProjects
    .filter((p) =>
      [p.name, p.client_name ?? '', p.client_company ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
    .slice(0, 5);

  const clients = allClients
    .filter((c) =>
      [c.name, c.email ?? '', c.company ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
    .slice(0, 5);

  return { projects, clients };
}

/**
 * Ownership-checked workspace bundle for /projects/[id]:
 * project, optional client summary, and requirements ordered by numeric req_key.
 */
export async function getWorkspaceProjectBundle(
  projectId: string,
  builderId: string
): Promise<WorkspaceProjectBundle | null> {
  const project = await getOwnedProject(projectId, builderId);
  if (!project) return null;

  const db = getSupabaseAdmin();
  const [
    clientRes,
    reqRes,
    roundsRes,
    questionsRes,
    portalRes,
    proposalsRes,
    snapshotsRes,
    finalBriefsRes,
    approvalLogsRes,
  ] = await Promise.all([
    project.client_id
      ? db
          .from('clients')
          .select('id, name, company')
          .eq('id', project.client_id)
          .eq('builder_id', builderId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    db.from('requirements').select('*').eq('project_id', project.id),
    db.from('question_rounds').select('*').eq('project_id', project.id).order('round_no', { ascending: true }),
    db.from('questions').select('*').eq('project_id', project.id).order('position', { ascending: true }),
    db
      .from('share_links')
      .select('id')
      .eq('project_id', project.id)
      .eq('kind', 'portal')
      .eq('revoked', false)
      .maybeSingle(),
    db.from('change_proposals').select('*').eq('project_id', project.id).order('created_at', { ascending: true }),
    db.from('brief_snapshots').select('*').eq('project_id', project.id).order('version', { ascending: true }),
    db.from('final_briefs').select('*').eq('project_id', project.id).order('version', { ascending: false }),
    db.from('approval_log').select('*').eq('project_id', project.id).order('created_at', { ascending: false }),
  ]);

  if (clientRes.error) {
    throw new Error(
      `getWorkspaceProjectBundle:client: ${clientRes.error.message}`
    );
  }
  if (reqRes.error) {
    throw new Error(
      `getWorkspaceProjectBundle:requirements: ${reqRes.error.message}`
    );
  }
  if (roundsRes.error) throw new Error(`getWorkspaceProjectBundle:rounds: ${roundsRes.error.message}`);
  if (questionsRes.error) throw new Error(`getWorkspaceProjectBundle:questions: ${questionsRes.error.message}`);
  if (portalRes.error) throw new Error(`getWorkspaceProjectBundle:portalLink: ${portalRes.error.message}`);
  if (proposalsRes.error) throw new Error(`getWorkspaceProjectBundle:proposals: ${proposalsRes.error.message}`);
  if (snapshotsRes.error) throw new Error(`getWorkspaceProjectBundle:snapshots: ${snapshotsRes.error.message}`);
  if (finalBriefsRes.error) throw new Error(`getWorkspaceProjectBundle:finalBriefs: ${finalBriefsRes.error.message}`);
  if (approvalLogsRes.error) throw new Error(`getWorkspaceProjectBundle:approvalLogs: ${approvalLogsRes.error.message}`);

  const finalBriefs = (finalBriefsRes.data ?? []) as FinalBriefRow[];
  const versionIds = finalBriefs.map((b) => b.id);
  let versionApprovals: VersionApprovalRow[] = [];
  let versionFeedback: VersionFeedbackRow[] = [];

  if (versionIds.length > 0) {
    const [approvalsRes, feedbackRes] = await Promise.all([
      db.from('version_approvals').select('*').in('version_id', versionIds),
      db.from('version_feedback').select('*').in('version_id', versionIds).order('created_at', { ascending: true }),
    ]);
    if (approvalsRes.error) throw new Error(`getWorkspaceProjectBundle:versionApprovals: ${approvalsRes.error.message}`);
    if (feedbackRes.error) throw new Error(`getWorkspaceProjectBundle:versionFeedback: ${feedbackRes.error.message}`);
    versionApprovals = (approvalsRes.data ?? []) as VersionApprovalRow[];
    versionFeedback = (feedbackRes.data ?? []) as VersionFeedbackRow[];
  }

  const roundIds = ((roundsRes.data ?? []) as QuestionRoundRow[]).map((r) => r.id);
  let responses: ResponseRow[] = [];
  if (roundIds.length > 0) {
    const responsesRes = await db
      .from('responses')
      .select('*')
      .in('round_id', roundIds)
      .order('created_at', { ascending: true });
    if (responsesRes.error) {
      throw new Error(`getWorkspaceProjectBundle:responses: ${responsesRes.error.message}`);
    }
    responses = (responsesRes.data ?? []) as ResponseRow[];
  }

  const reqNum = (key: string) => {
    const n = Number.parseInt(key.replace(/\D+/g, ''), 10);
    return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER : n;
  };

  const requirements = ((reqRes.data ?? []) as RequirementRow[]).sort(
    (a, b) => reqNum(a.req_key) - reqNum(b.req_key)
  );
  const requirementUsage = await getProjectRequirementUsage(
    project.id,
    requirements.map((requirement) => requirement.id)
  );
  const questions = (questionsRes.data ?? []) as QuestionRow[];
  const questionRounds = ((roundsRes.data ?? []) as QuestionRoundRow[]).map((round) => ({
    ...round,
    questions: questions.filter((question) => question.round_id === round.id),
  }));

  return {
    project,
    client:
      (clientRes.data as {
        id: string;
        name: string;
        company: string | null;
      } | null) ?? null,
    requirements,
    requirementUsage,
    questionRounds,
    portalLinkExists: Boolean(portalRes.data),
    responses,
    proposals: (proposalsRes.data ?? []) as ChangeProposalRow[],
    snapshots: (snapshotsRes.data ?? []) as BriefSnapshotRow[],
    finalBriefs,
    versionApprovals,
    versionFeedback,
    approvalLogs: (approvalLogsRes.data ?? []) as ApprovalLogRow[],
  };
}

/**
 * Aggregates real dashboard overview stats, stage counts, requirement mix,
 * recent activity, and attention items for the logged-in builder.
 */
export async function getDashboardOverviewStats(
  builderId: string
): Promise<DashboardOverviewStats> {
  const db = getSupabaseAdmin();

  const [projects, requirements, eventsResult] = await Promise.all([
    listDashboardProjects(builderId),
    listDashboardRequirements(builderId),
    db
      .from('project_events')
      .select('*, projects(name)')
      .eq('builder_id', builderId)
      .order('created_at', { ascending: false })
      .limit(6),
  ]);

  const recentEvents = unwrap<
    Array<ProjectEventRow & { projects: { name: string } | null }>
  >(eventsResult, 'getDashboardOverviewStats:events');

  const requirementCounts: Record<RequirementCategory, number> = {
    confirmed: 0,
    unclear: 0,
    missing: 0,
  };
  for (const r of requirements) {
    if (r.scope_outcome === 'active') {
      requirementCounts[r.category] += 1;
    }
  }

  const stageCounts: Record<ProjectStatus, number> = {
    draft: 0,
    clarifying: 0,
    reconciling: 0,
    updated: 0,
    finalised: 0,
  };

  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  let activeProjectsCount = 0;
  let thisMonthCreatedCount = 0;
  let lastMonthCreatedCount = 0;
  let awaitingClientCount = 0;
  let needsActionCount = 0;

  for (const p of projects) {
    stageCounts[p.project_status] += 1;
    if (p.project_status !== 'finalised') {
      activeProjectsCount += 1;
    }

    const createdAt = new Date(p.created_at);
    if (createdAt >= thisMonthStart) {
      thisMonthCreatedCount += 1;
    } else if (createdAt >= lastMonthStart && createdAt < thisMonthStart) {
      lastMonthCreatedCount += 1;
    }

    awaitingClientCount +=
      Number(p.awaiting_client_answers ?? 0) +
      (p.active_brief_status === 'awaiting_client' ? 1 : 0);

    needsActionCount +=
      Number(p.pending_changes ?? 0) +
      (p.active_brief_status === 'changes_requested' ||
      p.active_brief_status === 'rejected'
        ? 1
        : 0);
  }

  const attentionProjects = projects
    .filter(
      (p) =>
        Number(p.pending_changes) > 0 ||
        Number(p.awaiting_client_answers) > 0 ||
        p.active_brief_status === 'awaiting_client' ||
        p.active_brief_status === 'changes_requested' ||
        p.active_brief_status === 'rejected' ||
        p.project_status === 'finalised'
    )
    .slice(0, 6);

  return {
    activeProjectsCount,
    thisMonthCreatedCount,
    lastMonthCreatedCount,
    awaitingClientCount,
    needsActionCount,
    stageCounts,
    requirementCounts,
    recentEvents,
    attentionProjects,
  };
}

/**
 * Fetches builder-scoped projects, finalised briefs, clarification links, and
 * requirements for the Insights page (filtered by time range on the client).
 */
export async function getInsightsData(
  builderId: string
): Promise<InsightsRawData> {
  const db = getSupabaseAdmin();

  const [projects, requirements, briefsRes, linksRes] = await Promise.all([
    listDashboardProjects(builderId),
    listDashboardRequirements(builderId),
    db
      .from('final_briefs')
      .select(
        'project_id, finalised_at, projects!inner(builder_id, created_at, archived_at)'
      )
      .eq('projects.builder_id', builderId)
      .is('projects.archived_at', null)
      .eq('status', 'final')
      .not('finalised_at', 'is', null),
    db
      .from('question_rounds')
      .select('sent_at, answered_at, created_at, status, projects!inner(builder_id, archived_at)')
      .eq('projects.builder_id', builderId)
      .is('projects.archived_at', null)
      .in('status', ['sent', 'answered']),
  ]);

  if (briefsRes.error) {
    throw new Error(`getInsightsData:briefs: ${briefsRes.error.message}`);
  }
  if (linksRes.error) {
    throw new Error(`getInsightsData:links: ${linksRes.error.message}`);
  }

  const finalisedBriefs = (briefsRes.data ?? []).map((row) => {
    const r = row as {
      project_id: string;
      finalised_at: string;
      projects:
        | { created_at: string }
        | Array<{ created_at: string }>;
    };
    const proj = Array.isArray(r.projects) ? r.projects[0] : r.projects;
    return {
      project_id: r.project_id,
      finalised_at: r.finalised_at,
      project_created_at: proj?.created_at ?? r.finalised_at,
    };
  });

  const questionLinks = (linksRes.data ?? []).map((row) => {
    const r = row as {
      sent_at: string | null;
      answered_at: string | null;
      created_at: string;
    };
    return {
      created_at: r.sent_at ?? r.created_at,
      submitted_at: r.answered_at,
      revoked: false,
    };
  });

  return {
    projects,
    finalisedBriefs,
    questionLinks,
    requirements,
  };
}
