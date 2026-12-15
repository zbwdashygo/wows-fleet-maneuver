const crypto = require('node:crypto')
const fs = require('node:fs')

// Names and line endings can change without affecting the game simulation.
module.exports = function fingerprint({ BBS, SUBS }) {
  const model = fs.readFileSync(require.resolve('../src/simulator.js'), 'utf8').replaceAll('\r\n', '\n')
  const inputs = JSON.stringify([...BBS, ...SUBS], (key, x) =>
    ['name', 'en', 'py', 'cn', 'nation'].includes(key) ? undefined : x,
  )
  return crypto.createHash('sha256').update(model).update('\0').update(inputs).digest('hex')
}
