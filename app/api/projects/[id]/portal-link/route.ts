import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getAppBaseUrl } from '@/lib/auth/supabase-oauth';
import { getOwnedProject, getSupabaseAdmin } from '@/lib/db';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BodySchema = z
  .object({
    forceNew: z.boolean().optional(),
  })
  .optional();

export async function POST(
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
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const project = await getOwnedProject(id, builder.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const rawBody = await request.json().catch(() => undefined);
    const parsed = BodySchema.safeParse(rawBody);
    const forceNew = parsed.success ? Boolean(parsed.data?.forceNew) : false;

    const db = getSupabaseAdmin();
    const existingRes = await db
      .from('share_links')
      .select('id')
      .eq('project_id', id)
      .eq('kind', 'portal')
      .eq('revoked', false)
      .maybeSingle();

    if (existingRes.error) {
      throw existingRes.error;
    }

    if (existingRes.data && !forceNew) {
      return NextResponse.json({
        exists: true,
        created: false,
        url: null,
      });
    }

    if (existingRes.data && forceNew) {
      const revokeRes = await db
        .from('share_links')
        .update({ revoked: true })
        .eq('project_id', id)
        .eq('kind', 'portal')
        .eq('revoked', false);

      if (revokeRes.error) {
        throw revokeRes.error;
      }
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');

    const insertRes = await db
      .from('share_links')
      .insert({
        project_id: id,
        token_hash: tokenHash,
        kind: 'portal',
        revoked: false,
      })
      .select('id')
      .single();

    if (insertRes.error) {
      throw insertRes.error;
    }

    const url = `${getAppBaseUrl(request)}/c/${token}`;

    return NextResponse.json(
      {
        exists: true,
        created: true,
        url,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/projects/[id]/portal-link error:', error);
    return NextResponse.json(
      { error: 'Unable to create the client portal link.' },
      { status: 500 }
    );
  }
}
