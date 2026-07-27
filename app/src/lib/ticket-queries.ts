import type Database from 'better-sqlite3'
import type { TicketAttachment } from '@/types/ticket'

export function getAttachmentsForTickets(
  db: Database.Database,
  ticketIds: number[],
): Map<number, TicketAttachment[]> {
  const grouped = new Map<number, TicketAttachment[]>()
  if (ticketIds.length === 0) return grouped

  const placeholders = ticketIds.map(() => '?').join(', ')
  const rows = db.prepare(`
    SELECT *
    FROM ticket_attachments
    WHERE ticket_id IN (${placeholders})
    ORDER BY created_at ASC, id ASC
  `).all(...ticketIds) as TicketAttachment[]

  for (const row of rows) {
    const existing = grouped.get(row.ticket_id) ?? []
    existing.push(row)
    grouped.set(row.ticket_id, existing)
  }

  return grouped
}

export function attachToTickets<T extends { id: number }>(
  tickets: T[],
  attachmentsByTicket: Map<number, TicketAttachment[]>,
): Array<T & { attachments: TicketAttachment[] }> {
  return tickets.map(ticket => ({
    ...ticket,
    attachments: attachmentsByTicket.get(ticket.id) ?? [],
  }))
}
