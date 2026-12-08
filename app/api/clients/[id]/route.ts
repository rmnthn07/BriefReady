import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import {
  DbError,
  getClientById,
  listClientProjects,
  updateClient,
} from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

const UpdateClientSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    email: z.string().trim().email().max(320).nullable().optional().or(z.literal('')),
    company: z.string().trim().max(200).nullable().optional(),
    phone: z.string().trim().max(60).nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
    is_archived: z.boolean().optional(),
  })
  .strict();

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

    const bodyResult = await parseJsonBody(request, UpdateClientSchema, {
      maxBytes: 32 * 1024,
      invalidMessage: 'Invalid request payload.',
    });
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;

    const patch: {
      name?: string;
      email?: string | null;
      company?: string | null;
      phone?: string | null;
      notes?: string | null;
      isArchived?: boolean;
    } = {};

    if (body.name !== undefined) {
      patch.name = body.name;
    }
    if (body.email !== undefined) {
      patch.email = body.email?.trim() || null;
    }
    if (body.company !== undefined) {
      patch.company = body.company?.trim() || null;
    }
    if (body.phone !== undefined) {
      patch.phone = body.phone?.trim() || null;
    }
    if (body.notes !== undefined) {
      patch.notes = body.notes;
    }
    if (body.is_archived !== undefined) {
      patch.isArchived = body.is_archived;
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
    safeLogError('PATCH /api/clients/[id]', err);
    return NextResponse.json(
      { error: 'Unable to update client.' },
      { status: 500 }
    );
  }
}
