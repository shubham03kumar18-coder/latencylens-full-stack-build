'use client'

import { useActionState } from 'react'
import { createDependency, createProject, createService, type ActionState } from '@/app/dashboard/actions'

const initial: ActionState = { message: '' }
type Service = { id: string; name: string }

function Feedback({ state }: { state: ActionState }) {
  return state.message ? <p role="status" className={state.success ? 'workspace-success' : 'auth-error'}>{state.message}</p> : null
}

export function ProjectForm() {
  const [state, action, pending] = useActionState(createProject, initial)
  return <form action={action} className="workspace-form"><label htmlFor="project-name">Project name</label><div className="workspace-form-row"><input id="project-name" name="name" required maxLength={120} placeholder="e.g. Production"/><button className="outline-button" disabled={pending}>{pending ? 'Creating…' : 'Create project'}</button></div><Feedback state={state}/></form>
}

export function ServiceForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(createService, initial)
  return <form action={action} className="workspace-form"><input type="hidden" name="projectId" value={projectId}/><div className="workspace-fields"><div><label htmlFor="service-name">Service name</label><input id="service-name" name="name" required maxLength={120} placeholder="e.g. API Gateway"/></div><div><label htmlFor="service-kind">Type</label><select id="service-kind" name="kind" defaultValue="SERVICE"><option value="SERVICE">Service</option><option value="GATEWAY">Gateway</option><option value="DATABASE">Database</option><option value="CACHE">Cache</option></select></div><div><label htmlFor="baseline">Baseline (ms)</label><input id="baseline" name="baseline" type="number" min="0.01" max="100000" step="any" required placeholder="100"/></div></div><button className="outline-button" disabled={pending}>{pending ? 'Adding…' : 'Add service'}</button><Feedback state={state}/></form>
}

export function DependencyForm({ projectId, services }: { projectId: string; services: Service[] }) {
  const [state, action, pending] = useActionState(createDependency, initial)
  return <form action={action} className="workspace-form"><input type="hidden" name="projectId" value={projectId}/><div className="workspace-fields"><div><label htmlFor="source">Caller</label><select id="source" name="source" required defaultValue=""><option value="" disabled>Select a service</option>{services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}</select></div><div><label htmlFor="target">Depends on</label><select id="target" name="target" required defaultValue=""><option value="" disabled>Select a service</option>{services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}</select></div><div><label htmlFor="coefficient">Impact (0–1)</label><input id="coefficient" name="coefficient" type="number" min="0" max="1" step="0.01" required defaultValue="0.5"/></div></div><button className="outline-button" disabled={pending}>{pending ? 'Adding…' : 'Add dependency'}</button><Feedback state={state}/></form>
}
