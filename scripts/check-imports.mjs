import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const src = join(root, 'src')
const failures = []

function filesUnder(dir) {
  const found = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory())
      found.push(...filesUnder(path))
    else if (!path.endsWith('.d.ts'))
      found.push(path)
  }
  return found
}

function layerOf(file) {
  const rel = relative(src, file)
  if (rel.startsWith('types/'))
    return 'types'
  if (rel.startsWith('domain/') || rel === 'preset.json')
    return 'domain'
  if (rel.startsWith('utils/'))
    return 'utils'
  if (rel.startsWith('stores/'))
    return 'store'
  if (rel.startsWith('composables/'))
    return 'composable'
  return 'ui'
}

const allow = {
  types: new Set(['types']),
  domain: new Set(['types', 'domain']),
  utils: new Set(['types', 'utils']),
  store: new Set(['types', 'domain', 'utils', 'store']),
  composable: new Set(['types', 'domain', 'utils', 'store', 'composable']),
  ui: new Set(['types', 'domain', 'utils', 'store', 'composable', 'ui']),
}

function resolveImport(fromFile, spec) {
  if (/\.(scss|css|svg|png|jpe?g|gif|woff2?)$/.test(spec))
    return null
  let target
  if (spec.startsWith('@/'))
    target = join(src, spec.slice(2))
  else if (spec.startsWith('.'))
    target = join(dirname(fromFile), spec)
  else
    return null
  if (existsSync(target) && statSync(target).isFile())
    return target
  for (const ext of ['.ts', '.js', '.mjs', '.vue', '.json']) {
    if (existsSync(target + ext))
      return target + ext
    const index = join(target, `index${ext}`)
    if (existsSync(index))
      return index
  }
  failures.push(`${relative(src, fromFile)} imports missing ${spec}`)
  return null
}

function importSpecs(text) {
  const specs = []
  const re = /(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g
  for (let match = re.exec(text); match; match = re.exec(text))
    specs.push(match[1])
  return specs
}

const files = filesUnder(src)
const textOf = new Map(files.map(file => [file, readFileSync(file, 'utf8')]))
const graph = new Map(files.map(file => [file, new Set()]))

for (const file of files) {
  for (const spec of importSpecs(textOf.get(file))) {
    const target = resolveImport(file, spec)
    if (target && graph.has(target))
      graph.get(file).add(target)
  }
}

const exportedBy = new Map()
const exportRe = /export\s+(?:async\s+)?(?:function|const)\s+([A-Za-z0-9_]+)/g
for (const file of files) {
  if (layerOf(file) !== 'store' && layerOf(file) !== 'composable')
    continue
  for (let match = exportRe.exec(textOf.get(file)); match; match = exportRe.exec(textOf.get(file)))
    exportedBy.set(match[1], file)
  exportRe.lastIndex = 0
}

for (const file of files) {
  const text = textOf.get(file)
  for (const [name, target] of exportedBy) {
    if (file === target)
      continue
    if (new RegExp(`\\b${name}\\b`).test(text))
      graph.get(file).add(target)
  }
}

for (const [file, targets] of graph) {
  const from = layerOf(file)
  for (const target of targets) {
    const to = layerOf(target)
    if (!allow[from].has(to)) {
      failures.push(`${relative(src, file)} (${from}) depends on ${relative(src, target)} (${to})`)
    }
  }
}

const visiting = new Set()
const visited = new Set()
const stack = []
const cycles = new Set()

function walk(file) {
  if (visited.has(file))
    return
  if (visiting.has(file)) {
    const start = stack.indexOf(file)
    cycles.add(stack.slice(start).concat(file).map(item => relative(src, item)).join(' -> '))
    return
  }
  visiting.add(file)
  stack.push(file)
  for (const next of graph.get(file) || [])
    walk(next)
  stack.pop()
  visiting.delete(file)
  visited.add(file)
}

for (const file of files)
  walk(file)

for (const cycle of cycles)
  failures.push(`import cycle: ${cycle}`)

if (failures.length) {
  for (const line of failures)
    console.error(line)
  process.exit(1)
}

console.log('import check passed')
