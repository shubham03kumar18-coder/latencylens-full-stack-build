'use client'

import { useActionState } from 'react'
import { createDependency, createProject, createService, updateService, deleteService, deleteDependency, type ActionState } from '@/app/dashboard/actions'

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

export function ServiceEditor({ projectId, service }: { projectId: string; service: { id: string; name: string; kind: string; baseline_ms: number } }) {
  const [state, action, pending] = useActionState(updateService, initial)
  const [deleteState, deleteAction, deleting] = useActionState(deleteService, initial)
  return <details className="workspace-form"><summary>Edit {service.name}</summary><form action={action} className="workspace-form"><input type="hidden" name="projectId" value={projectId}/><input type="hidden" name="serviceId" value={service.id}/><div className="workspace-fields"><div><label htmlFor={`name-${service.id}`}>Name</label><input id={`name-${service.id}`} name="name" defaultValue={service.name} required maxLength={120}/></div><div><label htmlFor={`kind-${service.id}`}>Type</label><select id={`kind-${service.id}`} name="kind" defaultValue={service.kind}><option value="SERVICE">Service</option><option value="GATEWAY">Gateway</option><option value="DATABASE">Database</option><option value="CACHE">Cache</option></select></div><div><label htmlFor={`baseline-${service.id}`}>Baseline (ms)</label><input id={`baseline-${service.id}`} name="baseline" type="number" min="0.01" max="100000" step="any" defaultValue={service.baseline_ms} required/></div></div><button className="outline-button" disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</button><Feedback state={state}/></form><form action={deleteAction} onSubmit={event => { if (!window.confirm(`Remove ${service.name}? Related dependencies and saved history may also be deleted.`)) event.preventDefault() }}><input type="hidden" name="projectId" value={projectId}/><input type="hidden" name="id" value={service.id}/><button className="outline-button" disabled={deleting}>{deleting ? 'Removing…' : 'Remove service'}</button><Feedback state={deleteState}/></form></details>
}

export function DependencyDelete({ projectId, id }: { projectId: string; id: string }) {
  const [state, action, pending] = useActionState(deleteDependency, initial)
  return <form action={action} onSubmit={event => { if (!window.confirm('Remove this dependency?')) event.preventDefault() }}><input type="hidden" name="projectId" value={projectId}/><input type="hidden" name="id" value={id}/><button className="outline-button" disabled={pending}>{pending ? 'Removing…' : 'Remove'}</button><Feedback state={state}/></form>
}

export function DependencyForm({ projectId, services }: { projectId: string; services: Service[] }) {
  const [state, action, pending] = useActionState(createDependency, initial)
  return <form action={action} className="workspace-form"><input type="hidden" name="projectId" value={projectId}/><div className="workspace-fields"><div><label htmlFor="source">Caller</label><select id="source" name="source" required defaultValue=""><option value="" disabled>Select a service</option>{services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}</select></div><div><label htmlFor="target">Depends on</label><select id="target" name="target" required defaultValue=""><option value="" disabled>Select a service</option>{services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}</select></div><div><label htmlFor="coefficient">Impact (0–1)</label><input id="coefficient" name="coefficient" type="number" min="0" max="1" step="0.01" required defaultValue="0.5"/></div></div><button className="outline-button" disabled={pending}>{pending ? 'Adding…' : 'Add dependency'}</button><Feedback state={state}/></form>
}
