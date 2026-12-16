const assert = require('node:assert/strict')
const fs = require('node:fs')
const crypto = require('node:crypto')
const ships = require('../.cache/ships.json')
const { BBS, SUBS } = ships
const S = require('../src/scan.js')
const Fleet = require('../src/simulator.js')
const db = require('../data/sweeps.json')
assert.equal(db.fingerprint, require('../tools/fingerprint.cjs')(ships))
assert.equal(
  db.scanHash,
  crypto
    .createHash('sha256')
    .update(fs.readFileSync(require.resolve('../src/scan.js'), 'utf8').replaceAll('\r\n', '\n'))
    .digest('hex'),
)
assert.equal(new Set(BBS.map(S.shipKey)).size, Object.keys(db.index).length)
for (const b of BBS) {
  const r = db.index[S.shipKey(b)]
  assert.equal(r.count, 684)
  assert.equal(r.total, 228)
  assert.equal(Object.keys(r.breakdown).length, 27)
  assert.equal(r.curves.length, 4)
  const aggregate = (i) => Object.values(r.breakdown).reduce((a, x) => a + x[i], 0)
  assert.equal(aggregate(0), r.count)
  assert.equal(aggregate(1), r.base)
  for (const [i, c] of r.curves.entries()) {
    assert.equal(c.length, 25)
    assert.ok(c.every((x) => Number.isInteger(x) && x >= 0))
    assert.equal(r.plans[i].r >= 100000, i % 2 === 1)
  }
  for (const mode of ['yes', 'no']) {
    const z = S.best(r, mode)
    const min = Math.min(...r.curves.filter((c, i) => mode === 'yes' || i % 2 === 1).flat())
    assert.equal(z.sum, min)
    assert.equal(z.sum, aggregate(mode === 'yes' ? 2 : 3))
    assert.equal(r.curves[z.k][z.t], z.sum)
    assert.ok(z.lo <= z.t && z.hi >= z.t)
    assert.equal(z.none, z.sum >= r.base)
    assert.ok(z.improved + z.worse <= r.total)
    if (!z.none)
      for (let t = z.lo; t <= z.hi; t++)
        assert.ok(r.curves[z.k][t] - min <= 0.25 * r.count && r.curves[z.k][t] < r.base)
  }
}
const b = BBS.find((x) => x.id === 'PJSB018')
const q = { b, subs: SUBS, scope: 'all', ping: 2, tail: false }
const overall = S.compact(S.calculate(q))
assert.deepEqual(overall, db.index[S.shipKey(b)])
const g = { ...q, scope: 'group', angle: 270, dist: 14 }
assert.equal(S.groups(g).length, 1)
assert.equal(S.groups(g)[0].angle, 90)
assert.equal(S.groups({ ...g, tail: true }).length, 0)
const exact = { ...g, scope: 'single', subs: SUBS.filter((s) => s.id === 'PGSS510'), dist: 6 }
const scan = S.calculate(exact)
assert.equal(scan.count, 143)
assert.deepEqual(S.compact(scan), S.combine([0, 1, 2, 3].map((i) => S.calculate(exact, () => {}, i))))
const o = S.groups(exact)[0]
assert.equal(S.samples({ ...o, tail: true }, 'single').length, 286)
assert.equal(scan.base, Fleet.make(o, true).base.sum)
for (const t of [0, 3, 24])
  for (const [k, p] of scan.plans.entries()) {
    const z = Fleet.make(o, 'score')({ ...p, t }, S.samples(o, 'single'), 0.05)
    assert.equal(z.sum, scan.curves[k][t])
  }
console.log(
  'Verified 303 records, 4 x 25 points each, time windows, sub totals, parallel parity and selected single-ship points.',
)
