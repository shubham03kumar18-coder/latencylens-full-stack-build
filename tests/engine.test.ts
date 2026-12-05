import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ema, slope, trendDetection, ownRisk, propagateRisk, createSimulation, startChaos, advance } from '../lib/latency/engine.ts'

test('EMA and slope use elapsed seconds', () => { assert.equal(ema(100, 200), 130); assert.equal(slope(100, 130, 2), 15); assert.equal(slope(100, 130, 0), 0) })
test('trend ignores an isolated spike and detects persistence', () => { assert.equal(trendDetection([1, 1, 10, 1]), 'stable'); assert.equal(trendDetection([1, 2, 3, 4]), 'rising'); assert.equal(trendDetection([4, 3, 2, 1]), 'recovering') })
test('risk is bounded and grows with latency', () => { assert.ok(ownRisk(200, 100, 3, 3, 'rising') > ownRisk(100, 100, 0, 0, 'stable')); assert.equal(ownRisk(9999, 10, 50, 50, 'rising'), 100) })
test('risk propagates to callers and not unrelated services', () => { const result = propagateRisk({ postgres: 80, payment: 0, order: 0, gateway: 0, redis: 0, auth: 0, inventory: 0, notification: 0 }); assert.ok(result.payment > 0); assert.ok(result.order > 0); assert.equal(result.redis, 0); assert.equal(result.notification, 0) })
test('chaos progresses deterministically and pause freezes injection', () => { const initial = createSimulation(100000); const started = startChaos(initial, { scenario: 'database', target: 'postgres', intensity: 220, duration: 60, injectErrors: true }); const a = advance(started); const b = advance(started); assert.deepEqual(a, b); assert.ok(a.histories.postgres.at(-1)!.latency > initial.histories.postgres.at(-1)!.latency); const paused = advance({ ...a, chaos: { ...a.chaos, status: 'paused' } }); assert.equal(paused.chaos.elapsed, a.chaos.elapsed) })
