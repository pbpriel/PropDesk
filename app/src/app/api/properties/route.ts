import { NextRequest, NextResponse } from 'next/server'
import { execute, queryAll } from '@/lib/db'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'

async function isAuthenticated() {
  const token = cookies().get('admin_token')?.value
  return token ? verifyToken(token) : false
}

export async function GET() {
  const properties = await queryAll('SELECT * FROM properties ORDER BY name')
  return NextResponse.json(properties)
}

export async function POST(request: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { name, address } = await request.json()
  if (!name?.trim() || !address?.trim()) {
    return NextResponse.json({ error: 'Name and address are required' }, { status: 400 })
  }

  const result = await execute(
    'INSERT INTO properties (name, address) VALUES (?, ?)',
    [name.trim(), address.trim()],
  )

  return NextResponse.json({ id: Number(result.lastInsertRowid) }, { status: 201 })
}
