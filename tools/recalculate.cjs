// Rebuild the checked-in game results after a model or panel change.
const { isMainThread, Worker, parentPort, workerData } = require('node:worker_threads')
const { availableParallelism } = require('node:os')
const fs = require('node:fs')
const path = require('node:path')
const Fleet = require('../src/simulator.js')
const { BBS, SUBS } = require('../.cache/ships.json')
const keys = Object.keys(require('../data/results.json'))
const byId = Object.fromEntries(BBS.concat(SUBS).map((x) => [x.id, x]))
if (isMainThread) {
  const fingerprint = require('./fingerprint.cjs')({ BBS, SUBS })
  const N = Math.min(6, Math.max(1, availableParallelism() - 1))
  const results = {},
    rings = {}
  const write = (file, data) => {
    const lines = Object.keys(data)
      .sort((a, b) => a.localeCompare(b, 'en'))
      .map((k) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(data[k]))
    fs.writeFileSync(path.resolve(__dirname, '../data', file), '{\n' + lines.join(',\n') + '\n}\n')
  }
  Promise.all(
    Array.from(
      { length: N },
      (_, n) =>
        new Promise((ok, fail) => {
          const w = new Worker(__filename, { workerData: { n, N } })
          w.on('message', (msg) => {
            rings[msg.id] = msg.ring
            Object.assign(results, msg.res)
            const count = Object.keys(rings).length
            if (count % 20 === 0) console.log(count, '/', BBS.length)
          })
          w.on('exit', (code) => (code ? fail(new Error('Worker exit ' + code)) : ok()))
          w.on('error', fail)
        }),
    ),
  )
    .then(() => {
      if (Object.keys(results).length !== keys.length || Object.keys(rings).length !== BBS.length)
        throw Error('Incomplete results')
      write('results.json', results)
      write('rings.json', rings)
      write('presets.json', { fingerprint })
      console.log('Finished', keys.length, 'scenarios')
    })
    .catch((err) => {
      console.error(err)
      process.exitCode = 1
    })
} else {
  for (let i = workerData.n; i < BBS.length; i += workerData.N) {
    const b = BBS[i],
      res = {}
    let ring = ''
    for (const id of keys.filter((k) => k.startsWith(b.id + '/'))) {
      const [, sid, ping, tail, dist, angle] = id.split('/')
      res[id] = Fleet.make(
        { b, s: byId[sid], ping: +ping, tail: !!+tail, dist: +dist, angle: +angle },
        true,
      )
    }
    for (let angle = 0; angle <= 180; angle += 10)
      for (let dist = 4; dist <= 12; dist++) {
        const v =
          dist === 8 && angle === 40
            ? res[b.id + '/PGSS210/2/0/8/40']
            : Fleet.make({ b, s: byId.PGSS210, angle, dist, ping: 2, tail: false }, false)
        for (const { sum, p } of [v.yes, v.no])
          ring +=
            sum === v.base.sum && sum
              ? 'X'
              : !p.dir
                ? 'S'
                : angle % 180 === 0
                  ? 'A'
                  : p.dir > 0
                    ? 'I'
                    : 'O'
      }
    parentPort.postMessage({ id: b.id, res, ring })
  }
}
