import { NextRequest, NextResponse } from 'next/server'
import { createToken, getAdminPassword, getJwtSecret } from '@/lib/auth'
import { safeEqual } from '@/lib/access-code'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const adminPassword = getAdminPassword()
  if (!adminPassword || !getJwtSecret()) {
    console.error('Admin login is disabled: set ADMIN_PASSWORD and JWT_SECRET.')
    return NextResponse.json({ error: 'Admin login is not configured' }, { status: 503 })
  }

  const body = await request.json().catch(() => ({}))
  const password = typeof body.password === 'string' ? body.password : ''

  if (!password || !safeEqual(password, adminPassword)) {
    return NextResponse.json({ error: 'Invalid password' }, { status: 401 })
  }

  const token = await createToken()
  const res = NextResponse.json({ success: true })
  res.cookies.set('admin_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24,
    path: '/',
  })
  return res
}

export async function DELETE() {
  const res = NextResponse.json({ success: true })
  res.cookies.delete('admin_token')
  return res
}
