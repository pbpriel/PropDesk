import { NextResponse } from 'next/server'

export function apiError(message: string, status = 500) {
  console.error(message)
  return NextResponse.json({ error: message }, { status })
}

export async function apiErrorFromUnknown(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback
  console.error(fallback, error)
  return NextResponse.json({ error: message }, { status: 500 })
}
