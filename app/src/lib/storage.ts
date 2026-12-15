import fs from 'fs'
import path from 'path'
import { get, put } from '@vercel/blob'

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
}

function isValidStorageKey(storageKey: string) {
  return !storageKey.includes('..') && storageKey.startsWith('tickets/')
}

export function getUploadsDir(): string {
  if (process.env.UPLOADS_DIR) return process.env.UPLOADS_DIR

  const dir = path.join(process.cwd(), 'data', 'uploads')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function extensionFor(filename: string, mimeType: string): string {
  const ext = path.extname(filename).toLowerCase()
  if (ext) return ext

  const fallback: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/heic': '.heic',
    'image/heif': '.heif',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
    'video/x-msvideo': '.avi',
  }

  return fallback[mimeType] || '.bin'
}

function readLocalFile(storageKey: string): { buffer: Buffer; mimeType: string } | null {
  if (!isValidStorageKey(storageKey)) return null

  const fullPath = path.join(getUploadsDir(), storageKey)
  if (!fs.existsSync(fullPath)) return null

  const ext = path.extname(storageKey).toLowerCase()
  return {
    buffer: fs.readFileSync(fullPath),
    mimeType: MIME_BY_EXT[ext] || 'application/octet-stream',
  }
}

/** Vercel Blob is used when a store is connected (token or store id). */
function blobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)
}

/**
 * Access mode of the connected Blob store. A store's mode is fixed when it is
 * created on Vercel; set BLOB_ACCESS=private once a private store is connected.
 */
function blobAccess(): 'public' | 'private' {
  return process.env.BLOB_ACCESS === 'private' ? 'private' : 'public'
}

export type StoredFileResult =
  | { kind: 'file'; buffer: Buffer; mimeType: string }
  | { kind: 'stream'; stream: ReadableStream<Uint8Array>; mimeType: string; size: number | null }

/**
 * Read a stored file for the app to stream back itself. The browser never
 * receives the storage address, so it can't be copied and shared.
 */
export async function resolveStoredFile(storageKey: string): Promise<StoredFileResult | null> {
  const local = readLocalFile(storageKey)
  if (local) {
    return { kind: 'file', buffer: local.buffer, mimeType: local.mimeType }
  }

  if (!blobConfigured() || !isValidStorageKey(storageKey)) return null

  try {
    const result = await get(storageKey, { access: blobAccess() })
    if (!result || result.statusCode !== 200 || !result.stream) return null
    const ext = path.extname(storageKey).toLowerCase()
    return {
      kind: 'stream',
      stream: result.stream,
      mimeType: result.blob.contentType || MIME_BY_EXT[ext] || 'application/octet-stream',
      size: result.blob.size ?? null,
    }
  } catch {
    return null
  }
}

/** @deprecated Use resolveStoredFile instead */
export function readStoredFile(storageKey: string): { buffer: Buffer; mimeType: string } | null {
  return readLocalFile(storageKey)
}

export async function storeTicketFile(
  ticketId: number,
  file: { name: string; type: string; arrayBuffer(): Promise<ArrayBuffer> },
): Promise<{ storageKey: string; url: string }> {
  if (process.env.VERCEL && !blobConfigured()) {
    throw new Error(
      'File uploads on Vercel require BLOB_READ_WRITE_TOKEN. Enable Vercel Blob in the project settings and redeploy.',
    )
  }

  const ext = extensionFor(file.name, file.type)
  const storageKey = `tickets/${ticketId}/${crypto.randomUUID()}${ext}`
  const buffer = Buffer.from(await file.arrayBuffer())

  if (blobConfigured()) {
    await put(storageKey, buffer, {
      access: blobAccess(),
      contentType: file.type,
    })
    // Stored address stays on the server; clients always get /api/uploads links.
    return { storageKey, url: `/api/uploads/${storageKey}` }
  }

  const uploadsDir = getUploadsDir()
  const fullPath = path.join(uploadsDir, storageKey)
  fs.mkdirSync(path.dirname(fullPath), { recursive: true })
  fs.writeFileSync(fullPath, buffer)

  return { storageKey, url: `/api/uploads/${storageKey}` }
}
