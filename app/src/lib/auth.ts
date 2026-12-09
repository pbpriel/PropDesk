import { SignJWT, jwtVerify } from 'jose'

const isProduction = process.env.NODE_ENV === 'production'

/**
 * Admin password. In production it MUST be set; there is no default.
 * In local development only, "admin123" is used if nothing is set.
 */
export function getAdminPassword(): string | null {
  const value = process.env.ADMIN_PASSWORD
  if (value) return value
  return isProduction ? null : 'admin123'
}

/**
 * Secret used to sign admin sessions. In production it MUST be set; there is no default.
 */
export function getJwtSecret(): Uint8Array | null {
  const value = process.env.JWT_SECRET
  if (value) return new TextEncoder().encode(value)
  return isProduction ? null : new TextEncoder().encode('dev-only-insecure-secret')
}

export async function createToken(): Promise<string> {
  const secret = getJwtSecret()
  if (!secret) throw new Error('JWT_SECRET is not configured')
  return new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(secret)
}

export async function verifyToken(token: string): Promise<boolean> {
  const secret = getJwtSecret()
  if (!secret) return false
  try {
    await jwtVerify(token, secret)
    return true
  } catch {
    return false
  }
}
