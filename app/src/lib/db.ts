import { createClient, type Client, type InValue } from '@libsql/client'
import fs from 'fs'
import path from 'path'
import { jsonSafe } from '@/lib/json'

declare global {
  // eslint-disable-next-line no-var
  var __db: Client | undefined
  // eslint-disable-next-line no-var
  var __dbInitialized: boolean | undefined
}

function createDbClient(): Client {
  const tursoUrl = process.env.TURSO_DATABASE_URL

  if (process.env.VERCEL && !tursoUrl) {
    throw new Error(
      'Database not configured for Vercel. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the Vercel project environment variables.',
    )
  }

  if (tursoUrl) {
    const isLocalFile = tursoUrl.startsWith('file:')
    if (!isLocalFile && !process.env.TURSO_AUTH_TOKEN) {
      throw new Error(
        'TURSO_AUTH_TOKEN is required for remote Turso databases.',
      )
    }

    return createClient({
      url: tursoUrl,
      authToken: process.env.TURSO_AUTH_TOKEN,
    })
  }

  const dir = path.join(process.cwd(), 'data')
  fs.mkdirSync(dir, { recursive: true })
  const dbPath = process.env.DATABASE_PATH ?? path.join(dir, 'propdesk.db')

  return createClient({ url: `file:${dbPath}` })
}

async function initSchema(db: Client) {
  await db.batch([
    {
      sql: `CREATE TABLE IF NOT EXISTS properties (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        address TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        property_id INTEGER NOT NULL,
        tenant_name TEXT NOT NULL,
        tenant_email TEXT NOT NULL,
        tenant_phone TEXT,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        priority TEXT NOT NULL DEFAULT 'normal',
        status TEXT NOT NULL DEFAULT 'open',
        admin_notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (property_id) REFERENCES properties(id)
      )`,
      args: [],
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS ticket_attachments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_id INTEGER NOT NULL,
        filename TEXT NOT NULL,
        storage_key TEXT NOT NULL,
        url TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
        size_bytes INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
      )`,
      args: [],
    },
  ], 'write')

  // Migration: per-ticket access code (only its SHA-256 hash is stored).
  const ticketColumns = await db.execute('PRAGMA table_info(tickets)')
  const hasAccessCode = ticketColumns.rows.some(row => row.name === 'access_code_hash')
  if (!hasAccessCode) {
    await db.execute('ALTER TABLE tickets ADD COLUMN access_code_hash TEXT')
  }
  await db.execute(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_access_code_hash ON tickets(access_code_hash)',
  )

  const countResult = await db.execute('SELECT COUNT(*) as count FROM properties')
  const count = Number(countResult.rows[0]?.count ?? 0)

  if (count === 0) {
    await db.batch([
      { sql: 'INSERT INTO properties (name, address) VALUES (?, ?)', args: ['Sunset Apartments', '123 Sunset Blvd'] },
      { sql: 'INSERT INTO properties (name, address) VALUES (?, ?)', args: ['Oak Tree Residences', '456 Oak Tree Lane'] },
      { sql: 'INSERT INTO properties (name, address) VALUES (?, ?)', args: ['Harbor View Towers', '789 Harbor Dr, Building A'] },
      { sql: 'INSERT INTO properties (name, address) VALUES (?, ?)', args: ['Maple Grove Complex', '321 Maple Grove Ave'] },
    ], 'write')
  }
}

export async function getDb(): Promise<Client> {
  if (!global.__db) {
    global.__db = createDbClient()
  }

  if (!global.__dbInitialized) {
    await initSchema(global.__db)
    global.__dbInitialized = true
  }

  return global.__db
}

export async function queryAll<T>(sql: string, args: InValue[] = []): Promise<T[]> {
  const db = await getDb()
  const result = await db.execute({ sql, args })
  return jsonSafe(result.rows as T[])
}

export async function queryOne<T>(sql: string, args: InValue[] = []): Promise<T | undefined> {
  const rows = await queryAll<T>(sql, args)
  return rows[0]
}

export async function execute(sql: string, args: InValue[] = []) {
  const db = await getDb()
  return db.execute({ sql, args })
}
