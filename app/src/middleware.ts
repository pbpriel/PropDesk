import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'

function getJwtSecret(): Uint8Array | null {
  const value = process.env.JWT_SECRET
  if (value) return new TextEncoder().encode(value)
  // No default in production: without a configured secret nobody can sign in.
  return process.env.NODE_ENV === 'production'
    ? null
    : new TextEncoder().encode('dev-only-insecure-secret')
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')) {
    const token = request.cookies.get('admin_token')?.value
    const secret = getJwtSecret()
    if (!token || !secret) {
      return NextResponse.redirect(new URL('/admin/login', request.url))
    }
    try {
      await jwtVerify(token, secret)
    } catch {
      return NextResponse.redirect(new URL('/admin/login', request.url))
    }
  }
  return NextResponse.next()
}

export const config = { matcher: ['/admin', '/admin/:path*'] }
