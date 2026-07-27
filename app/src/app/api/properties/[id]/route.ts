import { NextRequest, NextResponse } from 'next/server'
import { execute } from '@/lib/db'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'

async function isAuthenticated() {
  const token = cookies().get('admin_token')?.value
  return token ? verifyToken(token) : false
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  await execute('DELETE FROM properties WHERE id = ?', [params.id])
  return NextResponse.json({ success: true })
}
