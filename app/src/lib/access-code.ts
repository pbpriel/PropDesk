import { createHash, randomInt, timingSafeEqual } from 'crypto'

// Unambiguous characters (no 0/O, 1/I/L) so codes are easy to read and type.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 10

/** A new random ticket access code, shown once to the tenant, e.g. "K7MQ2-XR9TA". */
export function generateAccessCode(): string {
  let raw = ''
  for (let i = 0; i < CODE_LENGTH; i++) {
    raw += ALPHABET[randomInt(ALPHABET.length)]
  }
  return `${raw.slice(0, 5)}-${raw.slice(5)}`
}

/** Normalise what a tenant typed: uppercase, no spaces or dashes. */
export function normalizeAccessCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Only the hash is stored in the database, never the code itself. */
export function hashAccessCode(code: string): string {
  return createHash('sha256').update(normalizeAccessCode(code)).digest('hex')
}

/** Constant-time comparison of a typed code against a stored hash. */
export function accessCodeMatches(code: unknown, storedHash: string | null | undefined): boolean {
  if (typeof code !== 'string' || !storedHash) return false
  const normalized = normalizeAccessCode(code)
  if (normalized.length !== CODE_LENGTH) return false
  const a = Buffer.from(hashAccessCode(normalized), 'hex')
  const b = Buffer.from(storedHash, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Constant-time string comparison (used for the admin password). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}
