'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createsCycle } from '@/lib/latency/topology'

export type ActionState = { message: string; success?: boolean }

const projectSchema = z.object({ name: z.string().trim().min(1).max(120) })
const serviceSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  kind: z.enum(['SERVICE', 'GATEWAY', 'DATABASE', 'CACHE']),
  baseline: z.coerce.number().finite().positive().max(100000),
})
const dependencySchema = z.object({
  projectId: z.string().uuid(),
  source: z.string().uuid(),
  target: z.string().uuid(),
  coefficient: z.coerce.number().finite().min(0).max(1),
}).refine(value => value.source !== value.target)

async function authenticatedClient() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return { supabase, user }
}

const experimentSchema = z.object({
  projectId: z.string().uuid(),
  target: z.string().uuid(),
  intensity: z.number().finite().min(0).max(1000),
  duration: z.number().int().min(10).max(300),
  injectErrors: z.boolean(),
  observations: z.array(z.object({
    serviceId: z.string().uuid(),
    latency: z.number().finite().min(0).max(1000000),
    error: z.number().finite().min(0).max(100),
    risk: z.number().finite().min(0).max(100),
    trend: z.enum(['rising', 'recovering', 'stable']),
  })).min(1).max(100),
})

export async function saveExperiment(input: z.infer<typeof experimentSchema>): Promise<ActionState> {
  const parsed = experimentSchema.safeParse(input)
  if (!parsed.success || new Set(parsed.data.observations.map(item => item.serviceId)).size !== parsed.data.observations.length) return { message: 'The experiment data is invalid.' }
  const { supabase, user } = await authenticatedClient()
  const { data: project } = await supabase.from('projects').select('id').eq('id', parsed.data.projectId).eq('owner_id', user.id).maybeSingle()
  if (!project) return { message: 'Project not found or unavailable.' }
  const { data: session, error } = await supabase.from('simulation_sessions').insert({
    project_id: project.id, target_service_id: parsed.data.target, scenario: 'custom', status: 'complete',
    intensity: parsed.data.intensity, duration_seconds: parsed.data.duration, inject_errors: parsed.data.injectErrors,
    ended_at: new Date().toISOString(),
  }).select('id').single()
  if (error || !session) return { message: 'Could not save the experiment. Please try again.' }
  const { error: observationsError } = await supabase.from('simulation_events').insert(parsed.data.observations.map(observation => ({
    project_id: project.id, session_id: session.id, service_id: observation.serviceId,
    type: 'snapshot', message: JSON.stringify({ latency: observation.latency, error: observation.error, risk: observation.risk, trend: observation.trend }),
  })))
  if (observationsError) {
    const { error: cleanupError } = await supabase.from('simulation_sessions').delete().eq('id', session.id).eq('project_id', project.id)
    return { message: cleanupError ? 'The observations could not be saved and an incomplete experiment may remain.' : 'Could not save the observations. Please try again.' }
  }
  revalidatePath('/dashboard')
  return { message: 'Experiment snapshot saved.', success: true }
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}

export async function createProject(_state: ActionState, data: FormData): Promise<ActionState> {
  const parsed = projectSchema.safeParse({ name: data.get('name') })
  if (!parsed.success) return { message: 'Enter a project name between 1 and 120 characters.' }
  const { supabase, user } = await authenticatedClient()
  const { error } = await supabase.from('projects').insert({ name: parsed.data.name, owner_id: user.id })
  if (error) return { message: 'Could not create the project. Please try again.' }
  revalidatePath('/dashboard')
  return { message: 'Project created.', success: true }
}

export async function createService(_state: ActionState, data: FormData): Promise<ActionState> {
  const parsed = serviceSchema.safeParse({ projectId: data.get('projectId'), name: data.get('name'), kind: data.get('kind'), baseline: data.get('baseline') })
  if (!parsed.success) return { message: 'Enter a valid service name, type, and baseline between 0 and 100,000 ms.' }
  const { supabase, user } = await authenticatedClient()
  const { data: project, error: projectError } = await supabase.from('projects').select('id').eq('id', parsed.data.projectId).eq('owner_id', user.id).maybeSingle()
  if (projectError || !project) return { message: 'Project not found or unavailable.' }
  const { error } = await supabase.from('services').insert({ project_id: project.id, name: parsed.data.name, kind: parsed.data.kind, baseline_ms: parsed.data.baseline })
  if (error) return { message: error.code === '23505' ? 'A service with that name already exists in this project.' : 'Could not add the service. Please try again.' }
  revalidatePath('/dashboard')
  return { message: 'Service added.', success: true }
}

export async function createDependency(_state: ActionState, data: FormData): Promise<ActionState> {
  const parsed = dependencySchema.safeParse({ projectId: data.get('projectId'), source: data.get('source'), target: data.get('target'), coefficient: data.get('coefficient') })
  if (!parsed.success) return { message: 'Select two different services and a coefficient between 0 and 1.' }
  const { supabase, user } = await authenticatedClient()
  const { data: project, error: projectError } = await supabase.from('projects').select('id').eq('id', parsed.data.projectId).eq('owner_id', user.id).maybeSingle()
  if (projectError || !project) return { message: 'Project not found or unavailable.' }
  const [servicesResult, edgesResult] = await Promise.all([
    supabase.from('services').select('id').eq('project_id', project.id).in('id', [parsed.data.source, parsed.data.target]),
    supabase.from('dependencies').select('source_id, target_id').eq('project_id', project.id),
  ])
  if (servicesResult.error || edgesResult.error) return { message: 'Could not validate the dependency. Please try again.' }
  if (servicesResult.data.length !== 2) return { message: 'Both services must belong to this project.' }
  if (createsCycle(edgesResult.data, parsed.data.source, parsed.data.target)) return { message: 'This dependency would create a cycle.' }
  const { error } = await supabase.from('dependencies').insert({ project_id: project.id, source_id: parsed.data.source, target_id: parsed.data.target, coefficient: parsed.data.coefficient })
  if (error) return { message: error.code === '23505' ? 'That dependency already exists.' : 'Could not add the dependency. Check the services and try again.' }
  revalidatePath('/dashboard')
  return { message: 'Dependency added.', success: true }
}

export async function updateService(_state: ActionState, data: FormData): Promise<ActionState> {
  const parsed = serviceSchema.extend({ serviceId: z.string().uuid() }).safeParse({ projectId: data.get('projectId'), serviceId: data.get('serviceId'), name: data.get('name'), kind: data.get('kind'), baseline: data.get('baseline') })
  if (!parsed.success) return { message: 'Enter a valid service name, type, and baseline.' }
  const { supabase, user } = await authenticatedClient()
  const { data: project } = await supabase.from('projects').select('id').eq('id', parsed.data.projectId).eq('owner_id', user.id).maybeSingle()
  if (!project) return { message: 'Project not found or unavailable.' }
  const { data: updated, error } = await supabase.from('services').update({ name: parsed.data.name, kind: parsed.data.kind, baseline_ms: parsed.data.baseline }).eq('project_id', project.id).eq('id', parsed.data.serviceId).select('id').maybeSingle()
  if (error || !updated) return { message: error?.code === '23505' ? 'A service with that name already exists in this project.' : 'Could not update the service.' }
  revalidatePath('/dashboard')
  return { message: 'Service updated.', success: true }
}

async function removeRecord(table: 'services' | 'dependencies', data: FormData): Promise<ActionState> {
  const parsed = z.object({ projectId: z.string().uuid(), id: z.string().uuid() }).safeParse({ projectId: data.get('projectId'), id: data.get('id') })
  if (!parsed.success) return { message: 'Invalid selection.' }
  const { supabase, user } = await authenticatedClient()
  const { data: project } = await supabase.from('projects').select('id').eq('id', parsed.data.projectId).eq('owner_id', user.id).maybeSingle()
  if (!project) return { message: 'Project not found or unavailable.' }
  const { data: removed, error } = await supabase.from(table).delete().eq('project_id', project.id).eq('id', parsed.data.id).select('id').maybeSingle()
  if (error || !removed) return { message: 'Could not remove this item. It may still be referenced by saved history.' }
  revalidatePath('/dashboard')
  return { message: table === 'services' ? 'Service removed.' : 'Dependency removed.', success: true }
}

export async function deleteService(_state: ActionState, data: FormData): Promise<ActionState> { return removeRecord('services', data) }
export async function deleteDependency(_state: ActionState, data: FormData): Promise<ActionState> { return removeRecord('dependencies', data) }
