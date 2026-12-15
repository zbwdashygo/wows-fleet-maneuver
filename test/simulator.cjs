const assert = require('node:assert/strict')
const { BBS, SUBS } = require('../.cache/ships.json')
const simulator = require('../src/simulator.js')
const results = require('../data/results.json')
const rings = require('../data/rings.json')
assert.equal(
  require('../tools/fingerprint.cjs')({ BBS, SUBS }),
  require('../data/presets.json').fingerprint,
)
assert.equal(BBS.length, 303)
assert.equal(SUBS.length, 27)
for (const b of BBS) assert.match(rings[b.id], /^[IOASX]{342}$/)
for (const r of Object.values(results)) {
  assert.ok([143, 286].includes(r.count))
  assert.ok(r.yes.sum <= r.no.sum && r.no.sum <= r.base.sum)
}
for (const id of [
  'PJSB018/PGSS210/2/0/8/40',
  'PASB017/PGSS210/2/0/8/40',
  'PJSB018/PGSS510/2/0/6/90',
  'PJSB018/PGSS510/1/1/6/90',
]) {
  const [b, s, ping, tail, dist, angle] = id.split('/')
  const scene = {
    b: BBS.find((x) => x.id === b),
    s: SUBS.find((x) => x.id === s),
    ping: +ping,
    tail: !!+tail,
    dist: +dist,
    angle: +angle,
  }
  const current = simulator.make(scene, true)
  for (const k of ['yes', 'no', 'base']) {
    assert.deepEqual(current[k].p, results[id][k].p, id)
    assert.equal(current[k].sum, results[id][k].sum, id)
  }
  for (const k of ['yes', 'no']) assert.ok(simulator.info(scene, current[k].p).frames.length > 0)
}
console.log('Ring, precomputed result and replay tests passed.')
