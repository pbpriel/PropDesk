import { NextRequest, NextResponse } from 'next/server'
import { readStoredFile } from '@/lib/storage'

export async function GET(
  _request: NextRequest,
  { params }: { params: { path: string[] } },
) {
  const storageKey = params.path.join('/')
  const file = readStoredFile(storageKey)

  if (!file) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      'Content-Type': file.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
