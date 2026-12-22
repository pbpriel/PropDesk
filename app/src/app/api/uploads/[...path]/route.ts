import { NextRequest, NextResponse } from 'next/server'
import { resolveStoredFile } from '@/lib/storage'
import { verifyToken } from '@/lib/auth'
import { fileTokenMatches } from '@/lib/file-access'

export const dynamic = 'force-dynamic'

/**
 * Serves ticket photos and videos. Only two kinds of caller get a file:
 * - the signed-in admin (admin_token cookie), or
 * - anyone holding a valid, unexpired signed link for exactly this file
 *   (issued only to people who could already see the ticket).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { path: string[] } },
) {
  const storageKey = params.path.join('/')

  const adminCookie = request.cookies.get('admin_token')?.value
  const allowed =
    (adminCookie ? await verifyToken(adminCookie) : false) ||
    (await fileTokenMatches(request.nextUrl.searchParams.get('t'), storageKey))

  if (!allowed) {
    return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  }

  const file = await resolveStoredFile(storageKey)
  if (!file) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
  }

  const headers: Record<string, string> = {
    'Content-Type': file.mimeType,
    // Browser may keep it briefly; shared caches and CDNs must not.
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  }

  if (file.kind === 'stream') {
    if (file.size != null) headers['Content-Length'] = String(file.size)
    return new NextResponse(file.stream, { headers })
  }

  return new NextResponse(new Uint8Array(file.buffer), { headers })
}
