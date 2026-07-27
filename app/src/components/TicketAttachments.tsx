import type { TicketAttachment } from '@/types/ticket'
import { formatFileSize } from '@/lib/attachments'

interface TicketAttachmentsProps {
  attachments: TicketAttachment[]
  compact?: boolean
}

export function TicketAttachments({ attachments, compact = false }: TicketAttachmentsProps) {
  if (attachments.length === 0) return null

  if (compact) {
    return (
      <div className="flex flex-wrap gap-2 mt-2">
        {attachments.map(attachment => (
          <a
            key={attachment.id}
            href={attachment.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 transition"
          >
            {attachment.media_type === 'image' ? (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            )}
            {attachment.filename}
          </a>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
        Attachments ({attachments.length})
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {attachments.map(attachment => (
          <div key={attachment.id} className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
            {attachment.media_type === 'image' ? (
              <a href={attachment.url} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={attachment.url}
                  alt={attachment.filename}
                  className="w-full h-40 object-cover bg-slate-100"
                />
              </a>
            ) : (
              <video
                src={attachment.url}
                controls
                className="w-full h-40 object-cover bg-black"
                preload="metadata"
              />
            )}
            <div className="px-3 py-2">
              <a
                href={attachment.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-slate-800 hover:text-blue-600 truncate block"
              >
                {attachment.filename}
              </a>
              <p className="text-xs text-slate-400 mt-0.5">
                {formatFileSize(attachment.size_bytes)} · {attachment.media_type}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
