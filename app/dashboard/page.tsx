import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Activity, ArrowRight, GitBranch, Layers } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { DependencyForm, ProjectForm, ServiceForm, ServiceEditor, DependencyDelete } from '@/components/latency/workspace-forms'
import { WorkspaceSimulation } from '@/components/latency/workspace-simulation'
import { signOut } from './actions'

type Project = { id: string; name: string }
type Service = { id: string; name: string; kind: string; baseline_ms: number }
type Dependency = { id: string; source_id: string; target_id: string; coefficient: number }

function snapshotSummary(message: string) {
  try {
    const value: unknown = JSON.parse(message)
    if (typeof value !== 'object' || value === null) return 'Snapshot unavailable'
    const metric = value as Record<string, unknown>
    if (typeof metric.latency !== 'number' || typeof metric.error !== 'number' || typeof metric.risk !== 'number' || typeof metric.trend !== 'string') return 'Snapshot unavailable'
    return `${metric.latency.toFixed(1)} ms · ${metric.error.toFixed(1)}% errors · ${Math.round(metric.risk)}% risk · ${metric.trend}`
  } catch { return 'Snapshot unavailable' }
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { project: requestedProject } = await searchParams
  const projectsResult = await supabase.from('projects').select('id, name').eq('owner_id', user.id).order('created_at', { ascending: true })
  const projects = (projectsResult.data ?? []) as Project[]
  const project = projects.find(item => item.id === requestedProject) ?? projects[0]
  let services: Service[] = []
  let dependencies: Dependency[] = []
  let workspaceError = Boolean(projectsResult.error)
  if (project) {
    const [serviceResult, dependencyResult] = await Promise.all([
      supabase.from('services').select('id, name, kind, baseline_ms').eq('project_id', project.id).order('name'),
      supabase.from('dependencies').select('id, source_id, target_id, coefficient').eq('project_id', project.id),
    ])
    workspaceError ||= Boolean(serviceResult.error || dependencyResult.error)
    services = (serviceResult.data ?? []) as Service[]
    dependencies = (dependencyResult.data ?? []) as Dependency[]
  }
  const names = new Map(services.map(service => [service.id, service.name]))
  const savedResult = project ? await supabase.from('simulation_sessions').select('id, target_service_id, intensity, duration_seconds, ended_at').eq('project_id', project.id).eq('status', 'complete').not('ended_at', 'is', null).order('ended_at', { ascending: false }).limit(10) : null
  const savedExperiments = savedResult?.data ?? []
  const snapshotsResult = project && savedExperiments.length ? await supabase.from('simulation_events').select('id, session_id, service_id, message').eq('project_id', project.id).eq('type', 'snapshot').in('session_id', savedExperiments.map(item => item.id)) : null
  workspaceError ||= Boolean(savedResult?.error || snapshotsResult?.error)
  const snapshots = snapshotsResult?.data ?? []

  return <div className="workspace-page"><header className="workspace-header"><Link href="/" className="product-logo"><span className="brand-mark"><Activity size={20}/></span><span>Latency<span className="brand-accent">Lens</span></span></Link><div className="workspace-header-actions"><Link href="/demo">Local demo <ArrowRight size={15}/></Link><form action={signOut}><button type="submit" className="outline-button">Sign out</button></form></div></header><main className="workspace-content"><div className="workspace-intro"><div><div className="product-eyebrow">ACCOUNT WORKSPACE</div><h1>Projects &amp; services</h1><p>Manage your saved service topology. Signed in as {user.email}.</p></div><span className="local-badge">Supabase storage</span></div>
    <div className="workspace-notice">Project configuration is saved to your account. Simulations run in this browser; save a completed experiment to keep a snapshot of its simulated results. Incident history is not saved. <Link href="/demo">Open the sample demo</Link> for the full interactive view.</div>
    {workspaceError && <div role="alert" className="workspace-error">Some workspace data could not be loaded. Refresh the page to try again.</div>}
    <section className="panel workspace-panel"><div className="workspace-panel-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h2>Projects</h2><p>Choose a project or create a new one.</p></div><Layers size={20}/></div>{projects.length > 0 && <nav aria-label="Projects" className="project-list">{projects.map(item => <Link className={`project-link ${project?.id === item.id ? 'selected' : ''}`} aria-current={project?.id === item.id ? 'page' : undefined} href={`/dashboard?project=${encodeURIComponent(item.id)}`} key={item.id}>{item.name}</Link>)}</nav>}<ProjectForm/></section>
    {project && <>{services.length > 0 && <WorkspaceSimulation key={`${project.id}:${JSON.stringify([services, dependencies])}`} projectId={project.id} services={services} dependencies={dependencies}/>}<section className="panel workspace-panel"><div className="workspace-panel-heading"><div><div className="eyebrow">{project.name}</div><h2>Services <span className="workspace-count">{services.length}</span></h2><p>Add the services you want to model.</p></div><Activity size={20}/></div>{services.length ? <div className="table-wrap"><table><thead><tr><th>NAME</th><th>TYPE</th><th>BASELINE</th></tr></thead><tbody>{services.map(service => <tr key={service.id}><td><strong>{service.name}</strong></td><td>{service.kind}</td><td>{service.baseline_ms} ms</td></tr>)}</tbody></table></div> : <p className="workspace-empty">No services yet. Add one below to start building your topology.</p>}{services.map(service => <ServiceEditor key={service.id} projectId={project.id} service={service}/>)}<ServiceForm key={project.id} projectId={project.id}/></section>
    <section className="panel workspace-panel"><div className="workspace-panel-heading"><div><div className="eyebrow">SAVED SIMULATIONS</div><h2>Experiment snapshots</h2><p>Latest saved observations, not live monitoring data.</p></div></div>{savedExperiments.length ? savedExperiments.map(experiment => <div className="workspace-form" key={experiment.id}><h3>{names.get(experiment.target_service_id) ?? 'Unavailable service'} · +{experiment.intensity} ms</h3><p className="workspace-empty">{experiment.duration_seconds}s configured · {experiment.ended_at ? new Date(experiment.ended_at).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : 'Unknown date'}</p><ul className="dependency-list">{snapshots.filter(item => item.session_id === experiment.id).map(item => <li key={item.id}><span>{names.get(item.service_id) ?? 'Unavailable service'}</span><span>{snapshotSummary(item.message)}</span></li>)}</ul></div>) : <p className="workspace-empty">No saved experiment snapshots yet.</p>}</section>
    <section className="panel workspace-panel"><div className="workspace-panel-heading"><div><div className="eyebrow">TOPOLOGY</div><h2>Dependencies <span className="workspace-count">{dependencies.length}</span></h2><p>Links run from the caller to the service it relies on.</p></div><GitBranch size={20}/></div>{dependencies.length > 0 ? <ul className="dependency-list">{dependencies.map(edge => <li key={edge.id}><span>{names.get(edge.source_id) ?? 'Unavailable service'} <ArrowRight size={14}/> {names.get(edge.target_id) ?? 'Unavailable service'}</span><span>Impact {edge.coefficient}</span><DependencyDelete projectId={project.id} id={edge.id}/></li>)}</ul> : <p className="workspace-empty">No dependencies yet.</p>}{services.length >= 2 ? <DependencyForm key={project.id} projectId={project.id} services={services}/> : <p className="workspace-empty">Add at least two services to create a dependency.</p>}</section></>}
  </main></div>
}
