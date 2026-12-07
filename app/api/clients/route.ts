import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { createClient, DbError, listBuilderClients } from '@/lib/db';

export const runtime = 'nodejs';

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

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      email?: unknown;
      company?: unknown;
      phone?: unknown;
      notes?: unknown;
    } | null;

    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const company =
      typeof body?.company === 'string' ? body.company.trim() : '';
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    const notes = typeof body?.notes === 'string' ? body.notes : null;

    if (!name) {
      return NextResponse.json(
        { error: 'Client name is required.' },
        { status: 400 }
      );
    }

    const client = await createClient({
      builderId: builder.id,
      name,
      email: email || null,
      company: company || null,
      phone: phone || null,
      notes,
    });

    return NextResponse.json({ client }, { status: 201 });
  } catch (err) {
    if (err instanceof DbError && err.code === '23505') {
      return NextResponse.json(
        { error: 'A client with this email already exists.' },
        { status: 409 }
      );
    }
    console.error('POST /api/clients error:', err);
    return NextResponse.json(
      { error: 'Unable to create client.' },
      { status: 500 }
    );
  }
}
