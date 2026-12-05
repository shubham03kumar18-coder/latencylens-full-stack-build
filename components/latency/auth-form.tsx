'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Activity, ArrowRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

function authError(error: unknown, register: boolean) {
  const { code, status } = (error ?? {}) as { code?: string; status?: number }
  if (code === 'email_not_confirmed') return 'Please confirm your email address using the link in your inbox.'
  if (code === 'weak_password') return 'Please choose a stronger password.'
  if (code === 'email_address_invalid') return 'Please enter a valid email address.'
  if (code === 'email_address_not_authorized') return 'Confirmation email cannot be sent to that address. Please use another address.'
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Too many attempts. Please wait and try again.'
  if (code === 'invalid_credentials') return 'Invalid email or password.'
  return register ? 'Unable to complete registration. Please try again.' : 'Something went wrong. Please try again.'
}

export function AuthForm({ mode, confirmationFailed = false }: { mode: 'login' | 'register'; confirmationFailed?: boolean }) {
  const register = mode === 'register'
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(confirmationFailed ? 'This confirmation link could not be used. Please try signing in or register again.' : null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (register && password !== confirmation) { setError('Passwords do not match.'); return }
    setBusy(true)
    try {
      const supabase = createClient()
      if (register) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback` },
        })
        if (error) throw error
        if (data.session) { router.push('/dashboard'); router.refresh() }
        else setSent(true)
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        router.push('/dashboard')
        router.refresh()
      }
    } catch (error) {
      setError(authError(error, register))
    } finally { setBusy(false) }
  }

  return <main className="auth-page"><Link href="/" className="product-logo"><span className="brand-mark"><Activity size={20}/></span><span>Latency<span className="brand-accent">Lens</span></span></Link><section className="auth-card">
    {sent ? <><div className="product-eyebrow">CHECK YOUR INBOX</div><h1>Confirm your email</h1><p>If your address can be registered, you&apos;ll receive a confirmation link. Follow it to continue.</p><Link className="auth-submit" href="/login">Back to sign in <ArrowRight size={16}/></Link></> : <><div className="product-eyebrow">YOUR WORKSPACE</div><h1>{register ? 'Create your account' : 'Welcome back'}</h1><p>{register ? 'Create an account to access your LatencyLens workspace.' : 'Sign in to access your LatencyLens workspace.'}</p><form onSubmit={submit} className="auth-form"><label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)}/><label htmlFor="password">Password</label><input id="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required value={password} onChange={event => setPassword(event.target.value)}/>{register && <><label htmlFor="confirmation">Confirm password</label><input id="confirmation" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={event => setConfirmation(event.target.value)}/></>}{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <ArrowRight size={16}/></button></form><div className="auth-links"><span>{register ? 'Already have an account?' : 'New to LatencyLens?'} <Link href={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></span><Link href="/demo">Explore the local demo</Link></div></>}
  </section><p className="auth-footnote">The local demo runs independently of your account.</p></main>
}
