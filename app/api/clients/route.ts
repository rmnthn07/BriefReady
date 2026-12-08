import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { createClient, DbError, listBuilderClients } from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

const CreateClientSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    email: z.string().trim().email().max(320).nullable().optional().or(z.literal('')),
    company: z.string().trim().max(200).nullable().optional(),
    phone: z.string().trim().max(60).nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const includeArchived =
      request.nextUrl.searchParams.get('includeArchived') === 'true';
    const q = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() ?? '';

    const allClients = await listBuilderClients(builder.id, {
      includeArchived,
    });

    const clients = q
      ? allClients.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.email?.toLowerCase().includes(q) ?? false) ||
            (c.company?.toLowerCase().includes(q) ?? false)
        )
      : allClients;

    return NextResponse.json({ clients });
  } catch (err) {
    console.error('GET /api/clients error:', err);
    return NextResponse.json(
      { error: 'Unable to load clients.' },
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

    const bodyResult = await parseJsonBody(request, CreateClientSchema, {
      maxBytes: 32 * 1024,
      invalidMessage: 'Client name is required and fields must be valid.',
    });
    if (!bodyResult.ok) return bodyResult.response;

    const { name, email, company, phone, notes } = bodyResult.data;

    const client = await createClient({
      builderId: builder.id,
      name,
      email: email?.trim() || null,
      company: company?.trim() || null,
      phone: phone?.trim() || null,
      notes: notes ?? null,
    });

    return NextResponse.json({ client }, { status: 201 });
  } catch (err) {
    if (err instanceof DbError && err.code === '23505') {
      return NextResponse.json(
        { error: 'A client with this email already exists.' },
        { status: 409 }
      );
    }
    safeLogError('POST /api/clients', err);
    return NextResponse.json(
      { error: 'Unable to create client.' },
      { status: 500 }
    );
  }
}
