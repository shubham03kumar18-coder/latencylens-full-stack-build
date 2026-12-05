import { AuthForm } from '@/components/latency/auth-form'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ confirmation?: string }> }) {
  const params = await searchParams
  return <AuthForm mode="login" confirmationFailed={params.confirmation === 'failed'}/>
}
