// Isolated WoWS time comparisons. Each plotted series varies just one input.
const Sweep = (() => {
  const model = typeof Fleet === 'undefined' ? require('./simulator.js') : Fleet
  const never = 100000,
    times = Array.from({ length: 25 }, (_, i) => i)
  const idle = { dir: 0, t: never, gear: 4, gearAt: never, r: never }
  function groups(q) {
    const all = []
    for (const s of q.subs) {
      if (q.tail && !s.aft) continue
      for (const dist of q.scope === 'all' ? [4, 6, 9] : [q.dist]) {
        if (dist > Math.min(s.pingRange, s.range)) continue
        for (const angle of q.scope === 'all' ? [40, 90, 140] : [Math.min(q.angle, 360 - q.angle)]) {
          all.push({ b: q.b, s, dist, angle, ping: q.ping, tail: q.tail })
        }
      }
    }
    return all
  }
  function samples(o, scope) {
    const result = []
    const push = (d, t, k) => {
      result.push(model.scene(o, d, t, k))
      if (o.tail) result.push(model.scene(o, d, t, -k))
    }
    if (scope === 'all') {
      push(0, 7.5, 1)
      push(-0.5, 1, -1)
      push(0.5, 12, 1)
    } else {
      for (let i = -5; i <= 5; i += scope === 'single' ? 1 : 5)
        for (let j = 0; j <= 12; j += scope === 'single' ? 1 : 3)
          push(i * 0.1, j, (i + j) % 2 === 0 ? 1 : -1)
    }
    return result
  }
  // Use a coarse pilot for setup selection. Then re-evaluate every second on the full set.
  function pilot(q, items, lane) {
    const candidates = []
    for (const sign of [1, -1])
      for (const use of [true, false]) {
        if (lane != null && lane !== (sign === 1 ? 0 : 2) + (use ? 0 : 1)) continue
        const list = []
        for (const r of use ? [0, 6, 12, 18, 24] : [never])
          for (const [frac, gear] of [
            [1, 4],
            [0.5, 4],
            [1, 2],
            [1, 0],
          ]) {
            for (const t of [0, 6, 12, 18, 24])
              list.push({ p: { dir: sign * frac, gear, gearAt: gear === 4 ? never : 0, r, t }, sum: 0 })
          }
        candidates.push(list)
      }
    for (const o of items) {
      const test = model.make(o, 'score')
      const cs =
        q.scope === 'all'
          ? [model.scene(o, 0, 7.5, 1)]
          : samples(o, q.scope === 'single' ? 'group' : 'all')
      for (const list of candidates) for (const x of list) x.sum += test(x.p, cs, 0.32).sum
    }
    return candidates.map(
      (list) =>
        list.sort((a, b) => a.sum - b.sum || b.p.gear - a.p.gear || a.p.t - b.p.t || a.p.r - b.p.r)[0]
          .p,
    )
  }
  function calculate(q, notify = () => {}, lane) {
    const items = groups(q)
    if (!items.length) throw Error('当前组合没有可用样本')
    const plans = pilot(q, items, lane)
    notify(0.25)
    const dt = q.scope === 'single' ? 0.05 : q.scope === 'all' ? 0.2 : 0.125
    const curves = plans.map(() => times.map(() => 0)),
      rows = []
    let count = 0,
      base = 0
    for (const [i, o] of items.entries()) {
      const test = model.make(o, 'score'),
        cs = samples(o, q.scope)
      const straight = test(idle, cs, dt).sum
      count += cs.length
      base += straight
      const sums = plans.map((p, k) =>
        times.map((t) => {
          const sum = test({ ...p, t }, cs, dt).sum
          curves[k][t] += sum
          if (items.length === 1 && t % 4 === 0)
            notify(0.25 + (0.75 * (k * 25 + t + 1)) / (25 * plans.length))
          return sum
        }),
      )
      rows.push({ id: o.s.id, angle: o.angle, dist: o.dist, straight, sums, n: cs.length })
      if (i % 10 === 0) notify(0.25 + 0.75 * ((i + 1) / items.length))
    }
    return { plans, curves, rows, count, base }
  }
  function combine(parts) {
    const first = parts[0]
    if (parts.length !== 4 || parts.some((p) => p.base !== first.base || p.count !== first.count))
      throw Error('Inconsistent game samples')
    return compact({
      ...first,
      plans: parts.flatMap((p) => p.plans),
      curves: parts.flatMap((p) => p.curves),
      rows: first.rows.map((row, i) => ({ ...row, sums: parts.map((p) => p.rows[i].sums[0]) })),
    })
  }
  function best(r, mode) {
    if (r.summary) return r.summary[mode]
    const allowed = mode === 'no' ? [1, 3] : [1, 3, 0, 2]
    let sum = Infinity,
      k = -1,
      t = 0
    for (const i of allowed)
      for (const j of times) {
        const v = r.curves[i][j]
        if (v < sum) {
          sum = v
          k = i
          t = j
        }
      }
    let lo = t,
      hi = t
    const near = (j) => r.curves[k][j] - sum <= r.count * 0.25 && r.curves[k][j] < r.base
    while (lo > 0 && near(lo - 1)) lo--
    while (hi < 24 && near(hi + 1)) hi++
    const improved = r.rows.filter((row) => row.sums[k][t] < row.straight).length
    const worse = r.rows.filter((row) => row.sums[k][t] > row.straight).length
    const tied = allowed.some(
      (i) =>
        Math.sign(r.plans[i].dir) !== Math.sign(r.plans[k].dir) && Math.min(...r.curves[i]) === sum,
    )
    return {
      k,
      t,
      sum,
      lo,
      hi,
      improved,
      worse,
      tied,
      none: sum >= r.base,
      unstable: hi === lo || worse > r.rows.length * 0.25,
    }
  }
  function compact(r) {
    const yes = best(r, 'yes'),
      no = best(r, 'no')
    const breakdown = {}
    for (const row of r.rows) {
      const d = (breakdown[row.id] ??= [0, 0, 0, 0])
      d[0] += row.n
      d[1] += row.straight
      d[2] += row.sums[yes.k][yes.t]
      d[3] += row.sums[no.k][no.t]
    }
    return {
      plans: r.plans,
      curves: r.curves,
      count: r.count,
      base: r.base,
      total: r.rows.length,
      summary: { yes, no },
      breakdown,
    }
  }
  const shipKey = (b) => [b.length, b.width, b.speed, b.radius, b.rudder, b.dcp].join('/')
  return { times, groups, samples, calculate, best, compact, combine, shipKey }
})()
if (typeof module !== 'undefined' && module.exports) module.exports = Sweep
