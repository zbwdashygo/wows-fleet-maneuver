const fs = require('node:fs'),
  path = require('node:path')
const fingerprint = require('./tools/fingerprint.cjs')
const { load } = require('./tools/data.cjs')
const Fleet = require('./src/simulator.js')
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8')
const serialized = (x) => JSON.stringify(x).replaceAll('<', '\\u003c')
async function build() {
  const ships = await load()
  const version = fingerprint(ships)
  const valid =
    version === require('./data/presets.json').fingerprint && !process.argv.includes('--no-presets')
  const raw = {
    ...ships,
    resultCache: 'exact.' + version + (valid ? '.presets' : '.live'),
    survey: valid ? require('./data/rings.json') : {},
    rows: [],
    cases: [],
    bake: valid ? require('./data/results.json') : {},
  }
  const lookup = Object.fromEntries(ships.BBS.concat(ships.SUBS).map((o) => [o.id, o]))
  if (valid)
    for (const id of require('./data/replays.json')) {
      const [bb, sub, ping, tail, dist, angle] = id.split('/')
      const o = {
        b: lookup[bb],
        s: lookup[sub],
        dist: +dist,
        angle: +angle,
        ping: +ping,
        tail: !!+tail,
      }
      const r = structuredClone(raw.bake[id])
      for (const k of ['yes', 'no']) r[k].demo = Fleet.info(o, r[k].p)
      raw.cases.push({ ...o, ...r })
    }
  const search = read('src/search.js').replace('"__READINGS__"', () =>
    serialized(require('./data/pinyin.json')),
  )
  const inject = {
    CSS: read('src/app.css'),
    WORKER: read('src/simulator.js'),
    APP: read('src/app.js'),
    SEARCH: search,
    RAW: serialized(raw),
  }
  const out = read('src/index.html').replace(
    /\/\*(CSS|WORKER|APP|SEARCH|RAW)\*\//g,
    (_, k) => inject[k],
  )
  const dest = path.join(__dirname, 'dist/app.html')
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, out)
  console.log(
    'Built dist/app.html',
    ships.BBS.length,
    'BB,',
    ships.SUBS.length,
    'SS,',
    Object.keys(raw.bake).length,
    'precomputed scenarios',
  )
  if (!valid) console.warn('Precomputed results disabled. Scenarios will be evaluated on demand.')
}
build().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
