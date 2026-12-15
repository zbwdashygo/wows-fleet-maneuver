// Decode only the game panel fields used by the offline simulator.
const fs = require('node:fs/promises')
const path = require('node:path')
const assert = require('node:assert/strict')
const ids = require('../data/ids.json')
const cache = path.resolve(__dirname, '../.cache')
async function source(file, endpoint) {
  const p = path.join(cache, file)
  try {
    return JSON.parse(await fs.readFile(p, 'utf8'))
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  const url = 'https://iwarship.net/wowsdb/data/' + endpoint
  console.log('Downloading', url)
  const r = await fetch(url, { signal: AbortSignal.timeout(45000) })
  if (!r.ok) throw Error(url + ' HTTP ' + r.status)
  const text = await r.text(),
    data = JSON.parse(text)
  await fs.writeFile(p, text)
  return data
}
const index = (arr) => Object.fromEntries(arr.map((x) => [x.index, x]))
const number = (x) => {
  assert.ok(Number.isFinite(x), 'Expected a finite game statistic')
  return x
}
const text = (x) => {
  assert.ok(typeof x === 'string' && x.length > 0)
  return x
}
function project(panel, names) {
  const parse = (k) => JSON.parse(panel[k])
  const hull = index(parse('hull')),
    ability = index(parse('ability')),
    sonar = index(parse('pingerGun'))
  const homing = index(parse('torpedoes').filter((x) => x.special?.subTorpedoType === 1))
  function common(id) {
    const h = hull[id]
    assert.ok(h, 'Missing ship ' + id)
    return {
      id,
      tier: number(h.level),
      nation: text(h.nation),
      length: number(h.length),
      width: number(h.width),
    }
  }
  const BBS = ids.BBS.map((id) => {
    const h = hull[id],
      n = names[id] || {}
    const b = {
      ...common(id),
      name: text(n.zh || h.name),
      en: text(n.en || h.name),
      py: String(n.py || ''),
      speed: number(h.maxSpeed),
      rudder: number(h.rudderTime),
      radius: number(h.turningRadius),
      dcp: number(ability[id].crashCrew[0].workTime),
    }
    if (['demoWithoutStats', 'demoWithoutStatsPrem', 'coopOnly', 'experimental'].includes(h.group))
      b.extra = true
    return b
  })
  const SUBS = ids.SUBS.map((id) => {
    const h = hull[id],
      n = names[id],
      p = sonar[id],
      t = homing[id]
    const fixed = (side) => {
      const match = t.number.match(new RegExp(side + '([0-9+]+)'))
      return match ? match[1].split('+').reduce((v, a) => v + number(Number(a)), 0) : 0
    }
    const base = { 6: [1.5, 1.35], 8: [1.8, 1.5], 10: [2.1, 1.6] }[h.level]
    const dist = (i) => {
      const x = t.special.dropTargetAtDistance?.Battleship?.[i]
      return x == null ? base[i] : number(parseFloat(x)) / 1000
    }
    // Project assumptions for the PC game's guidance parameters (ShipBuilder 15.10.1).
    const fast = id === 'PBSS508',
      japanese = ['PJSS720', 'PJSS820', 'PJSS518'].includes(id)
    return {
      ...common(id),
      name: text(n.en),
      cn: text(n.zh),
      pingRange: number(p.waveDistance),
      pingReload: number(p.waveReloadTime),
      ping1: number(p.sectorLifeTime),
      ping2: number(p.sectorLifeTime2),
      speed: number(t.speed),
      range: number(t.maxDist),
      detect: number(t.visibilityFactor),
      stop1: dist(0),
      stop2: dist(1),
      bow: fixed('前'),
      aft: fixed('后'),
      ss: number(h.maxSpeed),
      sr: number(h.turningRadius),
      st: number(h.rudderTime),
      maxTurningSpeed: fast ? [5, 10] : [japanese ? 3.4 : 2.5, 5],
      turningAcceleration: fast ? [3.5, 5] : [1.5, 2.5],
      searchAngle: [90, 90],
    }
  })
  return { BBS, SUBS }
}
async function load() {
  await fs.mkdir(cache, { recursive: true })
  const [p, n] = await Promise.all([
    source('panel-453.json', 'get-ship-detail/453'),
    source('names-wg.json', 'ship-name/wg'),
  ])
  const raw = project(p, n)
  await fs.writeFile(path.join(cache, 'ships.json'), JSON.stringify(raw, null, 2))
  return raw
}
module.exports = { load }
