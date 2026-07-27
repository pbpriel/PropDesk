import fs from 'fs'
import path from 'path'
import { put } from '@vercel/blob'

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

export function getUploadsDir(): string {
  if (process.env.UPLOADS_DIR) return process.env.UPLOADS_DIR

  if (process.env.VERCEL) {
    const dir = '/tmp/uploads'
    fs.mkdirSync(dir, { recursive: true })
    return dir
  }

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

export async function storeTicketFile(
  ticketId: number,
  file: { name: string; type: string; arrayBuffer(): Promise<ArrayBuffer> },
): Promise<{ storageKey: string; url: string }> {
  const ext = extensionFor(file.name, file.type)
  const storageKey = `tickets/${ticketId}/${crypto.randomUUID()}${ext}`
  const buffer = Buffer.from(await file.arrayBuffer())

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(storageKey, buffer, {
      access: 'public',
      contentType: file.type,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    })
    return { storageKey, url: blob.url }
  }

  const uploadsDir = getUploadsDir()
  const fullPath = path.join(uploadsDir, storageKey)
  fs.mkdirSync(path.dirname(fullPath), { recursive: true })
  fs.writeFileSync(fullPath, buffer)

  return { storageKey, url: `/api/uploads/${storageKey}` }
}

export function readStoredFile(storageKey: string): { buffer: Buffer; mimeType: string } | null {
  if (storageKey.includes('..') || !storageKey.startsWith('tickets/')) {
    return null
  }

  const fullPath = path.join(getUploadsDir(), storageKey)
  if (!fs.existsSync(fullPath)) return null

  const ext = path.extname(storageKey).toLowerCase()
  return {
    buffer: fs.readFileSync(fullPath),
    mimeType: MIME_BY_EXT[ext] || 'application/octet-stream',
  }
}
