import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import {
  DbError,
  getClientById,
  listClientProjects,
  updateClient,
} from '@/lib/db';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    const [client, projects] = await Promise.all([
      getClientById(id, builder.id),
      listClientProjects(id, builder.id),
    ]);

    if (!client) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    return NextResponse.json({ client, projects });
  } catch (err) {
    console.error('GET /api/clients/[id] error:', err);
    return NextResponse.json(
      { error: 'Unable to load client details.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      email?: unknown;
      company?: unknown;
      phone?: unknown;
      notes?: unknown;
      is_archived?: unknown;
    } | null;

    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Invalid request payload.' },
        { status: 400 }
      );
    }

    const patch: {
      name?: string;
      email?: string | null;
      company?: string | null;
      phone?: string | null;
      notes?: string | null;
      isArchived?: boolean;
    } = {};

    if (body.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name) {
        return NextResponse.json(
          { error: 'Client name cannot be empty.' },
          { status: 400 }
        );
      }
      patch.name = name;
    }

    if (body.email !== undefined) {
      patch.email =
        typeof body.email === 'string' ? body.email.trim() || null : null;
    }
    if (body.company !== undefined) {
      patch.company =
        typeof body.company === 'string' ? body.company.trim() || null : null;
    }
    if (body.phone !== undefined) {
      patch.phone =
        typeof body.phone === 'string' ? body.phone.trim() || null : null;
    }
    if (body.notes !== undefined) {
      patch.notes = typeof body.notes === 'string' ? body.notes : null;
    }
    if (body.is_archived !== undefined) {
      patch.isArchived = Boolean(body.is_archived);
    }

    const updated = await updateClient(id, builder.id, patch);
    if (!updated) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    return NextResponse.json({ client: updated });
  } catch (err) {
    if (err instanceof DbError && err.code === '23505') {
      return NextResponse.json(
        { error: 'Another client already uses this email.' },
        { status: 409 }
      );
    }
    console.error('PATCH /api/clients/[id] error:', err);
    return NextResponse.json(
      { error: 'Unable to update client.' },
      { status: 500 }
    );
  }
}
