export type Service = { id: string; name: string; kind: string; baseline: number; x: number; y: number }
export type Dependency = { source: string; target: string; coefficient: number }
export type SimulationModel = { services: Service[]; dependencies: Dependency[] }
export type Metric = { tick: number; timestamp: number; latency: number; ema: number; slope: number; error: number; requests: number; cpu: number; memory: number; risk: number; ownRisk: number; dependencyRisk: number; trend: 'rising' | 'recovering' | 'stable' }
export type Event = { id: string; tick: number; serviceId: string; type: 'injection' | 'trend' | 'prediction' | 'actual' | 'stop'; text: string }
export type Scenario = 'database' | 'payment' | 'inventory'
export type Simulation = { tick: number; startedAt: number; histories: Record<string, Metric[]>; events: Event[]; chaos: { status: 'idle' | 'running' | 'paused' | 'complete'; scenario: Scenario; target: string; intensity: number; duration: number; injectErrors: boolean; elapsed: number } }

export const services: Service[] = [
  { id: 'gateway', name: 'API Gateway', kind: 'GATEWAY', baseline: 42, x: 10, y: 190 },
  { id: 'auth', name: 'Auth Service', kind: 'SERVICE', baseline: 68, x: 260, y: 20 },
  { id: 'order', name: 'Order Service', kind: 'SERVICE', baseline: 95, x: 260, y: 200 },
  { id: 'payment', name: 'Payment Service', kind: 'SERVICE', baseline: 120, x: 510, y: 20 },
  { id: 'inventory', name: 'Inventory Service', kind: 'SERVICE', baseline: 78, x: 510, y: 200 },
  { id: 'notification', name: 'Notification Service', kind: 'SERVICE', baseline: 55, x: 510, y: 380 },
  { id: 'postgres', name: 'PostgreSQL', kind: 'DATABASE', baseline: 38, x: 760, y: 100 },
  { id: 'redis', name: 'Redis Cache', kind: 'CACHE', baseline: 18, x: 760, y: 330 },
]
// Edges point from a caller to the dependency it relies on. Risk travels in reverse.
export const dependencies: Dependency[] = [
  { source: 'gateway', target: 'auth', coefficient: .5 }, { source: 'gateway', target: 'order', coefficient: .7 },
  { source: 'auth', target: 'postgres', coefficient: .6 }, { source: 'order', target: 'payment', coefficient: .8 },
  { source: 'order', target: 'inventory', coefficient: .65 }, { source: 'order', target: 'notification', coefficient: .3 },
  { source: 'payment', target: 'postgres', coefficient: .7 }, { source: 'inventory', target: 'postgres', coefficient: .65 },
  { source: 'gateway', target: 'redis', coefficient: .4 },
]
export const scenarioTargets: Record<Scenario, string> = { database: 'postgres', payment: 'payment', inventory: 'inventory' }
export const scenarioNames: Record<Scenario, string> = { database: 'Slow database connection pool', payment: 'Payment latency spike', inventory: 'Inventory overload' }
export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n))
export const ema = (previous: number, value: number, alpha = .3) => alpha * value + (1 - alpha) * previous
export const slope = (previous: number, current: number, seconds: number) => seconds > 0 ? (current - previous) / seconds : 0
export function trendDetection(values: number[]): Metric['trend'] {
  if (values.length < 4) return 'stable'
  const changes = values.slice(-4).slice(1).map((v, i) => v - values.slice(-4)[i])
  if (changes.filter(v => v > .5).length >= 3) return 'rising'
  if (changes.filter(v => v < -.5).length >= 3) return 'recovering'
  return 'stable'
}
export function ownRisk(latency: number, baseline: number, rate: number, change: number, trend: Metric['trend']) {
  return clamp(Math.max(0, latency / baseline - 1) * 38 + Math.max(0, change / baseline) * 180 + rate * 3 + (trend === 'rising' ? 10 : 0))
}
export function propagateRisk(own: Record<string, number>, edges = dependencies): Record<string, number> {
  let result = { ...own }
  // The strongest dependency path wins, avoiding double-counting shared dependencies.
  for (let pass = 0; pass < Object.keys(own).length; pass++) {
    const next = { ...result }
    for (const edge of edges) next[edge.source] = Math.max(next[edge.source] ?? 0, (own[edge.source] ?? 0) + (result[edge.target] ?? 0) * edge.coefficient * .58)
    result = Object.fromEntries(Object.entries(next).map(([id, value]) => [id, clamp(value)]))
  }
  return result
}
export const status = (risk: number) => risk >= 70 ? 'Critical' : risk >= 45 ? 'At risk' : risk >= 25 ? 'Warning' : 'Healthy'
export function forecasts(metric: Metric, service: Service) {
  return [15, 30, 60].map(seconds => ({ seconds, latency: Math.max(service.baseline, metric.ema + Math.max(-service.baseline / 20, Math.min(service.baseline / 10, metric.slope)) * seconds), likelihood: clamp(metric.risk + Math.max(0, metric.slope / service.baseline) * seconds * 8), confidence: Math.max(35, 75 - seconds / 3) }))
}
const defaultModel: SimulationModel = { services, dependencies }

export function createSimulation(now = Date.now(), model: SimulationModel = defaultModel): Simulation {
  let state: Simulation = { tick: 0, startedAt: now - 58_000, histories: Object.fromEntries(model.services.map(s => [s.id, []])), events: [], chaos: { status: 'idle', scenario: 'database', target: model.services.find(service => service.id === 'postgres')?.id ?? model.services[0]?.id ?? '', intensity: 220, duration: 60, injectErrors: true, elapsed: 0 } }
  for (let i = 0; i < 30; i++) state = advance(state, model)
  return state
}
export function advance(state: Simulation, model: SimulationModel = defaultModel): Simulation {
  const { services, dependencies } = model
  const tick = state.tick + 1
  const chaos = { ...state.chaos }
  if (chaos.status === 'running') chaos.elapsed += 2
  const progress = chaos.status === 'running' || chaos.status === 'paused' ? Math.min(1, chaos.elapsed / 24) : 0
  const extras: Record<string, number> = Object.fromEntries(services.map(s => [s.id, s.id === chaos.target ? chaos.intensity * progress : 0]))
  // Latency effects travel from dependencies back to their callers, with a delayed response.
  const delayed = Math.max(0, progress - .22)
  if (delayed > 0) {
    for (let i = 0; i < services.length; i++) for (const edge of dependencies) {
      if (edge.target !== chaos.target && !extras[edge.target]) continue
      const from = edge.target === chaos.target ? chaos.intensity * delayed : extras[edge.target]
      extras[edge.source] = Math.max(extras[edge.source], from * edge.coefficient * .45)
    }
  }
  const partial: Record<string, Metric> = {}
  for (const [index, service] of services.entries()) {
    const prev = state.histories[service.id]?.at(-1)
    const wave = Math.sin(tick * .43 + index * 1.7) * .045 + Math.cos(tick * .17 + index) * .025
    const latency = Math.max(1, service.baseline * (1 + wave) + extras[service.id])
    const smoothed = prev ? ema(prev.ema, latency) : latency
    const change = prev ? slope(prev.ema, smoothed, 2) : 0
    const trend = trendDetection([...(state.histories[service.id] ?? []).map(m => m.ema), smoothed])
    const error = clamp(.15 + Math.max(0, extras[service.id] / service.baseline - .4) * (chaos.injectErrors ? 2.8 : .35), 0, 30)
    partial[service.id] = { tick, timestamp: state.startedAt + tick * 2000, latency, ema: smoothed, slope: change, error, requests: Math.round(95 + index * 22 + 12 * Math.sin(tick * .2 + index)), cpu: clamp(27 + index * 4 + extras[service.id] / service.baseline * 18), memory: clamp(34 + index * 3 + extras[service.id] / service.baseline * 10), risk: 0, ownRisk: ownRisk(smoothed, service.baseline, error, change, trend), dependencyRisk: 0, trend }
  }
  const risks = propagateRisk(Object.fromEntries(Object.entries(partial).map(([id, m]) => [id, m.ownRisk])), dependencies)
  const histories = { ...state.histories }
  const events = [...state.events]
  for (const service of services) {
    const metric = partial[service.id]; metric.risk = risks[service.id]; metric.dependencyRisk = Math.max(0, metric.risk - metric.ownRisk)
    histories[service.id] = [...(histories[service.id] ?? []), metric].slice(-30)
    if (chaos.status === 'running') {
      const add = (type: Event['type'], text: string) => { if (!events.some(e => e.type === type && e.serviceId === service.id && e.tick >= tick - chaos.elapsed / 2)) events.push({ id: `${tick}-${service.id}-${type}`, tick, serviceId: service.id, type, text }) }
      if (metric.trend === 'rising' && metric.latency > service.baseline * 1.1) add('trend', `${service.name}: sustained latency increase detected`)
      if (metric.risk >= 45) add('prediction', `${service.name}: degradation risk elevated`)
      if (metric.latency >= service.baseline * 1.65) add('actual', `${service.name}: simulated degradation observed`)
    }
  }
  if (chaos.status === 'running' && chaos.elapsed >= chaos.duration) { chaos.status = 'complete'; events.push({ id: `${tick}-complete`, tick, serviceId: chaos.target, type: 'stop', text: 'Injection completed; services are recovering' }) }
  return { ...state, tick, histories, chaos, events: events.slice(-100) }
}
export function startChaos(state: Simulation, input: Pick<Simulation['chaos'], 'scenario' | 'target' | 'intensity' | 'duration' | 'injectErrors'>): Simulation {
  return { ...state, chaos: { ...input, status: 'running', elapsed: 0 }, events: [...state.events, { id: `${state.tick}-start`, tick: state.tick, serviceId: input.target, type: 'injection' as const, text: `${scenarioNames[input.scenario]} injected into ${services.find(s => s.id === input.target)?.name}` }].slice(-100) }
}
