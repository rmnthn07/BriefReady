import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { parseJsonBody, safeLogError } from '@/lib/security/http';
import {
  createClient,
  createProject,
  DbError,
  getClientById,
  listDashboardProjects,
  logProjectEvent,
} from '@/lib/db';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const status = request.nextUrl.searchParams.get('status')?.trim();
    const clientId = request.nextUrl.searchParams.get('clientId')?.trim();
    const q = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() ?? '';

    const all = await listDashboardProjects(builder.id);
    const projects = all.filter((p) => {
      if (status && status !== 'all' && p.project_status !== status) {
        return false;
      }
      if (clientId && p.client_id !== clientId) {
        return false;
      }
      if (q) {
        const hay = [p.name, p.client_name ?? '', p.client_company ?? '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return NextResponse.json({ projects });
  } catch (err) {
    console.error('GET /api/projects error:', err);
    return NextResponse.json(
      { error: 'Unable to load projects.' },
      { status: 500 }
    );
  }
}

const CreateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    originalRequest: z.string().trim().min(1).max(50000),
    clientId: z.string().trim().nullable().optional(),
    newClient: z
      .object({
        name: z.string().trim().min(1).max(200),
        email: z.string().trim().email().max(320).nullable().optional().or(z.literal('')),
        company: z.string().trim().max(200).nullable().optional(),
      })
      .strict()
      .nullable()
      .optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const bodyResult = await parseJsonBody(request, CreateProjectSchema, {
      maxBytes: 128 * 1024,
      invalidMessage: 'Project name and original client request are required.',
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;

    const name = body.name;
    const originalRequest = body.originalRequest;

    let resolvedClientId: string | null = null;

    if (body.newClient) {
      const createdClient = await createClient({
        builderId: builder.id,
        name: body.newClient.name,
        email: body.newClient.email?.trim() || null,
        company: body.newClient.company?.trim() || null,
      });
      resolvedClientId = createdClient.id;
    } else if (body.clientId) {
      const cid = body.clientId;
      if (!UUID_RE.test(cid)) {
        return NextResponse.json(
          { error: 'Selected client was not found.' },
          { status: 404 }
        );
      }
      const ownedClient = await getClientById(cid, builder.id);
      if (!ownedClient) {
        return NextResponse.json(
          { error: 'Selected client was not found.' },
          { status: 404 }
        );
      }
      resolvedClientId = ownedClient.id;
    }

    const project = await createProject({
      builderId: builder.id,
      clientId: resolvedClientId,
      name,
      originalRequest,
    });

    await logProjectEvent({
      projectId: project.id,
      builderId: builder.id,
      eventType: 'project_created',
      detail: { name: project.name },
    });

    if (resolvedClientId) {
      await logProjectEvent({
        projectId: project.id,
        builderId: builder.id,
        eventType: 'client_assigned',
        detail: { client_id: resolvedClientId },
      });
    }

    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    if (err instanceof DbError && err.code === '23505') {
      return NextResponse.json(
        { error: 'A client with this email already exists.' },
        { status: 409 }
      );
    }
    safeLogError('POST /api/projects', err);
    return NextResponse.json(
      { error: 'Unable to create project.' },
      { status: 500 }
    );
  }
}
