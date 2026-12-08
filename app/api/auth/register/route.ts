import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getEnv } from '@/lib/env';
import { createBuilder, getBuilderByEmailForAuth } from '@/lib/db';
import { hashPassword } from '@/lib/auth/password';
import { issueBuilderSession, setSessionCookie } from '@/lib/auth/session';
import { parseJsonBody, safeLogError } from '@/lib/security/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const RegisterSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(320),
    password: z.string().min(8).max(1024),
    confirmPassword: z.string().min(8).max(1024),
    registrationCode: z.string().trim().max(200).optional().default(''),
  })
  .strict();

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit({
      scope: 'register:ip',
      identifier: ip,
      maxRequests: 10,
      windowSeconds: 900,
    });
    if (!allowed) {
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again later.' },
        { status: 429 }
      );
    }

    const parsed = await parseJsonBody(request, RegisterSchema, {
      maxBytes: 16 * 1024,
      invalidMessage: 'Display name, valid email, and password (8+ chars) are required.',
    });
    if (!parsed.ok) return parsed.response;

    const { displayName, email, password, confirmPassword, registrationCode } = parsed.data;

    const requiredCode = getEnv().REGISTRATION_CODE;
    if (requiredCode && registrationCode !== requiredCode) {
      return NextResponse.json(
        { error: 'Invalid or missing invite code.' },
        { status: 403 }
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
    safeLogError('POST /api/auth/register', err);
    return NextResponse.json(
      { error: 'Unable to create account right now. Please try again.' },
      { status: 500 }
    );
  }
}
