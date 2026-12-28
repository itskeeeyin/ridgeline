import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

const js = (
  await build({
    entryPoints: ['src/main.js'],
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    loader: { '.woff2': 'dataurl' },
    external: ['node:module', 'node:fs', 'node:path', 'node:url'],
  })
).outputFiles[0].text

const css = (
  await build({
    entryPoints: ['src/style.css'],
    bundle: true,
    minify: true,
    write: false,
    loader: { '.woff2': 'dataurl' },
  })
).outputFiles[0].text

const html = (await readFile('src/index.html', 'utf8'))
  .replace('<link rel="stylesheet" href="./style.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="./main.js"></script>', () => `<script type="module">${js}</script>`)

await writeFile('index.html', html)
await writeFile('wingsuit.html', html)
await mkdir('dist', { recursive: true })
await writeFile('dist/index.html', html)
console.log(`Built index.html (${Buffer.byteLength(html)} bytes)`)
