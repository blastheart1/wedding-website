'use client'

import { useState, type FormEvent } from 'react'
import { safeAdminPath } from '@/lib/auth-session'
import { Button, SYSTEM_FONT, inputClass, labelClass } from '../_ui/primitives'

export default function AdminLoginPage() {
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (checking) return
    // Read the form itself, not typed state: autofill and password managers fill the box without a change event.
    const data = new FormData(event.currentTarget)
    const password = String(data.get('password') ?? '')
    if (!password) { setError('Please enter the password.'); return }
    setChecking(true)
    setError('')
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, remember: data.get('remember') === 'on' }),
      })
      if (response.ok) {
        // A full page load, so the new session cookie is sent and no stale "go to sign-in" page is reused.
        window.location.assign(safeAdminPath(new URLSearchParams(window.location.search).get('next')))
        return
      }
      const json: { error?: string } = await response.json().catch(() => ({}))
      setError(response.status === 401 ? 'That password is not right. Please try again.' : json.error ?? 'Could not sign in. Please try again.')
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    }
    setChecking(false)
  }

  return (
    <div style={SYSTEM_FONT} className="flex min-h-screen items-center justify-center bg-[#F2F2F7] px-4 text-black/85">
      <form onSubmit={submit} className="w-full max-w-[360px]">
        <h1 className="text-center text-[28px] font-bold tracking-tight text-black/90">Wedding admin</h1>
        <p className="mt-1 text-center text-[15px] text-black/50">Luis &amp; Bee</p>
        {/* Gives password managers a name to save the login under. Not shown. */}
        <input type="text" name="username" autoComplete="username" defaultValue="admin" tabIndex={-1} aria-hidden="true" className="sr-only" readOnly />
        <div className="mt-8 rounded-xl bg-white px-4 py-3">
          <label className={labelClass} htmlFor="admin-password">Password</label>
          <input id="admin-password" name="password" type="password" autoComplete="current-password" autoFocus disabled={checking}
            onInput={() => setError('')} className={inputClass} />
        </div>
        <label className="mt-3 flex min-h-[44px] cursor-pointer items-center gap-3 px-4 text-[15px] text-black/75">
          <input name="remember" type="checkbox" defaultChecked disabled={checking} className="h-[22px] w-[22px] accent-black" />
          Keep me signed in
        </label>
        <p role="alert" className="min-h-[1.5rem] px-4 pt-1 text-[13px] text-[#B3261E]">{error}</p>
        <Button type="submit" tone="primary" disabled={checking} className="mt-1 w-full">{checking ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </div>
  )
}
