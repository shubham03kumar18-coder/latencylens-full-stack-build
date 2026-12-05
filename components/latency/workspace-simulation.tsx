'use client'

import { useEffect, useMemo, useState } from 'react'
import { Activity } from 'lucide-react'
import { advance, createSimulation, status, type SimulationModel } from '@/lib/latency/engine'

type Service = { id: string; name: string; kind: string; baseline_ms: number }
type Dependency = { id: string; source_id: string; target_id: string; coefficient: number }

export function WorkspaceSimulation({ services, dependencies }: { services: Service[]; dependencies: Dependency[] }) {
  const model = useMemo<SimulationModel>(() => ({
    services: services.map(service => ({ id: service.id, name: service.name, kind: service.kind, baseline: Number(service.baseline_ms), x: 0, y: 0 })),
    dependencies: dependencies.map(edge => ({ source: edge.source_id, target: edge.target_id, coefficient: Number(edge.coefficient) })),
  }), [services, dependencies])
  const [simulation, setSimulation] = useState(() => createSimulation(Date.now(), model))
  const [target, setTarget] = useState(services[0].id)
  const [intensity, setIntensity] = useState(220)
  const [duration, setDuration] = useState(60)
  const [injectErrors, setInjectErrors] = useState(true)
  const running = simulation.chaos.status === 'running'
  const paused = simulation.chaos.status === 'paused'

  useEffect(() => {
    const timer = window.setInterval(() => setSimulation(current => advance(current, model)), 2000)
    return () => window.clearInterval(timer)
  }, [model])

  function start() {
    const name = services.find(service => service.id === target)?.name ?? 'Selected service'
    setSimulation(current => ({
      ...current,
      chaos: { status: 'running', scenario: 'database', target, intensity, duration, injectErrors, elapsed: 0 },
      events: [...current.events, { id: `${current.tick}-start`, tick: current.tick, serviceId: target, type: 'injection' as const, text: `Latency injection started for ${name}` }].slice(-100),
    }))
  }

  function stop() {
    setSimulation(current => ({
      ...current,
      chaos: { ...current.chaos, status: 'complete' },
      events: [...current.events, { id: `${current.tick}-stopped`, tick: current.tick, serviceId: current.chaos.target, type: 'stop' as const, text: 'Injection stopped; services are recovering' }].slice(-100),
    }))
  }

  return <section className="panel workspace-panel" aria-labelledby="workspace-simulation-heading">
    <div className="workspace-panel-heading"><div><div className="eyebrow">BROWSER SIMULATION</div><h2 id="workspace-simulation-heading">Experiment with this topology</h2><p>Simulated observations update every two seconds. These results are not saved to your account.</p></div><Activity size={20}/></div>
    <div className="workspace-form">
      <div className="workspace-fields">
        <div><label htmlFor="simulation-target">Target service</label><select id="simulation-target" value={target} onChange={event => setTarget(event.target.value)} disabled={running || paused}>{services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}</select></div>
        <div><label htmlFor="simulation-intensity">Added latency (ms)</label><input id="simulation-intensity" type="number" min="0" max="1000" step="10" value={intensity} onChange={event => setIntensity(Number(event.target.value))} disabled={running || paused}/></div>
        <div><label htmlFor="simulation-duration">Duration (seconds)</label><input id="simulation-duration" type="number" min="10" max="300" step="10" value={duration} onChange={event => setDuration(Number(event.target.value))} disabled={running || paused}/></div>
      </div>
      <label><input type="checkbox" checked={injectErrors} onChange={event => setInjectErrors(event.target.checked)} disabled={running || paused}/> Simulate errors</label>
      <div className="workspace-form-row">
        {!running && !paused && <button type="button" className="outline-button" onClick={start} disabled={!Number.isFinite(intensity) || intensity < 0 || intensity > 1000 || !Number.isInteger(duration) || duration < 10 || duration > 300}>Start injection</button>}
        {running && <button type="button" className="outline-button" onClick={() => setSimulation(current => ({ ...current, chaos: { ...current.chaos, status: 'paused' } }))}>Pause injection</button>}
        {paused && <button type="button" className="outline-button" onClick={() => setSimulation(current => ({ ...current, chaos: { ...current.chaos, status: 'running' } }))}>Resume injection</button>}
        {(running || paused) && <button type="button" className="outline-button" onClick={stop}>Stop injection</button>}
        <button type="button" className="outline-button" onClick={() => setSimulation(createSimulation(Date.now(), model))}>Reset simulation</button>
      </div>
      <p role="status" className="workspace-empty">{running || paused ? `Injection ${simulation.chaos.status}: ${simulation.chaos.elapsed} / ${simulation.chaos.duration} seconds` : simulation.chaos.status === 'complete' ? 'Injection ended. Services are recovering.' : 'No injection running.'}</p>
    </div>
    <div className="table-wrap"><table><thead><tr><th>SERVICE</th><th>LATENCY</th><th>ERRORS</th><th>RISK</th><th>TREND</th></tr></thead><tbody>{model.services.map(service => { const metric = simulation.histories[service.id].at(-1)!; return <tr key={service.id}><td><strong>{service.name}</strong></td><td>{metric.latency.toFixed(1)} ms</td><td>{metric.error.toFixed(1)}%</td><td>{status(metric.risk)} ({Math.round(metric.risk)}%)</td><td>{metric.trend}</td></tr> })}</tbody></table></div>
    {simulation.events.length > 0 && <div className="workspace-form"><h3>Experiment events</h3><ul className="dependency-list">{simulation.events.slice(-5).reverse().map(event => <li key={event.id}><span>{event.text}</span><span>tick {event.tick}</span></li>)}</ul></div>}
  </section>
}
