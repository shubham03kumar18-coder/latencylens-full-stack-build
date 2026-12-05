import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createsCycle } from '../lib/latency/topology.ts'

test('detects direct and indirect dependency cycles', () => {
  const edges = [{ source_id: 'a', target_id: 'b' }, { source_id: 'b', target_id: 'c' }]
  assert.equal(createsCycle(edges, 'c', 'a'), true)
  assert.equal(createsCycle(edges, 'b', 'a'), true)
  assert.equal(createsCycle(edges, 'a', 'c'), false)
  assert.equal(createsCycle(edges, 'a', 'a'), true)
})

test('terminates on an existing cycle', () => {
  assert.equal(createsCycle([{ source_id: 'a', target_id: 'b' }, { source_id: 'b', target_id: 'a' }], 'c', 'a'), false)
})
