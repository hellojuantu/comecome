// Keep each run of new siblings beside the next shared sibling, or after the last
// shared sibling when the run is at the end of the folder.
function splitOrder(order: string[], shared: Set<string>) {
  const anchors: string[] = []
  const before = new Map<string, string[]>()
  let tail: string[] = []
  for (const id of order) {
    if (shared.has(id)) {
      anchors.push(id)
      if (tail.length) {
        before.set(id, tail)
        tail = []
      }
    }
    else {
      tail.push(id)
    }
  }
  return { anchors, before, tail, last: anchors.at(-1) }
}

// Same-gap insertions preserve each device's sequence. IDs break ties between devices.
function combine(a: string[] = [], b: string[] = []) {
  if (a.length && b.length && a[0] > b[0])
    return [...b, ...a]
  return [...a, ...b]
}

export function mergeOrder(base: string[], local: string[], cloud: string[]) {
  const localIds = new Set(local)
  const shared = new Set(cloud.filter(id => localIds.has(id)))
  const left = splitOrder(local, shared)
  const right = splitOrder(cloud, shared)
  if (!shared.size)
    return combine(left.tail, right.tail)

  // The relative order of existing siblings is one folder property.
  const original = base.filter(id => shared.has(id))
  const existing = new Set(original)
  const reordered = (order: string[]) => order.filter(id => existing.has(id)).some((id, i) => id !== original[i])
  const anchors = (reordered(left.anchors) && !reordered(right.anchors)) ? left.anchors : right.anchors
  return anchors.flatMap(id => [
    ...combine(left.before.get(id), right.before.get(id)),
    id,
    ...combine(left.last === id ? left.tail : [], right.last === id ? right.tail : []),
  ])
}
