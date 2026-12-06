import { NextRequest, NextResponse } from 'next/server';
import { getBuilderByEmailForAuth } from '@/lib/db';
import { verifyPassword } from '@/lib/auth/password';
import { issueBuilderSession, setSessionCookie } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
      password?: unknown;
      rememberMe?: unknown;
    } | null;

    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const rememberMe = Boolean(body?.rememberMe);

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required.' },
        { status: 400 }
      );
    }

    const builder = await getBuilderByEmailForAuth(email);
    if (!builder || !verifyPassword(password, builder.password_hash)) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    if (!builder.is_active) {
      return NextResponse.json(
        { error: 'This builder account is deactivated.' },
        { status: 403 }
      );
    }

    const { token, expiresAt } = await issueBuilderSession(builder.id, {
      rememberMe,
      userAgent: request.headers.get('user-agent'),
    });

    const { password_hash: _omitted, ...publicBuilder } = builder;
    const response = NextResponse.json({ builder: publicBuilder });
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 }
    );
  }
}
