import { NextRequest, NextResponse } from 'next/server';
import { createBuilder, getBuilderByEmailForAuth } from '@/lib/db';
import { hashPassword } from '@/lib/auth/password';
import { issueBuilderSession, setSessionCookie } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      displayName?: unknown;
      email?: unknown;
      password?: unknown;
      confirmPassword?: unknown;
      registrationCode?: unknown;
    } | null;

    const displayName =
      typeof body?.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const confirmPassword =
      typeof body?.confirmPassword === 'string' ? body.confirmPassword : '';
    const registrationCode =
      typeof body?.registrationCode === 'string'
        ? body.registrationCode.trim()
        : '';

    const requiredCode = process.env.REGISTRATION_CODE?.trim();
    if (requiredCode && registrationCode !== requiredCode) {
      return NextResponse.json(
        { error: 'Invalid or missing invite code.' },
        { status: 403 }
      );
    }

    if (!displayName || !email || !password) {
      return NextResponse.json(
        { error: 'Display name, email, and password are required.' },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters.' },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: 'Passwords do not match.' },
        { status: 400 }
      );
    }

    const existing = await getBuilderByEmailForAuth(email);
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409 }
      );
    }

    const builder = await createBuilder({
      displayName,
      email,
      passwordHash: hashPassword(password),
    });

    const { token, expiresAt } = await issueBuilderSession(builder.id, {
      userAgent: request.headers.get('user-agent'),
    });

    const response = NextResponse.json({ builder }, { status: 201 });
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (err) {
    console.error('POST /api/auth/register error:', err);
    return NextResponse.json(
      { error: 'Unable to create account right now. Please try again.' },
      { status: 500 }
    );
  }
}
