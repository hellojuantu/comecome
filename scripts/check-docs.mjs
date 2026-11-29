import { glob, readFile } from 'node:fs/promises'

for await (const file of glob(['*.md', 'docs/**/*.md', 'public/**/*.md', 'tests/fixtures/*-preview.mjs'])) {
  const markdown = file.endsWith('.md')
  const lines = (await readFile(file, 'utf8')).split('\n')
  let fence = ''
  for (const [index, line] of lines.entries()) {
    let prose = line
    if (markdown) {
      const marker = line.trimStart().match(/^(`{3,}|~{3,})/)?.[0]
      if (fence) {
        if (marker?.startsWith(fence) && marker === line.trim())
          fence = ''
        continue
      }
      if (marker) {
        fence = marker
        continue
      }
      prose = line.replace(/`+([^`]+)`+/g, '')
    }
    if (/\p{Script=Han}/u.test(prose)) {
      console.error(`${file}:${index + 1}: Write repository docs and previews in English.`)
      process.exitCode = 1
    }
  }
}
