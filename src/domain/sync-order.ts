// Children that only exist on one side retain their position between shared neighbors.
function weave(left: string[], right: string[]) {
  const leftSet = new Set(left)
  const rightSet = new Set(right)
  const anchors = left.filter(id => rightSet.has(id))
  if (!sameList(anchors, right.filter(id => leftSet.has(id))))
    return undefined
  const order: string[] = []
  let i = 0
  let j = 0
  for (const anchor of [...anchors, undefined]) {
    while (left[i] !== anchor || right[j] !== anchor) {
      if (right[j] === anchor || (left[i] !== anchor && left[i] < right[j]))
        order.push(left[i++])
      else
        order.push(right[j++])
    }
    if (anchor !== undefined)
      order.push(anchor)
    i++
    j++
  }
  return order
}

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, i) => id === b[i])
}

function positions(order: string[]) {
  return new Map(order.map((id, i) => [id, i]))
}

// A run that stays adjacent in every snapshot has the same relation to all
// outside items. Compare it once even when a bookmark moves across 20,000 others.
function sharedRuns(base: string[], indexes: Map<string, number>[]) {
  const runs = new Map<string, string[]>()
  const followers = new Set<string>()
  let previous = indexes.map(() => -2)
  let run: string[] = []
  for (const id of base) {
    const ranks = indexes.map(index => index.get(id) ?? -2)
    if (ranks.every((rank, i) => rank >= 0 && rank === previous[i] + 1)) {
      run.push(id)
      followers.add(id)
    }
    else {
      run = [id]
      runs.set(id, run)
    }
    previous = ranks
  }
  return { runs, followers }
}

interface Ranks { bases: number[]; local: number; cloud: number }

// A preceding relation is authoritative when both devices agree, or when it
// changed from the base. A device missing either item contributes no relation.
function precedes(a: Ranks, b: Ranks) {
  const changed = a.bases.some((rank, i) => rank < 0 || b.bases[i] < 0 || rank > b.bases[i])
  const local = a.local >= 0 && b.local >= 0
  const cloud = a.cloud >= 0 && b.cloud >= 0
  return (local && a.local < b.local && (changed || !cloud || a.cloud < b.cloud))
    || (cloud && a.cloud < b.cloud && (changed || !local || a.local < b.local))
}

// Kosaraju's two passes return the conflicting cycles and acyclic items in order.
// Edges are computed on demand. Even a fully reordered folder uses linear space.
function orderComponents(nodes: Ranks[]) {
  function walk(starts: number[], reverse: boolean) {
    const seen = new Set<number>()
    const groups: number[][] = []
    for (const start of starts) {
      if (seen.has(start))
        continue
      const group: number[] = []
      const stack = [{ id: start, next: 0 }]
      seen.add(start)
      while (stack.length) {
        const frame = stack[stack.length - 1]
        let child = frame.next
        while (child < nodes.length && seen.size < nodes.length) {
          if (!seen.has(child) && (reverse ? precedes(nodes[child], nodes[frame.id]) : precedes(nodes[frame.id], nodes[child])))
            break
          child++
        }
        if (child === nodes.length || seen.size === nodes.length) {
          group.push(frame.id)
          stack.pop()
        }
        else {
          frame.next = child + 1
          stack.push({ id: child, next: 0 })
          seen.add(child)
        }
      }
      groups.push(group)
    }
    return groups
  }
  const finished = walk(nodes.map((_, i) => i), false).flat()
  return walk(finished.reverse(), true)
}

// Use the chosen shared order and retain every exclusive insertion from the other side.
function prefer(primary: string[], secondary: string[]) {
  const primaryIds = new Set(primary)
  const before = new Map<string | undefined, string[]>()
  let extras: string[] = []
  for (const id of secondary) {
    if (primaryIds.has(id)) {
      before.set(id, extras)
      extras = []
    }
    else {
      extras.push(id)
    }
  }
  return [...primary.flatMap(id => [...(before.get(id) ?? []), id]), ...extras]
}

export function mergeOrder(bases: string[][], local: string[], cloud: string[], resolve: (local: string[], cloud: string[]) => string[]) {
  const members = new Set([...local, ...cloud])
  if (bases.every(base => sameList(base, local)) && cloud.length === members.size)
    return cloud
  if (bases.every(base => sameList(base, cloud)) && local.length === members.size)
    return local
  const compatible = weave(local, cloud)
  if (compatible)
    return compatible

  const previous = bases.map(positions)
  const left = positions(local)
  const right = positions(cloud)
  const { runs, followers } = sharedRuns(bases[0], [...previous.slice(1), left, right])
  const ids = [...members].filter(id => !followers.has(id)).sort()
  const ranks = ids.map(id => ({ bases: previous.map(index => index.get(id) ?? -1), local: left.get(id) ?? -1, cloud: right.get(id) ?? -1 }))
  return orderComponents(ranks).flatMap((component) => {
    const group = component.flatMap(i => runs.get(ids[i]) ?? [ids[i]])
    if (component.length === 1)
      return group
    const members = new Set(group)
    const l = local.filter(id => members.has(id))
    const r = cloud.filter(id => members.has(id))
    return resolve(prefer(l, r), prefer(r, l))
  })
}
