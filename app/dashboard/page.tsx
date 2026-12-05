import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Activity, ArrowRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { signOut } from './actions'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return <main className="auth-page"><Link href="/" className="product-logo"><span className="brand-mark"><Activity size={20}/></span><span>Latency<span className="brand-accent">Lens</span></span></Link><section className="auth-card"><div className="product-eyebrow">ACCOUNT WORKSPACE</div><h1>Workspace setup pending</h1><p>Signed in as {user.email}. The database-backed workspace is not available yet because its database schema has not been set up.</p><p>The local demo remains separate and is not saved to your account.</p><Link href="/demo" className="auth-submit">Open local demo <ArrowRight size={16}/></Link><form action={signOut}><button className="auth-signout" type="submit">Sign out</button></form></section></main>
}
