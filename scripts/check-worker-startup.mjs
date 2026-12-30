// Fails when the modules the docs Worker loads at startup exceed a byte budget. Run it after `pnpm build`.
//
//   node scripts/check-worker-startup.mjs [entry]
//
// Cloudflare refuses a Worker that takes more than one second of CPU time to start, and every module the entry imports
// statically is parsed and run then. Time varies between runs, so this counts bytes. A dynamic `import()` is not counted,
// even one awaited at a module's top level, which does run at startup.
import { readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { parseSync } from 'vite'

const budget = 5_500_000

const entry = resolve(process.argv[2] ?? '.cloudflare/output/v1/workers/default/bundle/index.js')
const sizes = new Map()

function visit(file) {
  if (sizes.has(file)) return
  const code = readFileSync(file, 'utf8')
  sizes.set(file, Buffer.byteLength(code))
  const { module, errors } = parseSync(file, code)
  if (errors.length > 0) throw new Error(`${file}: ${errors[0].message}`)
  const requests = [
    ...module.staticImports,
    ...module.staticExports.flatMap(({ entries }) => entries),
  ].flatMap(({ moduleRequest }) => moduleRequest?.value ?? [])
  // A bare name, such as `node:fs`, is a module the runtime supplies.
  for (const request of requests)
    if (request.startsWith('.')) visit(resolve(dirname(file), request))
}
visit(entry)

const megabytes = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`
const total = [...sizes.values()].reduce((sum, size) => sum + size, 0)
const summary = `The docs Worker loads ${sizes.size} modules at startup, ${megabytes(total)} of a budget of ${megabytes(budget)}.`

if (total <= budget) {
  console.log(summary)
} else {
  const largest = [...sizes]
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([file, size]) => `${relative(dirname(entry), file)} (${megabytes(size)})`)
  console.log(
    `::error::${summary} The largest are ${largest.join(', ')}. Load what grew with a dynamic import() inside a function that a request calls, or do its work at build time, as src/lib/openapi.ts does.`,
  )
  process.exitCode = 1
}
