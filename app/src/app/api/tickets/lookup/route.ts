import { NextRequest, NextResponse } from 'next/server'
import { queryAll } from '@/lib/db'
import { attachToTickets, getAttachmentsForTickets, stripPrivateFields } from '@/lib/ticket-queries'
import { apiErrorFromUnknown } from '@/lib/api-error'
import { hashAccessCode, normalizeAccessCode } from '@/lib/access-code'

export const dynamic = 'force-dynamic'

const MAX_CODES = 20

/**
 * Tenant lookup: returns only the tickets whose access codes the tenant knows.
 * Codes travel in the request body (not the URL) so they don't end up in logs.
 * Body: { codes: string[] }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const rawCodes: unknown[] = Array.isArray(body.codes) ? body.codes : []

    const hashes = Array.from(new Set(
      rawCodes
        .filter((c): c is string => typeof c === 'string')
        .map(normalizeAccessCode)
        .filter(c => c.length === 10)
        .map(hashAccessCode),
    )).slice(0, MAX_CODES)

    if (hashes.length === 0) {
      return NextResponse.json([])
    }

    const placeholders = hashes.map(() => '?').join(', ')
    const tickets = await queryAll<{ id: number; access_code_hash?: string | null }>(`
      SELECT t.*, p.name as property_name
      FROM tickets t
      LEFT JOIN properties p ON t.property_id = p.id
      WHERE t.access_code_hash IN (${placeholders})
      ORDER BY t.created_at DESC
    `, hashes)

    const attachmentsByTicket = await getAttachmentsForTickets(
      tickets.map(ticket => Number(ticket.id)),
    )

    return NextResponse.json(attachToTickets(tickets.map(stripPrivateFields), attachmentsByTicket))
  } catch (error) {
    return apiErrorFromUnknown(error, 'Failed to look up tickets')
  }
}
