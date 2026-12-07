/**
 * Database types for BriefReady, matching supabase/migrations/001_init.sql.
 */

export type ProjectStatus =
  | 'draft'
  | 'clarifying'
  | 'reconciling'
  | 'updated'
  | 'finalised';

export type RequirementKind =
  | 'feature'
  | 'deliverable'
  | 'constraint'
  | 'deadline'
  | 'responsibility'
  | 'decision';

export type RequirementCategory = 'confirmed' | 'unclear' | 'missing';

export type EvidenceSource = 'original' | 'client_response' | 'builder';

export type ScopeOutcome = 'active' | 'not_required' | 'removed_by_client';

export type AnswerType = 'text' | 'single_choice' | 'multi_choice';

export type QuestionPriority = 'high' | 'medium' | 'low';

export type QuestionSource = 'ai' | 'manual';

export type ShareLinkKind = 'questions' | 'brief' | 'final';

export type ChangeType =
  | 'clarification'
  | 'addition'
  | 'modification'
  | 'rejection';

export type ProposalStatus = 'pending' | 'accepted' | 'rejected';

export type ProposalResolution = 'specified' | 'not_required';

export type FinalBriefStatus =
  | 'draft'
  | 'shared'
  | 'awaiting_client'
  | 'changes_requested'
  | 'rejected'
  | 'final'
  | 'superseded';

export type ApprovalRole = 'builder' | 'client';

export type FeedbackKind = 'comment' | 'changes_requested' | 'rejected';

export type ApprovalActor = 'builder' | 'client' | 'system';

export type ApprovalEvent =
  | 'version_created'
  | 'draft_shared'
  | 'builder_approved'
  | 'changes_requested'
  | 'rejected'
  | 'client_approved'
  | 'finalised'
  | 'reopened'
  | 'superseded';

export type ProjectEventType =
  | 'project_created'
  | 'analysed'
  | 'link_generated'
  | 'responses_received'
  | 'reconciled'
  | 'changes_applied'
  | 'final_drafted'
  | 'client_assigned'
  | 'archived'
  | (string & {});

export interface FinalBriefSectionItem {
  requirement_id?: string | null;
  requirement_ids?: string[];
  req_key?: string;
  text: string;
}

export interface FinalBriefSection {
  title?: string;
  heading?: string;
  items: FinalBriefSectionItem[];
}

export interface FinalBriefContent {
  title?: string;
  summary?: string;
  overview?: string;
  sections: FinalBriefSection[];
}

export interface SnapshotContent {
  overview: string | null;
  vague_terms?: string[];
  decisions?: string[];
  requirements: RequirementRow[];
}

// ============================================================================
// Table Row Types
// ============================================================================

export interface BuilderRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
  notifications_seen_at?: string | null;
}

/** Builder record safe to return outside auth verification (omits password_hash). */
export type PublicBuilder = Omit<BuilderRow, 'password_hash'>;

export interface BuilderSessionRow {
  id: string;
  builder_id: string;
  token_hash: string;
  expires_at: string;
  revoked: boolean;
  user_agent: string | null;
  created_at: string;
}

export interface ClientRow {
  id: string;
  builder_id: string;
  name: string;
  email: string | null;
  company: string | null;
  phone: string | null;
  notes: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectRow {
  id: string;
  builder_id: string;
  client_id: string | null;
  name: string;
  original_request: string;
  overview: string | null;
  vague_terms: string[];
  decisions: string[];
  status: ProjectStatus;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RequirementRow {
  id: string;
  project_id: string;
  req_key: string;
  kind: RequirementKind;
  description: string;
  category: RequirementCategory;
  evidence_quote: string | null;
  evidence_source: EvidenceSource;
  clarification_note: string | null;
  is_new_scope: boolean;
  scope_outcome: ScopeOutcome;
  edited_by_builder: boolean;
  flagged: boolean;
  origin_proposal_id: string | null;
  created_at: string;
  updated_at?: string;
}

export interface QuestionRow {
  id: string;
  project_id: string;
  round_id: string;
  requirement_id: string;
  text: string;
  context: string | null;
  answer_type: AnswerType;
  options: string[];
  is_required: boolean;
  priority: QuestionPriority;
  source: QuestionSource;
  builder_intent: string | null;
  position: number;
  created_at: string;
}

export type QuestionRoundStatus = 'draft' | 'sent' | 'answered';

export interface QuestionRoundRow {
  id: string;
  project_id: string;
  round_no: number;
  status: QuestionRoundStatus;
  sent_at: string | null;
  answered_at: string | null;
  reconciled_at: string | null;
  created_at: string;
}

export interface ShareLinkRow {
  id: string;
  project_id: string;
  token_hash: string;
  kind: ShareLinkKind;
  revoked: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface ResponseRow {
  id: string;
  round_id: string;
  question_id: string | null;
  answer_text: string | null;
  selected_options: string[];
  reference_urls: string[];
  created_at: string;
}

export interface ChangeProposalRow {
  id: string;
  project_id: string;
  round_id: string | null;
  requirement_id: string | null;
  change_type: ChangeType;
  previous_text: string | null;
  proposed_text: string | null;
  supporting_quote: string;
  reason: string;
  status: ProposalStatus;
  final_text: string | null;
  resolution: ProposalResolution;
  created_at: string;
  reviewed_at: string | null;
}

export interface BriefSnapshotRow {
  id: string;
  project_id: string;
  version: number;
  label: string | null;
  content: SnapshotContent;
  created_at: string;
}

export interface FinalBriefRow {
  id: string;
  project_id: string;
  version: number;
  status: FinalBriefStatus;
  content: FinalBriefContent;
  markdown: string | null;
  snapshot_id: string | null;
  client_link_id: string | null;
  parent_version_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  shared_at?: string | null;
  note_to_client?: string | null;
  finalised_at: string | null;
}

export interface VersionApprovalRow {
  id: string;
  version_id: string;
  role: ApprovalRole;
  builder_id: string | null;
  client_id: string | null;
  approver_name: string | null;
  link_id: string | null;
  approved_at: string;
}

export interface VersionFeedbackRow {
  id: string;
  version_id: string;
  kind: FeedbackKind;
  comment: string | null;
  author_name: string | null;
  link_id: string | null;
  created_at: string;
}

export interface ApprovalLogRow {
  id: number;
  project_id: string;
  version_id: string | null;
  builder_id: string | null;
  actor: ApprovalActor;
  event: ApprovalEvent;
  created_at: string;
}

export interface ProjectEventRow {
  id: number;
  project_id: string;
  builder_id: string;
  event_type: ProjectEventType;
  detail: Record<string, unknown>;
  created_at: string;
}

// ============================================================================
// Dashboard View Row Types
// ============================================================================

export interface BuilderDashboardProjectRow {
  project_id: string;
  builder_id: string;
  name: string;
  project_status: ProjectStatus;
  client_id: string | null;
  client_name: string | null;
  client_company: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  confirmed_count?: number;
  unclear_count: number;
  missing_count: number;
  pending_changes: number;
  awaiting_client_answers: number;
  active_brief_version: number | null;
  active_brief_status: FinalBriefStatus | null;
}

export interface BuilderDashboardClientRow {
  client_id: string;
  builder_id: string;
  name: string;
  email: string | null;
  company: string | null;
  is_archived: boolean;
  project_count: number;
  open_projects: number;
  last_activity: string | null;
}
