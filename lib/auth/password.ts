import 'server-only';
import bcrypt from 'bcryptjs';
import { scryptSync, timingSafeEqual } from 'node:crypto';

const BCRYPT_ROUNDS = 12;

/**
 * Hashes a plain-text password using pure-JS bcrypt (cost 12).
 */
export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

/**
 * Verifies a plain-text password against a stored bcrypt (or legacy scrypt) hash in constant time.
 * Rejects OAuth-only sentinel values (prefixed with '!') and malformed hashes.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || storedHash.startsWith('!')) {
    return false;
  }

  if (
    storedHash.startsWith('$2a$') ||
    storedHash.startsWith('$2b$') ||
    storedHash.startsWith('$2y$')
  ) {
    return bcrypt.compareSync(password, storedHash);
  }

  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const expected = Buffer.from(expectedHex, 'hex');
  const actual = scryptSync(password, salt, expected.length);

  if (actual.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(actual, expected);
}
