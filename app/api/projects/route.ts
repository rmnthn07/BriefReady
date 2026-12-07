import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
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

export async function POST(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      originalRequest?: unknown;
      clientId?: unknown;
      newClient?: {
        name?: unknown;
        email?: unknown;
        company?: unknown;
      } | null;
    } | null;

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const originalRequest =
      typeof body?.originalRequest === 'string'
        ? body.originalRequest.trim()
        : '';

    if (!name) {
      return NextResponse.json(
        { error: 'Project name is required.' },
        { status: 400 }
      );
    }

    if (!originalRequest) {
      return NextResponse.json(
        { error: 'Original client request is required.' },
        { status: 400 }
      );
    }

    let resolvedClientId: string | null = null;

    if (body?.newClient && typeof body.newClient === 'object') {
      const cName =
        typeof body.newClient.name === 'string'
          ? body.newClient.name.trim()
          : '';
      const cEmail =
        typeof body.newClient.email === 'string'
          ? body.newClient.email.trim()
          : '';
      const cCompany =
        typeof body.newClient.company === 'string'
          ? body.newClient.company.trim()
          : '';

      if (!cName) {
        return NextResponse.json(
          { error: 'New client name is required.' },
          { status: 400 }
        );
      }

      const createdClient = await createClient({
        builderId: builder.id,
        name: cName,
        email: cEmail || null,
        company: cCompany || null,
      });
      resolvedClientId = createdClient.id;
    } else if (typeof body?.clientId === 'string' && body.clientId.trim()) {
      const cid = body.clientId.trim();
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
    console.error('POST /api/projects error:', err);
    return NextResponse.json(
      { error: 'Unable to create project.' },
      { status: 500 }
    );
  }
}
