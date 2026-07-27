import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'

function getDbPath(): string {
  if (process.env.DATABASE_PATH) return process.env.DATABASE_PATH

  if (process.env.VERCEL) {
    const dir = '/tmp/data'
    fs.mkdirSync(dir, { recursive: true })
    return path.join(dir, 'propdesk.db')
  }

  const dir = path.join(process.cwd(), 'data')
  fs.mkdirSync(dir, { recursive: true })
  return path.join(dir, 'propdesk.db')
}

declare global {
  // eslint-disable-next-line no-var
  var __db: Database.Database | undefined
}

function getDb(): Database.Database {
  if (!global.__db) {
    const dbPath = getDbPath()
    global.__db = new Database(dbPath)
    global.__db.pragma('journal_mode = WAL')
    global.__db.pragma('foreign_keys = ON')
    initSchema(global.__db)
  }
  return global.__db
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS properties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tickets (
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
    );

    CREATE TABLE IF NOT EXISTS ticket_attachments (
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
    );
  `)

  const { count } = db.prepare('SELECT COUNT(*) as count FROM properties').get() as { count: number }
  if (count === 0) {
    const insert = db.prepare('INSERT INTO properties (name, address) VALUES (?, ?)')
    insert.run('Sunset Apartments', '123 Sunset Blvd')
    insert.run('Oak Tree Residences', '456 Oak Tree Lane')
    insert.run('Harbor View Towers', '789 Harbor Dr, Building A')
    insert.run('Maple Grove Complex', '321 Maple Grove Ave')
  }
}

export default getDb
