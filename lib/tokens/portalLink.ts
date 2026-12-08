import 'server-only';
import { createHash, randomBytes } from 'node:crypto';

export interface ActivePortalLinkInfo {
  created_at: string;
}

export interface RotatePortalLinkResult {
  created: boolean;
  created_at: string;
}

export interface PortalLinkDeps {
  findActivePortalLink: (projectId: string) => Promise<ActivePortalLinkInfo | null>;
  rotatePortalLink: (input: {
    projectId: string;
    builderId: string;
    tokenHash: string;
    rotate: boolean;
  }) => Promise<RotatePortalLinkResult>;
}

export type PortalLinkResponse =
  | { status: 200; body: { exists: true; created_at: string } }
  | { status: 201; body: { exists: false; url: string; created_at: string } }
  | { status: 404; body: { error: string } }
  | { status: 409; body: { error: 'link_exists' } };

export function generatePortalToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  return { token, tokenHash };
}

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  const msg = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
  return code === '23505' || msg.includes('one_active_portal_link');
}

function isProjectNotFound(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
  return msg.includes('project_not_found');
}

export async function handlePortalLinkRequest(
  input: {
    projectId: string;
    builderId: string;
    baseUrl: string;
    rotate: boolean;
  },
  deps: PortalLinkDeps
): Promise<PortalLinkResponse> {
  if (!input.rotate) {
    const existing = await deps.findActivePortalLink(input.projectId);
    if (existing) {
      return {
        status: 200,
        body: { exists: true, created_at: existing.created_at },
      };
    }
  }

  const { token, tokenHash } = generatePortalToken();
  const url = `${input.baseUrl.replace(/\/$/, '')}/c/${token}`;

  try {
    const result = await deps.rotatePortalLink({
      projectId: input.projectId,
      builderId: input.builderId,
      tokenHash,
      rotate: input.rotate,
    });

    if (!result.created) {
      return {
        status: 200,
        body: { exists: true, created_at: result.created_at },
      };
    }

    return {
      status: 201,
      body: { exists: false, url, created_at: result.created_at },
    };
  } catch (err) {
    if (isUniqueViolation(err)) {
      return { status: 409, body: { error: 'link_exists' } };
    }
    if (isProjectNotFound(err)) {
      return { status: 404, body: { error: 'Project not found.' } };
    }
    throw err;
  }
}
