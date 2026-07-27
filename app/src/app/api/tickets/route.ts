import { NextRequest, NextResponse } from 'next/server'
import { execute, queryAll, queryOne } from '@/lib/db'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { attachToTickets, getAttachmentsForTickets } from '@/lib/ticket-queries'
import { apiErrorFromUnknown } from '@/lib/api-error'

export const dynamic = 'force-dynamic'

async function isAuthenticated() {
  const token = cookies().get('admin_token')?.value
  return token ? verifyToken(token) : false
}

export async function GET(request: NextRequest) {
  try {
    const email = new URL(request.url).searchParams.get('email')

    if (email) {
      const tickets = await queryAll<{ id: number }>(`
        SELECT t.*, p.name as property_name
        FROM tickets t
        LEFT JOIN properties p ON t.property_id = p.id
        WHERE t.tenant_email = ?
        ORDER BY t.created_at DESC
      `, [email])

      const attachmentsByTicket = await getAttachmentsForTickets(
        tickets.map(ticket => Number(ticket.id)),
      )

      return NextResponse.json(attachToTickets(tickets, attachmentsByTicket))
    }

    if (!(await isAuthenticated())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const tickets = await queryAll<{ id: number }>(`
      SELECT t.*, p.name as property_name
      FROM tickets t
      LEFT JOIN properties p ON t.property_id = p.id
      ORDER BY
        CASE t.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
        t.created_at DESC
    `)

    const attachmentsByTicket = await getAttachmentsForTickets(
      tickets.map(ticket => Number(ticket.id)),
    )

    return NextResponse.json(attachToTickets(tickets, attachmentsByTicket))
  } catch (error) {
    return apiErrorFromUnknown(error, 'Failed to load tickets')
  }
}

export async function POST(request: NextRequest) {
  try {
    const { property_id, tenant_name, tenant_email, tenant_phone, title, description, category, priority } =
      await request.json()

    if (!property_id || !tenant_name?.trim() || !tenant_email?.trim() || !title?.trim() || !description?.trim()) {
      return NextResponse.json({ error: 'Required fields missing' }, { status: 400 })
    }

    const property = await queryOne('SELECT id FROM properties WHERE id = ?', [Number(property_id)])
    if (!property) {
      return NextResponse.json({ error: 'Please select a valid property' }, { status: 400 })
    }

    const result = await execute(`
      INSERT INTO tickets (property_id, tenant_name, tenant_email, tenant_phone, title, description, category, priority)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      Number(property_id),
      tenant_name.trim(),
      tenant_email.trim(),
      tenant_phone?.trim() || null,
      title.trim(),
      description.trim(),
      category || 'general',
      priority || 'normal',
    ])

    return NextResponse.json({ id: Number(result.lastInsertRowid) }, { status: 201 })
  } catch (error) {
    console.error('Failed to create ticket:', error)
    return NextResponse.json({ error: 'Failed to submit ticket. Please try again.' }, { status: 500 })
  }
}
