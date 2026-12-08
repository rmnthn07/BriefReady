import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { DbError, updateBuilderProfile } from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

const ProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(320),
  })
  .strict();

export async function PATCH(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const bodyResult = await parseJsonBody(request, ProfileSchema, {
      maxBytes: 16 * 1024,
      invalidMessage: 'Display name and valid email are required.',
    });
    if (!bodyResult.ok) return bodyResult.response;

    const { displayName, email } = bodyResult.data;

    const updated = await updateBuilderProfile(builder.id, {
      displayName,
      email,
    });

    return NextResponse.json({ builder: updated });
  } catch (err) {
    if (err instanceof DbError && err.code === '23505') {
      return NextResponse.json(
        { error: 'Another builder account already uses this email.' },
        { status: 409 }
      );
    }
    safeLogError('PATCH /api/settings/profile', err);
    return NextResponse.json(
      { error: 'Unable to update profile.' },
      { status: 500 }
    );
  }
}
