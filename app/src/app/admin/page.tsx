'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { StatusBadge, PriorityBadge } from '@/components/badges'
import { TicketAttachments } from '@/components/TicketAttachments'
import type { TicketAttachment } from '@/types/ticket'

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
  tenant_phone: string
  title: string
  description: string
  category: string
  priority: string
  status: string
  admin_notes: string
  created_at: string
  updated_at: string
  attachments?: TicketAttachment[]
}

const STATUS_OPTIONS = ['open', 'in_progress', 'resolved', 'closed'] as const

export default function AdminDashboard() {
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [properties, setProperties] = useState<Property[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'tickets' | 'properties'>('tickets')
  const [selected, setSelected] = useState<Ticket | null>(null)
  const [editStatus, setEditStatus] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [updating, setUpdating] = useState(false)
  const [filterStatus, setFilterStatus] = useState('')
  const [filterProperty, setFilterProperty] = useState('')
  const [filterPriority, setFilterPriority] = useState('')
  const [search, setSearch] = useState('')
  const [newProp, setNewProp] = useState({ name: '', address: '' })
  const [addingProp, setAddingProp] = useState(false)
  const [loadError, setLoadError] = useState('')
  const router = useRouter()

  const loadData = useCallback(async () => {
    setLoadError('')
    try {
      const fetchOpts = { credentials: 'same-origin' as const, cache: 'no-store' as const }
      const [tr, pr] = await Promise.all([
        fetch('/api/tickets', fetchOpts),
        fetch('/api/properties', fetchOpts),
      ])
      if (tr.status === 401) {
        router.push('/admin/login')
        return
      }
      if (!tr.ok || !pr.ok) {
        const errors: string[] = []
        if (!tr.ok) {
          const body = await tr.json().catch(() => ({}))
          errors.push(`tickets (${tr.status}): ${body.error || 'request failed'}`)
        }
        if (!pr.ok) {
          const body = await pr.json().catch(() => ({}))
          errors.push(`properties (${pr.status}): ${body.error || 'request failed'}`)
        }
        setLoadError(errors.join(' · ') || 'Failed to load dashboard data.')
        return
      }
      setTickets(await tr.json())
      setProperties(await pr.json())
    } catch {
      setLoadError('Failed to load dashboard data. Please refresh the page.')
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => { loadData() }, [loadData])

  function openTicket(t: Ticket) {
    setSelected(t)
    setEditStatus(t.status)
    setEditNotes(t.admin_notes || '')
  }

  async function saveTicket() {
    if (!selected) return
    setUpdating(true)
    await fetch(`/api/tickets/${selected.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: editStatus, admin_notes: editNotes }),
    })
    setSelected(null)
    await loadData()
    setUpdating(false)
  }

  async function addProperty(e: React.FormEvent) {
    e.preventDefault()
    setAddingProp(true)
    await fetch('/api/properties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newProp),
    })
    setNewProp({ name: '', address: '' })
    await loadData()
    setAddingProp(false)
  }

  async function deleteProperty(id: number) {
    if (!confirm('Delete this property? Existing tickets will not be removed.')) return
    await fetch(`/api/properties/${id}`, { method: 'DELETE' })
    await loadData()
  }

  async function logout() {
    await fetch('/api/auth', { method: 'DELETE' })
    router.push('/')
  }

  const filtered = tickets.filter(t => {
    if (filterStatus && t.status !== filterStatus) return false
    if (filterProperty && String(t.property_id) !== filterProperty) return false
    if (filterPriority && t.priority !== filterPriority) return false
    if (search) {
      const q = search.toLowerCase()
      if (!t.title.toLowerCase().includes(q) &&
          !t.tenant_name.toLowerCase().includes(q) &&
          !t.tenant_email.toLowerCase().includes(q)) return false
    }
    return true
  })

  const stats = {
    total: tickets.length,
    open: tickets.filter(t => t.status === 'open').length,
    inProgress: tickets.filter(t => t.status === 'in_progress').length,
    urgent: tickets.filter(t => t.priority === 'urgent' && t.status !== 'closed').length,
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-slate-400">Loading...</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-4 max-w-md">
          <p className="text-red-600">{loadError}</p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => { setLoading(true); loadData() }}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
            >
              Retry
            </button>
            <Link href="/admin/login" className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-100">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-xl font-bold text-slate-800">PropDesk</Link>
            <span className="text-slate-300">|</span>
            <span className="text-sm text-slate-500">Admin Dashboard</span>
          </div>
          <button onClick={logout} className="text-sm text-slate-500 hover:text-slate-700 transition">
            Sign Out
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: 'Total Tickets', value: stats.total, bg: 'bg-slate-800 text-white' },
            { label: 'Open', value: stats.open, bg: 'bg-blue-600 text-white' },
            { label: 'In Progress', value: stats.inProgress, bg: 'bg-yellow-500 text-white' },
            { label: 'Urgent / Open', value: stats.urgent, bg: stats.urgent > 0 ? 'bg-red-500 text-white' : 'bg-slate-200 text-slate-600' },
          ].map(s => (
            <div key={s.label} className={`${s.bg} rounded-xl p-5`}>
              <div className="text-3xl font-bold">{s.value}</div>
              <div className="text-sm opacity-75 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-200 rounded-xl p-1 w-fit">
          {(['tickets', 'properties'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition capitalize ${activeTab === tab ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-700'}`}
            >
              {tab} ({tab === 'tickets' ? tickets.length : properties.length})
            </button>
          ))}
        </div>

        {/* Tickets tab */}
        {activeTab === 'tickets' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap gap-3 items-center">
                <input
                  type="search"
                  placeholder="Search by title, tenant name or email..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-64 text-slate-800"
                />
                <select
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Statuses</option>
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
                <select
                  value={filterProperty}
                  onChange={e => setFilterProperty(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Properties</option>
                  {properties.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <select
                  value={filterPriority}
                  onChange={e => setFilterPriority(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All Priorities</option>
                  <option value="urgent">Emergency</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="low">Low</option>
                </select>
                {(filterStatus || filterProperty || filterPriority || search) && (
                  <button
                    onClick={() => { setFilterStatus(''); setFilterProperty(''); setFilterPriority(''); setSearch('') }}
                    className="text-sm text-slate-500 hover:text-slate-700 px-3 py-1.5 border border-slate-300 rounded-lg transition"
                  >
                    Clear
                  </button>
                )}
                <span className="text-xs text-slate-400 ml-auto">
                  {filtered.length} of {tickets.length}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              {filtered.length === 0 ? (
                <p className="text-center py-16 text-slate-400">
                  {tickets.length === 0 ? 'No tickets yet.' : 'No tickets match the filters.'}
                </p>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {['Ticket', 'Property', 'Tenant', 'Priority', 'Status', 'Date'].map(h => (
                        <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wide px-4 py-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(t => (
                      <tr
                        key={t.id}
                        onClick={() => openTicket(t)}
                        className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer transition"
                      >
                        <td className="px-4 py-3">
                          <span className="text-xs font-mono text-slate-400">#{t.id}</span>
                          <p className="text-sm font-semibold text-slate-800">{t.title}</p>
                          <p className="text-xs text-slate-400 capitalize">{t.category}</p>
                          {t.attachments && t.attachments.length > 0 && (
                            <p className="text-xs text-blue-500 mt-1">
                              {t.attachments.length} attachment{t.attachments.length !== 1 ? 's' : ''}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-600">{t.property_name}</td>
                        <td className="px-4 py-3">
                          <p className="text-sm text-slate-800">{t.tenant_name}</p>
                          <p className="text-xs text-slate-400">{t.tenant_email}</p>
                        </td>
                        <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                        <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                        <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                          {new Date(t.created_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Properties tab */}
        {activeTab === 'properties' && (
          <div className="space-y-4">
            <form onSubmit={addProperty} className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-700 mb-3 text-sm">Add New Property</h3>
              <div className="flex gap-3">
                <input
                  required
                  type="text"
                  placeholder="Property name"
                  value={newProp.name}
                  onChange={e => setNewProp(p => ({ ...p, name: e.target.value }))}
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <input
                  required
                  type="text"
                  placeholder="Address"
                  value={newProp.address}
                  onChange={e => setNewProp(p => ({ ...p, address: e.target.value }))}
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={addingProp}
                  className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition text-sm font-semibold"
                >
                  Add
                </button>
              </div>
            </form>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    {['Property', 'Address', 'Open Tickets', ''].map(h => (
                      <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wide px-4 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {properties.map(p => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="px-4 py-3 font-semibold text-slate-800">{p.name}</td>
                      <td className="px-4 py-3 text-sm text-slate-500">{p.address}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {tickets.filter(t => t.property_id === p.id && t.status === 'open').length}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => deleteProperty(p.id)}
                          className="text-sm text-red-400 hover:text-red-600 transition"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Ticket detail modal */}
      {selected && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-mono text-slate-400">#{selected.id}</span>
                  <h2 className="text-xl font-bold text-slate-800">{selected.title}</h2>
                  <p className="text-sm text-slate-500">{selected.property_name}</p>
                </div>
                <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-600 mt-1">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <StatusBadge status={selected.status} />
                <PriorityBadge priority={selected.priority} />
                <span className="text-xs bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 rounded-full capitalize">
                  {selected.category}
                </span>
              </div>

              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{selected.description}</p>
              </div>

              {selected.attachments && selected.attachments.length > 0 && (
                <TicketAttachments attachments={selected.attachments} />
              )}

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Tenant</p>
                  <p className="font-semibold text-slate-800">{selected.tenant_name}</p>
                  <p className="text-slate-500">{selected.tenant_email}</p>
                  {selected.tenant_phone && <p className="text-slate-500">{selected.tenant_phone}</p>}
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Submitted</p>
                  <p className="text-slate-700">{new Date(selected.created_at).toLocaleString()}</p>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mt-2">Updated</p>
                  <p className="text-slate-700">{new Date(selected.updated_at).toLocaleString()}</p>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 space-y-3">
                <p className="text-sm font-semibold text-slate-700">Update Ticket</p>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Status</label>
                  <select
                    value={editStatus}
                    onChange={e => setEditStatus(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {STATUS_OPTIONS.map(s => (
                      <option key={s} value={s}>
                        {s === 'in_progress' ? 'In Progress' : s.charAt(0).toUpperCase() + s.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500 mb-1 block">Internal Notes</label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={e => setEditNotes(e.target.value)}
                    placeholder="Notes visible to admins only..."
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => setSelected(null)}
                    className="flex-1 border border-slate-300 text-slate-700 py-2 rounded-lg hover:bg-slate-50 transition text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveTicket}
                    disabled={updating}
                    className="flex-1 bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition text-sm font-semibold"
                  >
                    {updating ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
