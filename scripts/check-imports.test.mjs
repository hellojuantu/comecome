import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const checker = fileURLToPath(new URL('./check-imports.mjs', import.meta.url))

function check(t, files, ...options) {
  const root = mkdtempSync(join(tmpdir(), 'c2tab import check '))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  for (const [name, content] of Object.entries(files)) {
    const file = join(root, name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
  return spawnSync(process.execPath, [checker, join(root, 'src'), ...options], { encoding: 'utf8' })
}

test('comments, strings and displayed source do not create dependencies or controls', (t) => {
  const result = check(t, {
    'src/domain/sample.ts': '// import "./comment"\nexport const example = `import "./just-an-example"`',
    'src/components/Example.vue': '<template><!-- <select /> --><p>Example</p></template><script setup>const sample = "<select>"</script>',
  })
  assert.equal(result.status, 0, result.stderr)
})

test('browser modules cannot import from companion, or bypass the preset owner', (t) => {
  const result = check(t, {
    'companion/model.mjs': 'export const model = 1',
    'src/domain/outside.ts': 'import "../../companion/model.mjs"',
    'src/preset.json': '{}',
    'src/domain/preset.ts': 'export { default } from "../preset.json"',
    'src/domain/shortcut.ts': 'const load = () => import(`../preset.json`)',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /outside\.ts imports .* outside src/)
  assert.match(result.stderr, /shortcut\.ts imports preset\.json directly/)
  assert.doesNotMatch(result.stderr, /preset\.ts imports preset\.json directly/)
})

test('the dependency graph sees type imports and Vue script dependencies', (t) => {
  const result = check(t, {
    'src/domain/a.ts': 'export { b } from "./b"',
    'src/domain/b.ts': 'export type A = import("./a").A',
    'src/domain/layer.ts': 'export { default } from "../components/Panel.vue"',
    'src/components/Panel.vue': '<template><p>Panel</p></template><script lang="ts" src="./Panel"></script>',
    'src/components/Panel.ts': 'import "./Panel.vue"',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /domain\/layer\.ts \(domain\) depends on components\/Panel\.vue \(ui\)/)
  assert.match(result.stderr, /import cycle: .*domain\/a\.ts.*domain\/b\.ts/)
  assert.match(result.stderr, /import cycle: .*components\/Panel\.ts.*components\/Panel\.vue/)
})

test('only AppSelect can render a native or Naive UI dropdown', (t) => {
  const result = check(t, {
    'src/components/AppSelect.vue': '<template><select /></template>',
    'src/components/Private.vue': '<template><div><NSelect /></div></template>',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Private\.vue renders its own dropdown\. Use AppSelect\.vue\./)
  assert.doesNotMatch(result.stderr, /AppSelect\.vue renders its own dropdown/)
})

test('Vite root imports and resource queries respect source boundaries and preset ownership', (t) => {
  const result = check(t, {
    'src/preset.json': '{}',
    'src/domain/preset.ts': 'import preset from "/src/preset.json"',
    'src/domain/shortcut.ts': 'import raw from "/src/preset.json?raw"',
    'src/domain/a.ts': 'import "/src/domain/b.ts"',
    'src/domain/b.ts': 'import "./a"',
    'src/domain/outside.ts': 'import "/companion/plain.mjs"',
    'src/domain/asset.ts': 'import image from "./icon.svg?url"',
    'src/domain/icon.svg': '<svg/>',
    'companion/plain.mjs': 'export const value = 1',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /outside\.ts imports \/companion\/plain\.mjs outside src/)
  assert.match(result.stderr, /shortcut\.ts imports preset\.json directly/)
  assert.match(result.stderr, /import cycle: .*domain\/a\.ts.*domain\/b\.ts/)
  assert.doesNotMatch(result.stderr, /asset\.ts|domain\/preset\.ts imports/)
})

test('stores delegate JSON decoding and settings views read current routing from the settings store', (t) => {
  const result = check(t, {
    'src/stores/draft.ts': 'export const load = (raw) => JSON["parse"](raw)',
    'src/domain/stored-json.ts': 'export const load = raw => JSON.parse(raw)',
    'src/stores/setting.ts': 'const current = useRoute(); export const active = current.name === "setting"',
    'src/components/Tabs.vue': '<script setup>const location = useRoute(); const active = "/setting" === location.path</script>',
    'src/components/Template.vue': '<template><nav v-if="$route.path === \'/setting\'">Settings</nav></template>',
    'src/components/Allowed.vue': '<script setup>const route = useRoute(); watch(() => route.path, close); router.push("/setting"); const match = record.name === "setting"</script>',
    'src/stores/example.ts': '// JSON.parse(raw)\nexport const sample = "JSON.parse(raw)"',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /stores\/draft\.ts.*domain\/stored-json/)
  assert.match(result.stderr, /components\/Tabs\.vue.*useSettingStore/)
  assert.match(result.stderr, /components\/Template\.vue.*useSettingStore/)
  assert.doesNotMatch(result.stderr, /Allowed\.vue|example\.ts|setting\.ts|stored-json\.ts parses/)
})

test('the companion can use shared modules, packages and Node built-ins', (t) => {
  const result = check(t, {
    'companion/server.mjs': 'import "./model.mjs"; import "node:sqlite"; import "fs/promises"; import "example-sdk"',
    'companion/model.mjs': 'import "../src/domain/site-tree.ts"; import "../src/types/site.ts"',
    'src/domain/site-tree.ts': 'import type { Site } from "../types/site"',
    'src/types/site.ts': 'export interface Site {}',
    'companion/companion.test.mjs': 'import "../scripts/test-helper.mjs"',
  })
  assert.equal(result.status, 0, result.stderr)
})

test('the companion rejects browser stores, Vite paths and test helpers', (t) => {
  const result = check(t, {
    'companion/model.mjs': 'import "../src/stores/site.ts"; import "@/stores/site"; import "./companion.test.mjs"; import "./helper"',
    'companion/companion.test.mjs': '',
    'companion/helper.mjs': '',
    'src/stores/site.ts': 'export const site = {}',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /model\.mjs \(companion\) depends on stores\/site\.ts \(store\)/)
  assert.match(result.stderr, /model\.mjs imports @\/stores\/site through a Vite path/)
  assert.match(result.stderr, /model\.mjs imports .*companion\.test\.mjs/)
  assert.match(result.stderr, /model\.mjs imports missing \.\/helper/)
})

test('browser modules cannot import prefixed or bare Node built-ins', (t) => {
  const result = check(t, {
    'src/domain/model.ts': 'export { Buffer } from "node:buffer"',
    'src/components/Panel.vue': '<script setup>const read = () => import("fs/promises")</script>',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /model\.ts imports Node built-in node:buffer/)
  assert.match(result.stderr, /Panel\.vue imports Node built-in fs\/promises/)
})

test('Pages Functions use edge modules and portable code without browser or Node dependencies', (t) => {
  const result = check(t, {
    'src/stores/session.ts': 'export const active = true',
    'src/domain/data.ts': 'export const version = 2',
    'functions/api/drive.js': 'import "./cookie.js"; import "../../src/domain/data.ts"; import "../../src/stores/session.ts"; import "node:http"; import "@/domain/data"',
    'functions/api/cookie.js': 'import "./drive.js"',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /drive\.js \(edge\) depends on stores\/session\.ts \(store\)/)
  assert.match(result.stderr, /drive\.js imports Node built-in node:http/)
  assert.match(result.stderr, /drive\.js imports @\/domain\/data through a Vite path/)
  assert.match(result.stderr, /import cycle: .*functions\/api\/cookie\.js.*drive\.js/)
})

test('shared code and edge handlers cannot acquire a browser framework dependency', (t) => {
  const result = check(t, {
    'src/domain/bookmarks.ts': 'export { computed } from "vue"',
    'src/types/catalog.ts': 'export type Store = import("pinia").Store',
    'functions/api/drive.js': 'import "@vueuse/core"; import "@vue/runtime-dom"',
    'src/components/View.vue': '<script setup>import { ref } from "vue"</script>',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /bookmarks\.ts imports browser framework vue/)
  assert.match(result.stderr, /catalog\.ts imports browser framework pinia/)
  assert.match(result.stderr, /drive\.js imports browser framework @vueuse\/core/)
  assert.match(result.stderr, /drive\.js imports browser framework @vue\/runtime-dom/)
  assert.doesNotMatch(result.stderr, /View\.vue/)
})

test('DOT output describes production files and dependencies from the checked graph', (t) => {
  const result = check(t, {
    'src/domain/data.ts': 'export const version = 2',
    'functions/api/drive.js': 'import "../../src/domain/data.ts"',
    'companion/serve.mjs': 'import "../src/domain/data.ts"',
    'companion/serve.test.mjs': 'import "./serve.mjs"',
    'functions/api/status.ts': 'import type { Env } from "./types.d.ts"',
    'functions/api/types.d.ts': 'export interface Env {}',
  }, '--dot')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /"functions\/api\/drive\.js" -> "src\/domain\/data\.ts"/)
  assert.match(result.stdout, /"companion\/serve\.mjs" -> "src\/domain\/data\.ts"/)
  assert.match(result.stdout, /"functions\/api\/status\.ts" -> "functions\/api\/types\.d\.ts"/)
  assert.doesNotMatch(result.stdout, /serve\.test\.mjs|import check passed/)
})
