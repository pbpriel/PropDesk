import { NextRequest, NextResponse } from 'next/server'
import { execute, queryOne } from '@/lib/db'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { apiErrorFromUnknown } from '@/lib/api-error'
import { accessCodeMatches } from '@/lib/access-code'

const ADMIN_STATUSES = new Set(['open', 'in_progress', 'resolved', 'closed'])

export const dynamic = 'force-dynamic'

async function isAuthenticated() {
  const token = cookies().get('admin_token')?.value
  return token ? verifyToken(token) : false
}

function isTenantEditBody(body: Record<string, unknown>) {
  return typeof body.access_code === 'string'
    && typeof body.title === 'string'
    && body.property_id != null
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const ticketId = Number(params.id)
    if (!Number.isInteger(ticketId) || ticketId <= 0) {
      return NextResponse.json({ error: 'Invalid ticket id' }, { status: 400 })
    }

    const ticket = await queryOne<{
      id: number
      status: string
      access_code_hash: string | null
    }>('SELECT id, status, access_code_hash FROM tickets WHERE id = ?', [ticketId])

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
    }

    const body = await request.json()

    if (isTenantEditBody(body)) {
      const {
        access_code,
        tenant_name,
        tenant_phone,
        property_id,
        title,
        description,
        category,
        priority,
      } = body

      // Tenants prove ownership with the ticket's access code (not just an email address).
      if (!accessCodeMatches(access_code, ticket.access_code_hash)) {
        return NextResponse.json({ error: 'The ticket code is not valid for this ticket' }, { status: 403 })
      }

      if (ticket.status !== 'open') {
        return NextResponse.json(
          { error: 'This ticket can no longer be edited because it is already being handled' },
          { status: 400 },
        )
      }

      if (!property_id || !tenant_name?.trim() || !title?.trim() || !description?.trim()) {
        return NextResponse.json({ error: 'Required fields missing' }, { status: 400 })
      }

      const property = await queryOne('SELECT id FROM properties WHERE id = ?', [Number(property_id)])
      if (!property) {
        return NextResponse.json({ error: 'Please select a valid property' }, { status: 400 })
      }

      await execute(`
        UPDATE tickets
        SET property_id = ?, tenant_name = ?, tenant_phone = ?, title = ?, description = ?,
            category = ?, priority = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [
        Number(property_id),
        tenant_name.trim(),
        tenant_phone?.trim() || null,
        title.trim(),
        description.trim(),
        category || 'general',
        priority || 'normal',
        ticketId,
      ])

      return NextResponse.json({ success: true })
    }

    if (!(await isAuthenticated())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { status, admin_notes } = body
    if (typeof status !== 'string' || !ADMIN_STATUSES.has(status)) {
      return NextResponse.json({ error: 'A valid status is required' }, { status: 400 })
    }

    await execute(`
      UPDATE tickets
      SET status = ?, admin_notes = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [status, admin_notes ?? null, ticketId])

    return NextResponse.json({ success: true })
  } catch (error) {
    return apiErrorFromUnknown(error, 'Failed to update ticket')
  }
}
