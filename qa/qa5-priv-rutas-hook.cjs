// [QA-Claude-5] Gancho de SOLO observación (node -r): anota las rutas que Express registra de verdad y las escribe en QA_ROUTES_FILE cuando el servidor empieza a escuchar. No cambia el comportamiento.
require('./qa5-guard.cjs').local() // solo bucle local (ver qa5-guard.cjs)
const path = require('path'); const fs = require('fs'); const Module = require('module')
const base = process.cwd(); const req2 = Module.createRequire(path.join(base, 'x.js'))
const Router = req2('router'); const express = req2('express')
const kids = new WeakMap(); const own = (r) => { let k = kids.get(r); if (!k) { k = []; kids.set(r, k) } return k }
const origUse = Router.prototype.use
Router.prototype.use = function (...args) { let prefix = '/'; const flat = args.flat(Infinity); if (typeof flat[0] === 'string' || flat[0] instanceof RegExp) prefix = String(flat.shift()); for (const fn of flat) if (typeof fn === 'function') own(this).push({ prefix, fn }); return origUse.apply(this, args) }
const origRoute = Router.prototype.route
Router.prototype.route = function (p) { const r = origRoute.call(this, p); own(this).push({ route: r, p }); return r }
const walk = (router, prefix, out, seen) => { for (const k of kids.get(router) || []) { if (k.route) { const methods = Object.keys(k.route.methods || {}); for (const p of [].concat(k.p)) for (const m of methods) out.push({ method: m === '_all' ? 'ALL' : m.toUpperCase(), path: (prefix + String(p)).replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1') }) } else { const inner = k.fn.router || k.fn; if (kids.has(inner) && !seen.includes(inner)) walk(inner, prefix + (k.prefix === '/' ? '' : k.prefix), out, [...seen, inner]) } } }
const origListen = express.application.listen
express.application.listen = function (...a) { const out = []; walk(this.router, '', out, []); if (process.env.QA_ROUTES_FILE) fs.writeFileSync(process.env.QA_ROUTES_FILE, JSON.stringify(out)); return origListen.apply(this, a) }
