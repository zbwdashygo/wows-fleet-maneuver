const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads')
const fs = require('node:fs'),
  path = require('node:path')
const model = require('../src/scan.js')
const ships = require('../.cache/ships.json')
const fingerprint = require('./fingerprint.cjs')(ships)
const scanHash = require('node:crypto')
  .createHash('sha256')
  .update(fs.readFileSync(require.resolve('../src/scan.js'), 'utf8').replaceAll('\r\n', '\n'))
  .digest('hex')
const folder = path.resolve(
  __dirname,
  '../.cache/sweep-' + fingerprint.slice(0, 12) + scanHash.slice(0, 12),
)
const map = new Map(ships.BBS.map((b) => [model.shipKey(b), b]))
const file = (b) => path.join(folder, b.id + '.json')
if (isMainThread) {
  fs.mkdirSync(folder, { recursive: true })
  const queue = [...map.values()].filter((b) => !fs.existsSync(file(b)))
  let done = map.size - queue.length
  console.log('Unique hulls', map.size, 'cached', done)
  const workers = Math.min(queue.length, 6, Math.max(1, require('os').availableParallelism() - 1))
  Promise.all(
    Array.from(
      { length: workers },
      () =>
        new Promise((resolve, reject) => {
          const w = new Worker(__filename)
          const next = () => (queue.length ? w.postMessage(queue.shift()) : w.postMessage(null))
          w.on('message', () => {
            if (++done % 10 === 0) console.log('Done', done)
            next()
          })
          w.on('error', reject)
          w.on('exit', (code) => (code ? reject(Error('worker ' + code)) : resolve()))
          next()
        }),
    ),
  ).then(() => {
    const index = Object.fromEntries(
      Array.from(map, ([k, b]) => [k, JSON.parse(fs.readFileSync(file(b), 'utf8'))]),
    )
    fs.writeFileSync(
      path.resolve(__dirname, '../data/sweeps.json'),
      JSON.stringify({ fingerprint, scanHash, index }) + '\n',
    )
    console.log('Complete', Object.keys(index).length)
  })
} else {
  parentPort.on('message', (b) => {
    if (!b) return parentPort.close()
    const result = model.compact(
      model.calculate({ b, subs: ships.SUBS, scope: 'all', ping: 2, tail: false }),
    )
    fs.writeFileSync(file(b) + '.tmp', JSON.stringify(result))
    fs.renameSync(file(b) + '.tmp', file(b))
    parentPort.postMessage(true)
  })
}
