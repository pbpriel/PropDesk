export interface TicketAttachment {
  id: number
  ticket_id: number
  filename: string
  storage_key: string
  url: string
  mime_type: string
  media_type: 'image' | 'video'
  size_bytes: number
  created_at: string
}

export interface TicketWithAttachments {
  attachments?: TicketAttachment[]
}
