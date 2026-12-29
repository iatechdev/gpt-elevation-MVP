// [QA-Claude-3] Cargador para resolver importaciones sin extensión (.ts/.tsx/index) y estilos/recursos vacíos al importar módulos del frontend desde Node.
import { existsSync, statSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url'
export async function resolve(spec, ctx, next) {
  if (/\.(css|svg|png|jpg|webp|woff2?)(\?.*)?$/.test(spec)) return { url: 'data:text/javascript,export default ""', shortCircuit: true }
  if ((spec.startsWith('.') || spec.startsWith('/')) && ctx.parentURL) { const base = fileURLToPath(new URL(spec, ctx.parentURL)); for (const c of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) { const p = base + c; if (existsSync(p) && statSync(p).isFile()) return { url: pathToFileURL(p).href, shortCircuit: true } } }
  return next(spec, ctx) }
