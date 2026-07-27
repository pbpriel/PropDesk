import { NextRequest, NextResponse } from 'next/server'
import { resolveStoredFile } from '@/lib/storage'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: NextRequest,
  { params }: { params: { path: string[] } },
) {
  const storageKey = params.path.join('/')
  const file = await resolveStoredFile(storageKey)

  if (!file) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
  }

  if (file.kind === 'redirect') {
    return NextResponse.redirect(file.url, 307)
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      'Content-Type': file.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
