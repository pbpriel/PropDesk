export const MAX_ATTACHMENTS_PER_TICKET = 5

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
])

export const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
])

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_VIDEO_BYTES = 50 * 1024 * 1024

export function getMediaType(mimeType: string): 'image' | 'video' | null {
  if (ALLOWED_IMAGE_TYPES.has(mimeType)) return 'image'
  if (ALLOWED_VIDEO_TYPES.has(mimeType)) return 'video'
  return null
}

export function getMaxFileSize(mimeType: string): number {
  return ALLOWED_IMAGE_TYPES.has(mimeType) ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES
}

export function validateAttachmentFile(file: File): string | null {
  const mediaType = getMediaType(file.type)
  if (!mediaType) {
    return `"${file.name}" is not a supported image or video format`
  }

  const maxSize = getMaxFileSize(file.type)
  if (file.size > maxSize) {
    const limitMb = Math.round(maxSize / (1024 * 1024))
    return `"${file.name}" exceeds the ${limitMb} MB limit for ${mediaType}s`
  }

  return null
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export interface UploadFile {
  name: string
  type: string
  size: number
  arrayBuffer(): Promise<ArrayBuffer>
}

export function validateUploadFile(file: UploadFile): string | null {
  const mediaType = getMediaType(file.type)
  if (!mediaType) {
    return `"${file.name}" is not a supported image or video format`
  }

  const maxSize = getMaxFileSize(file.type)
  if (file.size > maxSize) {
    const limitMb = Math.round(maxSize / (1024 * 1024))
    return `"${file.name}" exceeds the ${limitMb} MB limit for ${mediaType}s`
  }

  return null
}

export function isUploadFile(entry: FormDataEntryValue): entry is File {
  return (
    typeof entry === 'object' &&
    entry !== null &&
    'arrayBuffer' in entry &&
    typeof entry.arrayBuffer === 'function' &&
    'name' in entry &&
    'size' in entry &&
    'type' in entry
  )
}
