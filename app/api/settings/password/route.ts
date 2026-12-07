import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import {
  getBuilderByEmailForAuth,
  updateBuilderPasswordHash,
} from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const current = await getAuthenticatedBuilder();
    if (!current) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as {
      currentPassword?: unknown;
      newPassword?: unknown;
      confirmPassword?: unknown;
    } | null;

    const currentPassword =
      typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword =
      typeof body?.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword =
      typeof body?.confirmPassword === 'string' ? body.confirmPassword : '';

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: 'New password must be at least 8 characters.' },
        { status: 400 }
      );
    }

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
    console.error('POST /api/settings/password error:', err);
    return NextResponse.json(
      { error: 'Unable to update password.' },
      { status: 500 }
    );
  }
}
