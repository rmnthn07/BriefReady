import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getBuilderByEmailForAuth } from '@/lib/db';
import { verifyPassword } from '@/lib/auth/password';
import { issueBuilderSession, setSessionCookie } from '@/lib/auth/session';
import { parseJsonBody, safeLogError } from '@/lib/security/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const LoginSchema = z
  .object({
    email: z.string().trim().email().max(320),
    password: z.string().min(1).max(1024),
    rememberMe: z.boolean().optional().default(false),
  })
  .strict();

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const ipAllowed = await checkRateLimit({
      scope: 'login:ip',
      identifier: ip,
      maxRequests: 20,
      windowSeconds: 900,
    });
    if (!ipAllowed) {
      return NextResponse.json(
        { error: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
        { status: 429 }
      );
    }

    const parsed = await parseJsonBody(request, LoginSchema, {
      maxBytes: 16 * 1024,
      invalidMessage: 'Email and password are required.',
    });
    if (!parsed.ok) return parsed.response;

    const { email, password, rememberMe } = parsed.data;

    const emailAllowed = await checkRateLimit({
      scope: 'login:email',
      identifier: email.toLowerCase(),
      maxRequests: 10,
      windowSeconds: 900,
    });
    if (!emailAllowed) {
      return NextResponse.json(
        { error: 'Too many sign-in attempts for this account. Please try again later.' },
        { status: 429 }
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
    void _omitted;
    const response = NextResponse.json({ builder: publicBuilder });
    setSessionCookie(response, token, rememberMe ? expiresAt : undefined);
    return response;
  } catch (err) {
    safeLogError('POST /api/auth/login', err);
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 }
    );
  }
}
