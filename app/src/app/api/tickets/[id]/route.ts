import { NextRequest, NextResponse } from 'next/server'
import { execute, queryOne } from '@/lib/db'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'

async function isAuthenticated() {
  const token = cookies().get('admin_token')?.value
  return token ? verifyToken(token) : false
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const ticketId = Number(params.id)
  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return NextResponse.json({ error: 'Invalid ticket id' }, { status: 400 })
  }

  const ticket = await queryOne<{
    id: number
    tenant_email: string
    status: string
  }>('SELECT id, tenant_email, status FROM tickets WHERE id = ?', [ticketId])

  if (!ticket) {
    return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  }

  const body = await request.json()

  if (await isAuthenticated()) {
    const { status, admin_notes } = body
    await execute(`
      UPDATE tickets
      SET status = ?, admin_notes = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [status, admin_notes ?? null, ticketId])

    return NextResponse.json({ success: true })
  }

  const {
    tenant_email,
    tenant_name,
    tenant_phone,
    property_id,
    title,
    description,
    category,
    priority,
  } = body

  if (!tenant_email?.trim()) {
    return NextResponse.json({ error: 'Email is required to edit a ticket' }, { status: 401 })
  }

  if (normalizeEmail(ticket.tenant_email) !== normalizeEmail(tenant_email)) {
    return NextResponse.json({ error: 'You can only edit your own tickets' }, { status: 403 })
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
