import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { verifyPassword, signAdminToken, COOKIE_NAME } from '@/lib/auth'
import { sessionLength } from '@/lib/auth-session'

const bodySchema = z.object({
  password: z.string().min(1),
  // Only a real `true` keeps the guest signed in; the server picks the lengths.
  remember: z.unknown().optional(),
})

export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Password required' }, { status: 400 })
  }

  const valid = await verifyPassword(parsed.data.password)
  if (!valid) {
    return NextResponse.json({ error: 'Wrong password — try again' }, { status: 401 })
  }

  const length = sessionLength(parsed.data.remember)
  const token = await signAdminToken(length.tokenSeconds)
  const res   = NextResponse.json({ ok: true })

  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: length.cookieMaxAge,
    path: '/',
  })

  return res
}
