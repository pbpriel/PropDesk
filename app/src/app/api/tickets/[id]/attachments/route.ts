import { NextRequest, NextResponse } from 'next/server'
import { execute, queryOne } from '@/lib/db'
import {
  getMediaType,
  isUploadFile,
  MAX_ATTACHMENTS_PER_TICKET,
  validateUploadFile,
} from '@/lib/attachments'
import { storeTicketFile } from '@/lib/storage'
import { withSignedUrls } from '@/lib/file-access'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { accessCodeMatches } from '@/lib/access-code'

async function isAdmin() {
  const token = cookies().get('admin_token')?.value
  return token ? verifyToken(token) : false
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const ticketId = Number(params.id)
  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return NextResponse.json({ error: 'Invalid ticket id' }, { status: 400 })
  }

  const ticket = await queryOne<{ id: number; access_code_hash: string | null }>(
    'SELECT id, access_code_hash FROM tickets WHERE id = ?',
    [ticketId],
  )
  if (!ticket) {
    return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  }

  const existingCount = await queryOne<{ count: number }>(
    'SELECT COUNT(*) as count FROM ticket_attachments WHERE ticket_id = ?',
    [ticketId],
  )

  const formData = await request.formData()

  // Only the admin or the tenant holding this ticket's code may add files.
  if (!(await isAdmin()) && !accessCodeMatches(formData.get('access_code'), ticket.access_code_hash)) {
    return NextResponse.json({ error: 'Not allowed to add files to this ticket' }, { status: 403 })
  }

  const files = formData.getAll('files').filter(isUploadFile)

  if (files.length === 0) {
    return NextResponse.json({ error: 'No files provided' }, { status: 400 })
  }

  const currentCount = Number(existingCount?.count ?? 0)
  if (currentCount + files.length > MAX_ATTACHMENTS_PER_TICKET) {
    return NextResponse.json(
      { error: `Each ticket can have up to ${MAX_ATTACHMENTS_PER_TICKET} attachments` },
      { status: 400 },
    )
  }

  const validationErrors: string[] = []
  for (const file of files) {
    const error = validateUploadFile(file)
    if (error) validationErrors.push(error)
  }

  if (validationErrors.length > 0) {
    return NextResponse.json({ error: validationErrors.join('. ') }, { status: 400 })
  }

  const saved = []

  try {
    for (const file of files) {
      const mediaType = getMediaType(file.type)!
      const { storageKey, url } = await storeTicketFile(ticketId, file)
      const result = await execute(`
        INSERT INTO ticket_attachments (
          ticket_id, filename, storage_key, url, mime_type, media_type, size_bytes
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        ticketId,
        file.name,
        storageKey,
        url,
        file.type,
        mediaType,
        file.size,
      ])

      saved.push({
        id: Number(result.lastInsertRowid),
        ticket_id: ticketId,
        filename: file.name,
        storage_key: storageKey,
        url,
        mime_type: file.type,
        media_type: mediaType,
        size_bytes: file.size,
      })
    }
  } catch (error) {
    console.error('Failed to store ticket attachment:', error)
    return NextResponse.json({ error: 'Failed to upload one or more files' }, { status: 500 })
  }

  return NextResponse.json({ attachments: await withSignedUrls(saved) }, { status: 201 })
}
