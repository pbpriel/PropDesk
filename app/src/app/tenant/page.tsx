'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { StatusBadge } from '@/components/badges'
import { TicketAttachments } from '@/components/TicketAttachments'
import type { TicketAttachment } from '@/types/ticket'
import { formatFileSize, MAX_ATTACHMENTS_PER_TICKET, validateAttachmentFile } from '@/lib/attachments'

interface Property {
  id: number
  name: string
  address: string
}

interface Ticket {
  id: number
  property_id: number
  property_name: string
  tenant_name: string
  tenant_email: string
  tenant_phone: string | null
  title: string
  description: string
  category: string
  priority: string
  status: string
  created_at: string
  attachments?: TicketAttachment[]
}

const EDITABLE_STATUSES = new Set(['open'])

// Ticket codes are remembered on this device so tenants don't have to retype them.
const CODES_STORAGE_KEY = 'propdesk_ticket_codes'

interface SavedCode {
  id: number
  code: string
}

function loadSavedCodes(): SavedCode[] {
  try {
    const raw = window.localStorage.getItem(CODES_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed)
      ? parsed.filter((c): c is SavedCode => typeof c?.id === 'number' && typeof c?.code === 'string')
      : []
  } catch {
    return []
  }
}

function saveCodes(codes: SavedCode[]) {
  try {
    window.localStorage.setItem(CODES_STORAGE_KEY, JSON.stringify(codes))
  } catch {
    // Storage unavailable (private mode etc.) — codes just won't be remembered.
  }
}

function rememberCode(id: number, code: string): SavedCode[] {
  const codes = loadSavedCodes().filter(c => c.id !== id)
  codes.unshift({ id, code })
  saveCodes(codes)
  return codes
}

const CATEGORIES = [
  { value: 'plumbing', label: 'Plumbing' },
  { value: 'electrical', label: 'Electrical' },
  { value: 'hvac', label: 'HVAC / Climate Control' },
  { value: 'maintenance', label: 'General Maintenance' },
  { value: 'security', label: 'Security / Locks' },
  { value: 'pest', label: 'Pest Control' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'general', label: 'Other' },
]

const PRIORITIES = [
  { value: 'low', label: 'Low', desc: 'Non-urgent, can wait a few days' },
  { value: 'normal', label: 'Normal', desc: 'Needs attention within a week' },
  { value: 'high', label: 'High', desc: 'Urgent — please respond soon' },
  { value: 'urgent', label: 'Emergency', desc: 'Safety risk or major damage' },
]

const PRIORITY_COLORS: Record<string, string> = {
  low: 'border-slate-200',
  normal: 'border-blue-200',
  high: 'border-orange-200',
  urgent: 'border-red-200',
}
const PRIORITY_SELECTED: Record<string, string> = {
  low: 'border-slate-400 bg-slate-50',
  normal: 'border-blue-500 bg-blue-50',
  high: 'border-orange-500 bg-orange-50',
  urgent: 'border-red-500 bg-red-50',
}

type View = 'form' | 'success' | 'track'

const EMPTY_FORM = {
  property_id: '',
  tenant_name: '',
  tenant_email: '',
  tenant_phone: '',
  title: '',
  description: '',
  category: 'general',
  priority: 'normal',
}

export default function TenantPage() {
  const [view, setView] = useState<View>('form')
  const [properties, setProperties] = useState<Property[]>([])
  const [loading, setLoading] = useState(false)
  const [submittedId, setSubmittedId] = useState<number | null>(null)
  const [submittedCode, setSubmittedCode] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)

  const [trackCode, setTrackCode] = useState('')
  const [savedCodes, setSavedCodes] = useState<SavedCode[]>([])
  const [trackError, setTrackError] = useState('')
  const [myTickets, setMyTickets] = useState<Ticket[]>([])
  const [trackLoading, setTrackLoading] = useState(false)
  const [trackSearched, setTrackSearched] = useState(false)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null)
  const [editForm, setEditForm] = useState(EMPTY_FORM)
  const [editLoading, setEditLoading] = useState(false)
  const [editError, setEditError] = useState('')
  const [editFiles, setEditFiles] = useState<File[]>([])
  const [editFileError, setEditFileError] = useState('')

  useEffect(() => {
    setSavedCodes(loadSavedCodes())
  }, [])

  useEffect(() => {
    if (view === 'track') {
      void lookupTickets(loadSavedCodes())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])

  useEffect(() => {
    // Never let a failed request crash the page (e.g. a preview with no database):
    // keep the list empty and tell the tenant instead.
    fetch('/api/properties')
      .then(async r => {
        const data = await r.json().catch(() => null)
        if (r.ok && Array.isArray(data)) {
          setProperties(data)
        } else {
          setProperties([])
          setSubmitError('Properties could not be loaded. Please try again later.')
        }
      })
      .catch(() => {
        setProperties([])
        setSubmitError('Properties could not be loaded. Please check your connection and try again.')
      })
  }, [])

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    setFileError('')

    if (files.length > MAX_ATTACHMENTS_PER_TICKET) {
      setFileError(`You can attach up to ${MAX_ATTACHMENTS_PER_TICKET} files per ticket`)
      setSelectedFiles([])
      e.target.value = ''
      return
    }

    const errors = files.map(file => validateAttachmentFile(file)).filter(Boolean)
    if (errors.length > 0) {
      setFileError(errors.join('. '))
      setSelectedFiles([])
      e.target.value = ''
      return
    }

    setSelectedFiles(files)
  }

  function codeFor(ticketId: number): string {
    return savedCodes.find(c => c.id === ticketId)?.code ?? loadSavedCodes().find(c => c.id === ticketId)?.code ?? ''
  }

  async function uploadAttachments(ticketId: number, files: File[], accessCode: string) {
    if (files.length === 0) return { ok: true as const }

    const formData = new FormData()
    formData.append('access_code', accessCode)
    for (const file of files) {
      formData.append('files', file)
    }

    const res = await fetch(`/api/tickets/${ticketId}/attachments`, {
      method: 'POST',
      body: formData,
    })

    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      return {
        ok: false as const,
        error: data.error || 'Some files failed to upload',
      }
    }

    return { ok: true as const }
  }

  async function lookupTickets(codes: SavedCode[], extraCode?: string) {
    const list = codes.map(c => c.code)
    if (extraCode) list.push(extraCode)
    if (list.length === 0) {
      setMyTickets([])
      return [] as Ticket[]
    }
    const res = await fetch('/api/tickets/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codes: list }),
    })
    if (!res.ok) return [] as Ticket[]
    const tickets: Ticket[] = await res.json()
    setMyTickets(tickets)
    return tickets
  }

  async function refreshMyTickets() {
    await lookupTickets(loadSavedCodes())
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setSubmitError('')
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, property_id: Number(form.property_id) }),
      })

      let data: { id?: number; access_code?: string; error?: string } = {}
      try {
        data = await res.json()
      } catch {
        data = {}
      }

      if (!res.ok) {
        setSubmitError(data.error || `Failed to submit ticket (${res.status})`)
        return
      }

      if (!data.id || !data.access_code) {
        setSubmitError('Failed to submit ticket — no ticket id returned')
        return
      }

      setSavedCodes(rememberCode(data.id, data.access_code))
      const uploadResult = await uploadAttachments(data.id, selectedFiles, data.access_code)
      setSubmittedId(data.id)
      setSubmittedCode(data.access_code)
      setSelectedFiles([])
      if (uploadResult.ok || selectedFiles.length === 0) {
        setView('success')
      } else {
        setSubmitError(uploadResult.error || 'Ticket was created, but some files failed to upload')
      }
    } catch {
      setSubmitError('Network error — could not reach the server')
    } finally {
      setLoading(false)
    }
  }

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault()
    setTrackLoading(true)
    setTrackSearched(false)
    setTrackError('')
    try {
      const before = new Set(myTickets.map(t => t.id))
      const tickets = await lookupTickets(loadSavedCodes(), trackCode)
      const found = tickets.find(t => !before.has(t.id))
      if (found) {
        setSavedCodes(rememberCode(found.id, trackCode.trim().toUpperCase()))
        setTrackCode('')
      } else if (trackCode.trim()) {
        setTrackError('No ticket matches that code. Check it and try again.')
      }
      setTrackSearched(true)
    } finally {
      setTrackLoading(false)
    }
  }

  function openEditModal(ticket: Ticket) {
    setEditingTicket(ticket)
    setEditForm({
      property_id: String(ticket.property_id),
      tenant_name: ticket.tenant_name,
      tenant_email: ticket.tenant_email,
      tenant_phone: ticket.tenant_phone ?? '',
      title: ticket.title,
      description: ticket.description,
      category: ticket.category,
      priority: ticket.priority,
    })
    setEditError('')
    setEditFiles([])
    setEditFileError('')
  }

  function handleEditFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    setEditFileError('')

    const ticket = editingTicket
    const existingCount = ticket?.attachments?.length ?? 0
    if (existingCount + files.length > MAX_ATTACHMENTS_PER_TICKET) {
      setEditFileError(`You can have up to ${MAX_ATTACHMENTS_PER_TICKET} attachments per ticket`)
      setEditFiles([])
      e.target.value = ''
      return
    }

    const errors = files.map(file => validateAttachmentFile(file)).filter(Boolean)
    if (errors.length > 0) {
      setEditFileError(errors.join('. '))
      setEditFiles([])
      e.target.value = ''
      return
    }

    setEditFiles(files)
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault()
    if (!editingTicket) return

    setEditLoading(true)
    setEditError('')

    try {
      const res = await fetch(`/api/tickets/${editingTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_code: codeFor(editingTicket.id),
          tenant_name: editForm.tenant_name,
          tenant_phone: editForm.tenant_phone,
          property_id: Number(editForm.property_id),
          title: editForm.title,
          description: editForm.description,
          category: editForm.category,
          priority: editForm.priority,
        }),
      })

      let data: { error?: string } = {}
      try {
        data = await res.json()
      } catch {
        data = {}
      }

      if (!res.ok) {
        setEditError(data.error || `Failed to update ticket (${res.status})`)
        return
      }

      if (editFiles.length > 0) {
        const uploadResult = await uploadAttachments(editingTicket.id, editFiles, codeFor(editingTicket.id))
        if (!uploadResult.ok) {
          setEditError(uploadResult.error || 'Ticket updated, but some new files failed to upload')
          return
        }
      }

      setEditingTicket(null)
      setEditFiles([])
      await refreshMyTickets()
    } catch {
      setEditError('Network error — could not reach the server')
    } finally {
      setEditLoading(false)
    }
  }

  if (view === 'success') {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-10 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Ticket Submitted!</h2>
          <p className="text-slate-500 mb-1">
            Ticket <span className="font-mono font-semibold text-slate-700">#{submittedId}</span> has been received.
          </p>
          <div className="my-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
            <p className="text-xs font-medium text-blue-700 mb-1">Your ticket code</p>
            <p className="font-mono text-2xl font-bold tracking-widest text-blue-900">{submittedCode}</p>
            <p className="text-xs text-blue-700 mt-1">
              Keep this code. You need it to track or edit this ticket on another device.
            </p>
          </div>
          <p className="text-slate-400 text-sm mb-8">We&apos;ll be in touch via your email address.</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => { setForm(EMPTY_FORM); setSelectedFiles([]); setFileError(''); setSubmitError(''); setView('form') }}
              className="px-5 py-2.5 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 transition text-sm font-medium"
            >
              New Ticket
            </button>
            <button
              onClick={() => setView('track')}
              className="px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium"
            >
              Track My Tickets
            </button>
          </div>
          <div className="mt-6">
            <Link href="/" className="text-slate-400 hover:text-slate-500 text-sm">← Home</Link>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-8">
          <Link href="/" className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-600 text-sm mb-5 transition">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Home
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-slate-800">PropDesk</h1>
            <span className="text-slate-300">|</span>
            <span className="text-lg text-slate-500">Tenant Portal</span>
          </div>
          <p className="text-slate-500 mt-1">Submit a request or check ticket status</p>
        </div>

        <div className="flex gap-1 bg-slate-200 rounded-xl p-1 mb-8">
          <button
            onClick={() => setView('form')}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${view === 'form' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-700'}`}
          >
            Submit a Ticket
          </button>
          <button
            onClick={() => setView('track')}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${view === 'track' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-700'}`}
          >
            Track My Tickets
          </button>
        </div>

        {view === 'form' && (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            {submitError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {submitError}
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Property *</label>
              <select
                required
                value={form.property_id}
                onChange={e => setForm(f => ({ ...f, property_id: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Select your property...</option>
                {properties.map(p => (
                  <option key={p.id} value={p.id}>{p.name} — {p.address}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Your Name *</label>
                <input
                  required
                  type="text"
                  value={form.tenant_name}
                  onChange={e => setForm(f => ({ ...f, tenant_name: e.target.value }))}
                  placeholder="Jane Smith"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Phone</label>
                <input
                  type="tel"
                  value={form.tenant_phone}
                  onChange={e => setForm(f => ({ ...f, tenant_phone: e.target.value }))}
                  placeholder="+1 555 000 0000"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Email Address *</label>
              <input
                required
                type="email"
                value={form.tenant_email}
                onChange={e => setForm(f => ({ ...f, tenant_email: e.target.value }))}
                placeholder="e.g. K7MQ2-XR9TA"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Category *</label>
              <select
                value={form.category}
                onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Issue Title *</label>
              <input
                required
                type="text"
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="e.g., Leaking faucet in bathroom"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Description *</label>
              <textarea
                required
                rows={4}
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Describe the problem in detail — location within your unit, when it started, etc."
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Priority Level</label>
              <div className="grid grid-cols-2 gap-2">
                {PRIORITIES.map(p => (
                  <label
                    key={p.value}
                    className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition ${
                      form.priority === p.value
                        ? PRIORITY_SELECTED[p.value]
                        : `${PRIORITY_COLORS[p.value]} hover:bg-slate-50`
                    }`}
                  >
                    <input
                      type="radio"
                      name="priority"
                      value={p.value}
                      checked={form.priority === p.value}
                      onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}
                      className="mt-0.5 accent-blue-600"
                    />
                    <div>
                      <div className="text-sm font-semibold text-slate-800">{p.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{p.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Photos &amp; Videos
              </label>
              <input
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={handleFileChange}
                className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
              <p className="text-xs text-slate-400 mt-1.5">
                Up to {MAX_ATTACHMENTS_PER_TICKET} files. Images up to 10 MB, videos up to 50 MB.
              </p>
              {fileError && (
                <p className="text-xs text-red-500 mt-2">{fileError}</p>
              )}
              {selectedFiles.length > 0 && (
                <div className="mt-3 space-y-2">
                  {selectedFiles.map(file => (
                    <div
                      key={`${file.name}-${file.size}`}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                    >
                      <span className="truncate text-slate-700">{file.name}</span>
                      <span className="text-xs text-slate-400 ml-3 shrink-0">
                        {formatFileSize(file.size)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl transition text-sm"
            >
              {loading ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </form>
        )}

        {view === 'track' && (
          <div className="space-y-5">
            <form onSubmit={handleTrack} className="bg-white rounded-2xl border border-slate-200 p-6">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Enter a ticket code to find your ticket
              </label>
              <p className="text-xs text-slate-400 mb-3">
                Tickets you submitted on this device appear below automatically.
              </p>
              <div className="flex gap-3">
                <input
                  required
                  type="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  value={trackCode}
                  onChange={e => { setTrackCode(e.target.value); setTrackError('') }}
                  placeholder="you@example.com"
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={trackLoading}
                  className="px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 transition text-sm font-semibold"
                >
                  {trackLoading ? 'Searching...' : 'Search'}
                </button>
              </div>
              {trackError && <p className="text-sm text-red-600 mt-2">{trackError}</p>}
            </form>

            {trackSearched && myTickets.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400">
                No tickets yet on this device. Enter a ticket code above.
              </div>
            )}

            {myTickets.length > 0 && (
              <div className="space-y-3">
                <p className="text-sm font-medium text-slate-600 px-1">
                  {myTickets.length} ticket{myTickets.length !== 1 ? 's' : ''} found
                </p>
                {myTickets.map(t => (
                  <div key={t.id} className="bg-white rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-3 mb-1">
                      <div className="flex-1 min-w-0">
                        <span className="text-xs text-slate-400 font-mono">#{t.id}</span>
                        <h4 className="font-semibold text-slate-800 truncate">{t.title}</h4>
                        <p className="text-sm text-slate-500">{t.property_name}</p>
                      </div>
                      <StatusBadge status={t.status} />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-2">
                      <span className="capitalize">{t.category}</span>
                      <span>·</span>
                      <span>{new Date(t.created_at).toLocaleDateString()}</span>
                    </div>
                    {t.attachments && t.attachments.length > 0 && (
                      <TicketAttachments attachments={t.attachments} compact />
                    )}
                    {EDITABLE_STATUSES.has(t.status) && (
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        className="mt-3 text-sm font-medium text-blue-600 hover:text-blue-700 transition"
                      >
                        Edit ticket
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {editingTicket && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setEditingTicket(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <form onSubmit={handleEditSave} className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-mono text-slate-400">#{editingTicket.id}</span>
                  <h2 className="text-xl font-bold text-slate-800">Edit Ticket</h2>
                  <p className="text-sm text-slate-500">You can update open tickets before they are handled.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingTicket(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {editError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Property *</label>
                <select
                  required
                  value={editForm.property_id}
                  onChange={e => setEditForm(f => ({ ...f, property_id: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  {properties.map(p => (
                    <option key={p.id} value={p.id}>{p.name} — {p.address}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Your Name *</label>
                  <input
                    required
                    type="text"
                    value={editForm.tenant_name}
                    onChange={e => setEditForm(f => ({ ...f, tenant_name: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Phone</label>
                  <input
                    type="tel"
                    value={editForm.tenant_phone}
                    onChange={e => setEditForm(f => ({ ...f, tenant_phone: e.target.value }))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Category *</label>
                <select
                  value={editForm.category}
                  onChange={e => setEditForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Issue Title *</label>
                <input
                  required
                  type="text"
                  value={editForm.title}
                  onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Description *</label>
                <textarea
                  required
                  rows={4}
                  value={editForm.description}
                  onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Priority</label>
                <select
                  value={editForm.priority}
                  onChange={e => setEditForm(f => ({ ...f, priority: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>

              {(editingTicket.attachments?.length ?? 0) < MAX_ATTACHMENTS_PER_TICKET && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Add Photos &amp; Videos</label>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    onChange={handleEditFileChange}
                    className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                  <p className="text-xs text-slate-400 mt-1.5">
                    {MAX_ATTACHMENTS_PER_TICKET - (editingTicket.attachments?.length ?? 0)} more file(s) allowed.
                  </p>
                  {editFileError && <p className="text-xs text-red-500 mt-2">{editFileError}</p>}
                </div>
              )}

              {editingTicket.attachments && editingTicket.attachments.length > 0 && (
                <TicketAttachments attachments={editingTicket.attachments} compact />
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTicket(null)}
                  className="flex-1 border border-slate-300 text-slate-700 py-2.5 rounded-lg hover:bg-slate-50 transition text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="flex-1 bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition text-sm font-semibold"
                >
                  {editLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
