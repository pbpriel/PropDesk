import { SignJWT, jwtVerify } from 'jose'
import { getJwtSecret } from '@/lib/auth'
import type { TicketAttachment } from '@/types/ticket'

/**
 * Short-lived signed links for ticket photos and videos.
 *
 * Files are never handed out by their storage address. Instead, whoever is
 * already allowed to see a ticket (the admin, or the tenant holding the
 * ticket's code) gets a link to /api/uploads/<key>?t=<token>, where the token
 * is signed with JWT_SECRET, names exactly one file and expires.
 */
const LINK_LIFETIME = '2h'

export async function signFileToken(storageKey: string): Promise<string | null> {
  const secret = getJwtSecret()
  if (!secret) return null
  return new SignJWT({ k: storageKey, use: 'file' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(LINK_LIFETIME)
    .sign(secret)
}

export async function fileTokenMatches(token: string | null, storageKey: string): Promise<boolean> {
  if (!token) return false
  const secret = getJwtSecret()
  if (!secret) return false
  try {
    const { payload } = await jwtVerify(token, secret)
    return payload.use === 'file' && payload.k === storageKey
  } catch {
    return false
  }
}

/** Replace each attachment's stored address with a signed, expiring app link. */
export async function withSignedUrls<T extends Pick<TicketAttachment, 'storage_key' | 'url'>>(
  attachments: T[],
): Promise<T[]> {
  return Promise.all(attachments.map(async attachment => {
    const token = await signFileToken(attachment.storage_key)
    const path = `/api/uploads/${attachment.storage_key}`
    return { ...attachment, url: token ? `${path}?t=${encodeURIComponent(token)}` : path }
  }))
}
