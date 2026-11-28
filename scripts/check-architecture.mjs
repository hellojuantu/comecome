import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const src = join(root, 'src')
const pkg = readFileSync(join(root, 'package.json'), 'utf8')
const viteConfig = readFileSync(join(root, 'vite.config.ts'), 'utf8')
const unoConfig = readFileSync(join(root, 'uno.config.ts'), 'utf8')

const forbidden = [
  'getRandomComplexNumber',
  'qiuwenbaike',
  'Qiuwenbaike',
  'click.native',
  'isXsScreen',
  'isMdScreen',
  'isLgScreen',
  'isXlScreen',
  'setGroupIndex',
  'setSiteIndex',
  'getCommonProps',
  'item.value.s',
  'useDialog',
  'useLoadingBar',
  'useNotification',
  '$dialog',
  '$loadingBar',
  '$notification',
  'toggleDark',
  'useSiteStyle',
  'toggleSiteSytle',
  "defineStore('theme')",
  'default-passive-events',
  'naive-ui-style',
  'group__setting--all',
  'resposnse',
  'handleKeyRecomend',
  'solarlunar',
  "from 'uuid'",
]

function filesUnder(dir) {
  const found = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const info = statSync(path)
    if (info.isDirectory())
      found.push(...filesUnder(path))
    else
      found.push(path)
  }
  return found
}

const presetFile = join(src, 'domain/preset.ts')
const failures = []
for (const path of filesUnder(src)) {
  const text = readFileSync(path, 'utf8')
  for (const token of forbidden) {
    if (text.includes(token))
      failures.push(`${path} still contains ${token}`)
  }
  if (path !== presetFile && (text.includes('@/preset.json') || text.includes('preset.settings') || text.includes('preset.data')))
    failures.push(`${path} reads the factory preset directly`)
  if (!path.endsWith('/domain/site-tree.ts') && text.includes('Date.now('))
    failures.push(`${path} assigns an id outside the site tree`)
  if (path.includes('/stores/') && text.includes('JSON.parse('))
    failures.push(`${path} parses stored JSON itself`)
  if (!path.endsWith('/stores/setting.ts') && (text.includes("route.name === 'setting'") || text.includes("route.path === '/setting'")))
    failures.push(`${path} checks the setting route itself`)
}

const engineDir = join(src, 'utils/search-engine')
const index = readFileSync(join(engineDir, 'index.js'), 'utf8')
if (index.includes('function target'))
  failures.push('search-engine/index.js still builds a search url')
for (const name of readdirSync(engineDir)) {
  if (name === 'index.js')
    continue
  if (!index.includes(`./${name.replace(/\.js$/, '')}`))
    failures.push(`${name} is not imported by search-engine/index.js`)
  const engineText = readFileSync(join(engineDir, name), 'utf8')
  if (engineText.includes('function target'))
    failures.push(`${name} still builds a search url`)
}

if (existsSync(join(src, 'pages/setting')))
  failures.push('src/pages/setting duplicates the home setting route')

if (existsSync(join(src, 'components/TheDoc.vue')))
  failures.push('TheDoc only wrapped the home page')

if (existsSync(join(src, 'composables/app.ts')))
  failures.push('the 640px query belongs with drag')

if (existsSync(join(src, 'utils/commons.ts')))
  failures.push('the letter-tile color belongs with the favicon resolver')

const provider = readFileSync(join(src, 'components/AppProvider/index.vue'), 'utf8')
if (!provider.includes('useMessage'))
  failures.push('toast messages must stay on the message provider')

const container = readFileSync(join(src, 'components/AppContainer.vue'), 'utf8')
if (!container.includes('w-1240') || !container.includes('max-w-full'))
  failures.push('the page container must cap at 1240 and stay inside the window')

const faviconView = readFileSync(join(src, 'pages/home/components/Favicon.vue'), 'utf8')
if (!faviconView.includes('referrerpolicy="no-referrer"'))
  failures.push('site icons must not send a referrer')
const faviconResolver = readFileSync(join(src, 'utils/favicon.ts'), 'utf8')
if (faviconResolver.includes('iowen') || !faviconResolver.includes('https://0x3.com/icon'))
  failures.push('site icons must use 0x3 and not iowen')

const groups = readFileSync(join(src, 'pages/home/components/SiteGroupList.vue'), 'utf8')
if (!groups.includes("settingStore.isSetting && settingStore.isWhiteTheme"))
  failures.push('group header chips must stay inside setting mode')

const home = readFileSync(join(src, 'pages/home/index.vue'), 'utf8')
if (!home.includes('"name": "setting"'))
  failures.push('the home page must keep the setting child route')
if (!home.includes('mobile-doc'))
  failures.push('the home page must keep the mobile-doc shell')

const drag = readFileSync(join(src, 'composables/draggable.ts'), 'utf8')
if (!drag.includes('(min-width: 640px)'))
  failures.push('drag must keep the 640px delay breakpoint')

const settingStore = readFileSync(join(src, 'stores/setting.ts'), 'utf8')
if (!settingStore.includes("defineStore('setting'"))
  failures.push('the settings store id must be setting')
if (settingStore.includes('export const settingData'))
  failures.push('setting option lists stay inside the settings store')

if (pkg.includes('"less"') || viteConfig.includes('plugin-vue-jsx') || viteConfig.includes("'tsx'"))
  failures.push('less and vue jsx are unused')
if (pkg.includes('"@iconify/utils"') || unoConfig.includes('transformerAttributifyJsx') || unoConfig.includes('transformerDirectives') || unoConfig.includes("'btn':") || unoConfig.includes('ellipsis-'))
  failures.push('uno config still has an unused icon helper, jsx transformer, directive transformer, btn shortcut, or ellipsis rule')
if (pkg.includes('"lint-staged"'))
  failures.push('lint-staged is not the architecture gate')
const hook = readFileSync(join(root, '.husky/pre-commit'), 'utf8')
if (!hook.includes('npm run check:architecture'))
  failures.push('the pre-commit hook must run the architecture check')

if (failures.length) {
  for (const line of failures)
    console.error(line)
  process.exit(1)
}

console.log('architecture check passed')
