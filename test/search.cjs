const fs = require('fs'),
  path = require('path'),
  vm = require('vm'),
  assert = require('assert/strict')
const { BBS, SUBS } = require('../.cache/ships.json')
const src = fs
    .readFileSync(path.join(__dirname, '../src/search.js'), 'utf8')
    .replace('"__READINGS__"', () => JSON.stringify(require('../data/pinyin.json'))),
  box = { window: {} }
vm.runInNewContext(src, box)
const api = box.window.ShipSearch
const pinyin = require('../data/pinyin.json')
const fails = []
const tStart = performance.now()
api.warm(BBS)
api.warm(SUBS)
const warm = performance.now() - tStart
let n = 0
for (const list of [BBS, SUBS]) {
  for (const item of list) {
    const terms = [item.id, item.name, item.en || item.cn, item.py, ...pinyin[item.id]].filter(Boolean)
    for (const q of terms) {
      const found = api.find(list, q)
      if (!found.includes(item)) fails.push([item.id, item.name, 'not found', q])
      if (q === item.id && found[0] !== item) fails.push([item.id, item.name, 'id first', q])
      n++
    }
    if (!api.find(list, api.nation(item) + ' ' + item.tier + '级').includes(item))
      fails.push([item.id, item.name, 'filter', api.nation(item) + ' ' + item.tier + '级'])
  }
}
console.log('Total queries', n, 'warm up', warm.toFixed(3), 'ms', 'failures', fails)
let before = JSON.stringify([BBS, SUBS])
const cases = [
  [BBS, '德国 十级 slf', 'PGSB210'],
  [BBS, '美系10级 蒙大拿', 'PASB017'],
  [BBS, '日系10', 'PJSB018'],
  [BBS, 'dà hé', 'PJSB018'],
  [BBS, '俾斯麦', 'PGSB108'],
  [BBS, '蒙大拿', 'PASB017'],
  [BBS, '施里芬', 'PGSB210'],
  [SUBS, 'u 4501', 'PGSS510'],
  [SUBS, 'U-2501', 'PGSS210'],
  [SUBS, 'Ｕ－２５０１', 'PGSS210'],
  [SUBS, 'I56', 'PJSS518'],
  [SUBS, 'I-56 44', 'PJSS720'],
  [SUBS, '猫鲨', 'PASS510'],
  [SUBS, 'gato', 'PASS510'],
  [SUBS, 'K 1', 'PRSS110'],
  [BBS, 'slf', 'PGSB210'],
  [BBS, 'slf 测试', 'PGSB920'],
  [BBS, '苏联', 'PRSB109'],
  [BBS, '北卡', 'PASB012'],
  [BBS, 'Montana', 'PASB017'],
  [BBS, '美系 t10', 'PASB017'],
  [BBS, '德系 X', 'PGSB110'],
  [BBS, 'lvbojue', 'PISB720'],
  [BBS, 'lübójué', 'PISB720'],
  [BBS, 'P G S B 2 1 0', 'PGSB210'],
]
for (let [list, q, id] of cases)
  if (api.find(list, q, 1)[0]?.id !== id) fails.push([q, id, api.find(list, q, 1)[0]?.id])
assert.equal(api.find(BBS, '').length, BBS.length)
assert.equal(api.find(SUBS, '  ').length, SUBS.length)
assert.equal(api.find(SUBS, '测试无匹配12223').length, 0)
assert.equal(api.find(BBS, '施里芬').length, 2)
assert.equal(api.find(BBS, '大和', 0).length, 0)
assert.equal(JSON.stringify([BBS, SUBS]), before)
console.log('Total failures', fails)
assert.equal(fails.length, 0)
let times = []
for (let j = 0; j < 200; j++)
  for (let [list, q, id] of cases) {
    const a = performance.now()
    api.find(list, q)
    times.push(performance.now() - a)
  }
times.sort((x, y) => x - y)
console.log(
  times.length,
  'queries median ms',
  times[Math.floor(times.length * 0.5)].toFixed(4),
  'p95',
  times[Math.floor(times.length * 0.95)].toFixed(4),
)
