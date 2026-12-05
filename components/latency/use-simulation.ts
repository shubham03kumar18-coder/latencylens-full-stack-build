'use client'
import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import { advance, createSimulation, services, type Simulation } from '@/lib/latency/engine'

const STORAGE_KEY = 'latencylens-demo-v1'
const metricSchema = z.object({ tick: z.number().int(), timestamp: z.number().finite(), latency: z.number().finite(), error: z.number().finite(), requests: z.number().finite(), cpu: z.number().finite(), memory: z.number().finite(), ema: z.number().finite(), slope: z.number().finite(), trend: z.enum(['rising', 'stable', 'recovering']), ownRisk: z.number().min(0).max(100), dependencyRisk: z.number().min(0).max(100), risk: z.number().min(0).max(100) })
const simulationSchema = z.object({ tick: z.number().int().nonnegative(), startedAt: z.number().finite(), histories: z.record(z.string(), z.array(metricSchema).min(1).max(30)), events: z.array(z.object({ id: z.string(), tick: z.number().int(), type: z.enum(['injection', 'trend', 'prediction', 'actual', 'stop']), serviceId: z.string(), text: z.string() })).max(100), chaos: z.object({ status: z.enum(['idle', 'running', 'paused', 'complete']), scenario: z.enum(['database', 'payment', 'inventory']), target: z.string(), intensity: z.number().min(0).max(1000), duration: z.number().int().min(10).max(300), injectErrors: z.boolean(), elapsed: z.number().nonnegative() }) }).refine(data => services.every(service => data.histories[service.id]?.length) && services.some(service => service.id === data.chaos.target))
export function useSimulation() {
  const [simulation, setSimulation] = useState<Simulation | null>(null)
  const [storageAvailable, setStorageAvailable] = useState(true)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = simulationSchema.safeParse(JSON.parse(saved))
        if (parsed.success) { setSimulation(parsed.data); return }
      }
    } catch { setStorageAvailable(false) }
    setSimulation(createSimulation())
  }, [])
  useEffect(() => {
    if (!simulation) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(simulation)) } catch { setStorageAvailable(false) }
  }, [simulation])
  useEffect(() => {
    if (!simulation) return
    const timer = window.setInterval(() => setSimulation(current => current ? advance(current) : current), 2000)
    return () => window.clearInterval(timer)
  }, [!!simulation])
  const reset = useCallback(() => setSimulation(createSimulation()), [])
  return { simulation, setSimulation, reset, storageAvailable }
}
