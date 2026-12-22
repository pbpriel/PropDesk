import type { TicketAttachment } from '@/types/ticket'
import { queryAll } from '@/lib/db'
import { withSignedUrls } from '@/lib/file-access'

export async function getAttachmentsForTickets(
  ticketIds: number[],
): Promise<Map<number, TicketAttachment[]>> {
  const grouped = new Map<number, TicketAttachment[]>()
  if (ticketIds.length === 0) return grouped

  const placeholders = ticketIds.map(() => '?').join(', ')
  const rows = await queryAll<TicketAttachment>(`
    SELECT *
    FROM ticket_attachments
    WHERE ticket_id IN (${placeholders})
    ORDER BY created_at ASC, id ASC
  `, ticketIds)

  for (const row of rows) {
    const ticketId = Number(row.ticket_id)
    const existing = grouped.get(ticketId) ?? []
    existing.push({
      ...row,
      id: Number(row.id),
      ticket_id: ticketId,
      size_bytes: Number(row.size_bytes),
    })
    grouped.set(ticketId, existing)
  }

  // Never hand out storage addresses: every file gets a signed, expiring app link.
  for (const [ticketId, list] of Array.from(grouped.entries())) {
    grouped.set(ticketId, await withSignedUrls(list))
  }

  return grouped
}

export function attachToTickets<T extends { id: number }>(
  tickets: T[],
  attachmentsByTicket: Map<number, TicketAttachment[]>,
): Array<T & { attachments: TicketAttachment[] }> {
  return tickets.map(ticket => ({
    ...ticket,
    attachments: attachmentsByTicket.get(Number(ticket.id)) ?? [],
  }))
}

/** Remove fields that must never leave the server (e.g. the access-code hash). */
export function stripPrivateFields<T extends Record<string, unknown>>(ticket: T): Omit<T, 'access_code_hash'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { access_code_hash, ...rest } = ticket
  return rest
}
