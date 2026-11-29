import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'

const src = resolve(process.argv[2] ?? fileURLToPath(new URL('../src/', import.meta.url)))
const companion = join(dirname(src), 'companion')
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
  if (file.startsWith(companion + sep))
    return 'companion'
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
  companion: new Set(['companion', 'domain', 'types']),
  types: new Set(['types']),
  domain: new Set(['types', 'domain']),
  utils: new Set(['types', 'utils']),
  store: new Set(['types', 'domain', 'utils', 'store']),
  composable: new Set(['types', 'domain', 'utils', 'store', 'composable']),
  ui: new Set(['types', 'domain', 'utils', 'store', 'composable', 'ui']),
}

function resolveImport(fromFile, spec) {
  const [pathname] = spec.split(/[?#]/, 1)
  const fromCompanion = layerOf(fromFile) === 'companion'
  if (isBuiltin(pathname)) {
    if (!fromCompanion)
      failures.push(`${relative(src, fromFile)} imports Node built-in ${spec}`)
    return null
  }
  if (fromCompanion && (pathname.startsWith('@/') || pathname.startsWith('/'))) {
    failures.push(`${relative(src, fromFile)} imports ${spec} through a Vite path. Use a relative import.`)
    return null
  }
  let target
  if (pathname.startsWith('@/'))
    target = join(src, pathname.slice(2))
  else if (pathname.startsWith('.'))
    target = join(dirname(fromFile), pathname)
  else if (pathname.startsWith('/') && !pathname.startsWith('//'))
    target = join(dirname(src), pathname.slice(1))
  else
    return null
  if (!target.startsWith(src + sep) && !(fromCompanion && target.startsWith(companion + sep))) {
    failures.push(`${relative(src, fromFile)} imports ${spec} outside ${fromCompanion ? 'companion and src' : 'src'}`)
    return null
  }
  if (!fromCompanion && /\.(scss|css|svg|png|jpe?g|gif|woff2?)$/.test(pathname))
    return null
  const candidates = fromCompanion
    ? [target]
    : [target, ...sourceExtensions.map(ext => `${target}${ext}`), ...sourceExtensions.map(ext => join(target, `index${ext}`))]
  const file = candidates.find(candidate => existsSync(candidate) && statSync(candidate).isFile())
  if (file)
    return file
  failures.push(`${relative(src, fromFile)} imports missing ${spec}`)
  return null
}

function templateExpressions(file, root) {
  const expressions = []
  function visit(node) {
    if (file !== selectOwner && dropdownTags.has(node.tag?.toLowerCase()))
      failures.push(`${relative(src, file)} renders its own dropdown. Use AppSelect.vue.`)
    for (const prop of node.props ?? []) {
      if (prop.exp?.content)
        expressions.push(prop.exp.content)
    }
    if (node.content?.content)
      expressions.push(node.content.content)
    node.children?.forEach(visit)
  }
  if (root)
    visit(root)
  return expressions
}

function member(node) {
  if (ts.isPropertyAccessExpression(node))
    return node.name.text
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression))
    return node.argumentExpression.text
}

function isUseRoute(node) {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'useRoute'
}

function scriptImports(file, text, routes = new Set()) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false)
  const store = layerOf(file) === 'store'
  const settingsOwner = file === join(src, 'stores/setting.ts')

  function isSettingsCheck(access, value) {
    if (!ts.isStringLiteralLike(value))
      return false
    const property = member(access)
    if (!((property === 'name' && value.text === 'setting') || (property === 'path' && value.text === '/setting')))
      return false
    return isUseRoute(access.expression) || (ts.isIdentifier(access.expression) && routes.has(access.expression.text))
  }

  function inspect(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && isUseRoute(node.initializer))
      routes.add(node.name.text)
    if (store && ts.isCallExpression(node) && member(node.expression) === 'parse') {
      const object = node.expression.expression
      if (ts.isIdentifier(object) && object.text === 'JSON')
        failures.push(`${relative(src, file)} parses JSON directly. Use domain/stored-json.ts.`)
    }
    if (!settingsOwner && ts.isBinaryExpression(node)
      && (node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken || node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken)
      && (isSettingsCheck(node.left, node.right) || isSettingsCheck(node.right, node.left)))
      failures.push(`${relative(src, file)} checks the settings route. Use useSettingStore().isSetting.`)
    ts.forEachChild(node, inspect)
  }
  inspect(source)
  return ts.preProcessFile(text, true, true).importedFiles.map(item => item.fileName)
}

function importSpecs(file) {
  if (file.endsWith('.json'))
    return []
  const text = readFileSync(file, 'utf8')
  if (!file.endsWith('.vue'))
    return scriptImports(file, text)

  const { descriptor } = parse(text, { filename: file })
  const routes = new Set(['$route'])
  const specs = [descriptor.script, descriptor.scriptSetup].flatMap((script) => {
    if (!script)
      return []
    return script.src ? [script.src] : scriptImports(file, script.content, routes)
  })
  for (const expression of templateExpressions(file, descriptor.template?.ast))
    specs.push(...scriptImports(file, expression, routes))
  return specs
}

const files = filesUnder(src)
if (existsSync(companion))
  files.push(...filesUnder(companion).filter(file => !/\.test\.\w+$/.test(file)))
const graph = new Map(files.map(file => [file, new Set()]))

for (const file of files) {
  for (const spec of importSpecs(file)) {
    const target = resolveImport(file, spec)
    if (target === preset && file !== presetOwner)
      failures.push(`${relative(src, file)} imports preset.json directly. Use domain/preset.ts.`)
    if (target && graph.has(target))
      graph.get(file).add(target)
    else if (target && layerOf(file) === 'companion')
      failures.push(`${relative(src, file)} imports ${spec} outside the production module graph`)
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
