import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'

const src = resolve(process.argv[2] ?? fileURLToPath(new URL('../src/', import.meta.url)))
const preset = join(src, 'preset.json')
const presetOwner = join(src, 'domain/preset.ts')
const selectOwner = join(src, 'components/AppSelect.vue')
const dropdownTags = new Set(['select', 'n-select', 'nselect'])
const sourceExtensions = ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json', '.vue']
const failures = []

function filesUnder(dir) {
  const found = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory())
      found.push(...filesUnder(path))
    else if (sourceExtensions.some(ext => path.endsWith(ext)) && !path.endsWith('.d.ts'))
      found.push(path)
  }
  return found
}

function layerOf(file) {
  const [top] = relative(src, file).split(sep)
  if (top === 'types')
    return 'types'
  if (top === 'domain' || top === 'preset.json')
    return 'domain'
  if (top === 'utils')
    return 'utils'
  if (top === 'stores')
    return 'store'
  if (top === 'composables')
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
  const [pathname] = spec.split(/[?#]/, 1)
  let target
  if (pathname.startsWith('@/'))
    target = join(src, pathname.slice(2))
  else if (pathname.startsWith('.'))
    target = join(dirname(fromFile), pathname)
  else if (pathname.startsWith('/') && !pathname.startsWith('//'))
    target = join(dirname(src), pathname.slice(1))
  else
    return null
  const rel = relative(src, target)
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    failures.push(`${relative(src, fromFile)} imports ${spec} outside src`)
    return null
  }
  if (/\.(scss|css|svg|png|jpe?g|gif|woff2?)$/.test(pathname))
    return null
  const candidates = [target, ...sourceExtensions.map(ext => `${target}${ext}`), ...sourceExtensions.map(ext => join(target, `index${ext}`))]
  const file = candidates.find(candidate => existsSync(candidate) && statSync(candidate).isFile())
  if (file)
    return file
  failures.push(`${relative(src, fromFile)} imports missing ${spec}`)
  return null
}

function usesDropdown(node) {
  return Boolean(node && (dropdownTags.has(node.tag?.toLowerCase()) || node.children?.some(usesDropdown)))
}

function scriptImports(text) {
  return ts.preProcessFile(text, true, true).importedFiles.map(item => item.fileName)
}

function importSpecs(file) {
  if (file.endsWith('.json'))
    return []
  const text = readFileSync(file, 'utf8')
  if (!file.endsWith('.vue'))
    return scriptImports(text)

  const { descriptor } = parse(text, { filename: file })
  if (file !== selectOwner && usesDropdown(descriptor.template?.ast))
    failures.push(`${relative(src, file)} renders its own dropdown. Use AppSelect.vue.`)
  return [descriptor.script, descriptor.scriptSetup].flatMap((script) => {
    if (!script)
      return []
    return script.src ? [script.src] : scriptImports(script.content)
  })
}

const files = filesUnder(src)
const graph = new Map(files.map(file => [file, new Set()]))

for (const file of files) {
  for (const spec of importSpecs(file)) {
    const target = resolveImport(file, spec)
    if (target === preset && file !== presetOwner)
      failures.push(`${relative(src, file)} imports preset.json directly. Use domain/preset.ts.`)
    if (target && graph.has(target))
      graph.get(file).add(target)
  }
}

for (const [file, targets] of graph) {
  const from = layerOf(file)
  for (const target of targets) {
    const to = layerOf(target)
    if (!allow[from].has(to))
      failures.push(`${relative(src, file)} (${from}) depends on ${relative(src, target)} (${to})`)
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
