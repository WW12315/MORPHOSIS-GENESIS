// Build an extra, self-contained edition. No network, dev server or file: module fetches.
import { rolldown } from 'rolldown'
import { readFile, writeFile } from 'node:fs/promises'
const read = (f) => readFile('dist/' + f, 'utf8')
// No network hints should survive when all chunks are in one inline module.
let page = (await read('index.html')).replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '')
const js = page.match(/<script\b[^>]*src="\.\/([^"?]+\.js)"[^>]*><\/script>/)
const css = page.match(/<link\b[^>]*href="\.\/([^"?]+\.css)"[^>]*>/)
if (!js || !css) throw Error('Cannot identify the built assets')
// The hosted app splits UI, Three and fallback images. Collapse the actual
// emitted graph, including lazy imports, without copying a Vite runtime to file:.
const graph = await rolldown({ input: 'dist/' + js[1] })
let bundle
try {
  const { output } = await graph.generate({ format: 'es', codeSplitting: false, minify: true })
  const entry = output[0]
  if (output.length !== 1 || entry.type !== 'chunk' || entry.imports.length || entry.dynamicImports.length)
    throw Error('The offline edition still references external assets')
  bundle = entry.code
} finally {
  await graph.close()
}
const styles = await read(css[1])
page = page.replace(css[0], () => `<style>${styles}</style>`).replace(js[0], '')
page = page.replace(
  '</body>',
  () => `<script type="module">${bundle.replaceAll(/<\/script/gi, '<\\/script')}</script></body>`,
)
const notices = []
for (const path of [
  'react/LICENSE',
  'react-dom/LICENSE',
  'scheduler/LICENSE',
  'zustand/LICENSE',
  'three/LICENSE',
  '@fontsource-variable/manrope/LICENSE',
  '@fontsource/ibm-plex-mono/LICENSE',
  'gsap/README.md',
]) {
  const data = await readFile(`node_modules/${path}`, 'utf8')
  notices.push(path + String.fromCharCode(10) + data)
}
page = page.replace('</html>', () => `<!-- ${notices.join('\n\n').replaceAll('--', '—')} -->\n</html>`)
await writeFile('dist/MORPHOSIS.html', page)
await writeFile('dist/NOTICES.txt', notices.join('\n\n'))
