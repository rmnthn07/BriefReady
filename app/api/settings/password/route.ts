import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import {
  getBuilderByEmailForAuth,
  updateBuilderPasswordHash,
} from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

const PasswordSchema = z
  .object({
    currentPassword: z.string().max(1024).optional().default(''),
    newPassword: z.string().min(8).max(1024),
    confirmPassword: z.string().min(8).max(1024),
  })
  .strict();

export async function POST(request: NextRequest) {
  try {
    const current = await getAuthenticatedBuilder();
    if (!current) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const bodyResult = await parseJsonBody(request, PasswordSchema, {
      maxBytes: 16 * 1024,
      invalidMessage: 'New password must be at least 8 characters.',
    });
    if (!bodyResult.ok) return bodyResult.response;

    const { currentPassword, newPassword, confirmPassword } = bodyResult.data;

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: 'New passwords do not match.' },
        { status: 400 }
      );
    }

    const fullBuilder = await getBuilderByEmailForAuth(current.email);
    if (!fullBuilder) {
      return NextResponse.json(
        { error: 'Builder account not found.' },
        { status: 404 }
      );
    }

    const hasLocalPassword = !fullBuilder.password_hash.startsWith('!');
    if (
      hasLocalPassword &&
      !verifyPassword(currentPassword, fullBuilder.password_hash)
    ) {
      return NextResponse.json(
        { error: 'Current password is incorrect.' },
        { status: 401 }
      );
    }

    await updateBuilderPasswordHash(fullBuilder.id, hashPassword(newPassword));
    return NextResponse.json({ ok: true });
  } catch (err) {
    safeLogError('POST /api/settings/password', err);
    return NextResponse.json(
      { error: 'Unable to update password.' },
      { status: 500 }
    );
  }
}
