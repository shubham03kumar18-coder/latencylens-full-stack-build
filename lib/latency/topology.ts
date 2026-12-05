export function createsCycle(edges: { source_id: string; target_id: string }[], source: string, target: string): boolean {
  const pending = [target]
  const visited = new Set<string>()
  while (pending.length) {
    const current = pending.pop()!
    if (current === source) return true
    if (visited.has(current)) continue
    visited.add(current)
    for (const edge of edges) if (edge.source_id === current) pending.push(edge.target_id)
  }
  return false
}
