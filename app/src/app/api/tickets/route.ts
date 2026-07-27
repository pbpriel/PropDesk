import { NextRequest, NextResponse } from 'next/server'
import getDb from '@/lib/db'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { attachToTickets, getAttachmentsForTickets } from '@/lib/ticket-queries'

async function isAuthenticated() {
  const token = cookies().get('admin_token')?.value
  return token ? verifyToken(token) : false
}

export async function GET(request: NextRequest) {
  const email = new URL(request.url).searchParams.get('email')
  const db = getDb()

  if (email) {
    const tickets = db.prepare(`
      SELECT t.*, p.name as property_name
      FROM tickets t
      LEFT JOIN properties p ON t.property_id = p.id
      WHERE t.tenant_email = ?
      ORDER BY t.created_at DESC
    `).all(email) as Array<{ id: number }>

    const attachmentsByTicket = getAttachmentsForTickets(
      db,
      tickets.map(ticket => ticket.id),
    )

    return NextResponse.json(attachToTickets(tickets, attachmentsByTicket))
  }

  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const tickets = db.prepare(`
    SELECT t.*, p.name as property_name
    FROM tickets t
    LEFT JOIN properties p ON t.property_id = p.id
    ORDER BY
      CASE t.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
      t.created_at DESC
  `).all() as Array<{ id: number }>

  const attachmentsByTicket = getAttachmentsForTickets(
    db,
    tickets.map(ticket => ticket.id),
  )

  return NextResponse.json(attachToTickets(tickets, attachmentsByTicket))
}

export async function POST(request: NextRequest) {
  try {
    const { property_id, tenant_name, tenant_email, tenant_phone, title, description, category, priority } =
      await request.json()

    if (!property_id || !tenant_name?.trim() || !tenant_email?.trim() || !title?.trim() || !description?.trim()) {
      return NextResponse.json({ error: 'Required fields missing' }, { status: 400 })
    }

    const db = getDb()
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(Number(property_id))
    if (!property) {
      return NextResponse.json({ error: 'Please select a valid property' }, { status: 400 })
    }

    const result = db.prepare(`
      INSERT INTO tickets (property_id, tenant_name, tenant_email, tenant_phone, title, description, category, priority)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      Number(property_id),
      tenant_name.trim(),
      tenant_email.trim(),
      tenant_phone?.trim() || null,
      title.trim(),
      description.trim(),
      category || 'general',
      priority || 'normal',
    )

    return NextResponse.json({ id: result.lastInsertRowid }, { status: 201 })
  } catch (error) {
    console.error('Failed to create ticket:', error)
    return NextResponse.json({ error: 'Failed to submit ticket. Please try again.' }, { status: 500 })
  }
}
