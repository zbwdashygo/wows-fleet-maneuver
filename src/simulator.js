// All positions and times in this file are World of Warships minimap units.
// Stylized in-game incoming tracks and a single shared player command.
const Engine = (() => {
  const K = 2.685,
    DEG = Math.PI / 180,
    INF = 1e5
  const clamp = (x, l, h) => Math.min(h, Math.max(l, x))
  function preLimit(o, d = o.dist * 1000) {
    // Keep the entire pre-Ping snapshot outside the player's collision capsule.
    return Math.max(
      0,
      Math.floor(
        (2 * (d - 1.5 * o.b.length - 10)) / (K * (o.s.speed * (o.boost || 1) + o.b.speed * o.power)),
      ) / 2,
    )
  }
  function setup(o, v = {}) {
    const b = o.b,
      s = o.s,
      d = clamp(o.dist + (v.d || 0), 0.55, s.range) * 1000
    const angle = (o.angle + (v.ang || 0)) * DEG
    const speed = b.speed * o.power * K,
      lane = s.speed * K * (o.boost || 1)
    const origin = {
      x: d * Math.cos(angle),
      y: d * Math.sin(angle),
      h: angle + Math.PI,
      half: 1.5 * s.length,
      beam: 1.5 * s.width,
    }
    const pre = clamp(o.pre ?? 7.5, 0, preLimit(o, d))
    const offset = clamp((o.zone || 0) + (v.offset || 0), -0.38, 0.38) * 3 * b.length
    const stop = [0, (s.stop1 + (v.cut || 0)) * 1000, (s.stop2 + (v.cut || 0)) * 1000]
    const range = s.range * 1000,
      view = (o.self === 2 ? clamp(o.view ?? s.detect, 0.1, s.range) : s.detect) * 1000
    const n = o.pattern && o.pattern !== 'solo' ? s.bow : 1
    const cone = s.searchAngle.map((a) => (a === 90 ? 0 : Math.cos(a * DEG)))
    const common = {
      o,
      b,
      s,
      d,
      angle,
      speed,
      lane,
      cone,
      gate: 0,
      stop,
      view,
      origin,
      range,
      pre,
      half: 1.5 * b.length,
      beam: 1.5 * b.width,
      offset,
      helm: b.rudder * 0.5 * (o.mod || 1) * (v.rud || 1),
      coast: 22 * (v.coast || 1),
      duration: b.dcp * (o.duration || 1),
      v,
      shared: n > 1,
    }
    const members = Array.from({ length: n }, (_, i) => {
      const rel = n === 1 ? 0.5 : i / (n - 1),
        split = Math.ceil(n / 2),
        j = i % split
      let lag = i * 0.42,
        delta = (rel - 0.5) * 2
      switch (o.pattern) {
        case 'split':
          lag = (i < split ? 0 : 6) + j * 0.55
          delta = (i < split ? -1 : 1) * 2 + (j - (split - 1) / 2) * 0.6
          break
        case 'fan':
          lag = i * 0.32
          delta = (rel - 0.5) * 16
          break
        case 'ripple':
          lag = i * 1.45
          delta = (i % 2 ? 1 : -1) * 1.6
          break
        case 'free':
          delta = o.directions?.[i] ?? 0
          break
      }
      const launch = lag - pre
      const dx = speed * launch + offset - origin.x,
        dy = -origin.y
      const base = Math.atan2(dy, dx + speed * forecast(dx, dy, speed, 0, lane))
      return {
        ...common,
        launch,
        base,
        delta,
        initial: base + delta * DEG,
        limit: launch + range / lane,
      }
    })
    // Sample game icon directions once. The only filter is whether the icon
    // finishes turning before it loses guidance in a straight, no-R replay.
    if (o.pattern === 'free' && !o.directions) {
      let seed = (o.seed ?? 247) >>> 0
      const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 4294967296
      }
      for (const cc of members) {
        for (let k = 0; k <= 48; k++) {
          cc.delta = k === 48 ? 0 : Math.round((rand() * 2 - 1) * 180)
          cc.initial = cc.base + cc.delta * DEG
          const sample = run(cc, idle, false, 0.05)
          if (sample.alignedAt < INF && !sample.out) break
        }
      }
      o = { ...o, directions: members.map((m) => m.delta) }
      for (const m of members) m.o = o
    }
    const gate = o.self ? Math.min(...members.map((m) => run(m, idle, false, 0.05).seen)) : 0
    for (const m of members) m.gate = Math.min(INF, gate + (v.lag || 0))
    return n === 1 ? members[0] : { ...members[0], members }
  }
  // A lead indicator for a target that continues in its present in-game state.
  // It is an idealized, instantly redrawn grey line. No server steering data.
  function forecast(dx, dy, vx, vy, lane) {
    const a = lane * lane - vx * vx - vy * vy,
      k = dx * vx + dy * vy
    return (Math.sqrt(Math.max(0, k * k + a * (dx * dx + dy * dy))) + k) / Math.max(0.001, a)
  }
  const idle = { t: INF, dir: 0, brake: false, r: INF }
  function runWave(c, p, trace, dt) {
    const members = c.members.map((cc) => run(cc, p, trace, dt))
    let worst = members[0],
      longest = worst,
      hits = 0,
      affected = 0,
      reguided = 0
    let hit = INF,
      lit = INF,
      drop = 0,
      free = 0,
      atR = INF,
      lastGuide = 0,
      tail = 0
    for (const item of members) {
      if (item.hit !== INF) hits++
      if (item.affected) {
        affected++
        atR = Math.min(atR, item.atR)
      }
      if (item.retag) reguided++
      if (item.gap < worst.gap) worst = item
      if (trace && item.frames.length > longest.frames.length) longest = item
      hit = Math.min(hit, item.hit)
      lit = Math.min(lit, item.lit)
      drop = Math.max(drop, item.drop)
      free = Math.max(free, item.free)
      lastGuide = Math.max(lastGuide, item.lastGuide)
      tail = Math.max(tail, Math.min(item.hit, item.near))
    }
    return {
      gap: worst.gap,
      near: Math.min(worst.near, worst.hit),
      tail,
      hit,
      hits,
      lit,
      drop,
      free,
      used: affected > 0,
      affected,
      atR: affected ? atR : null,
      lastGuide,
      reguided,
      retag: reguided > 0,
      out: members.every((m) => m.out),
      frames: longest.frames,
      dt,
      members: trace ? members : null,
    }
  }
  function run(c, p = idle, trace = false, dt = 0.2) {
    if (c.members) return runWave(c, p, trace, dt)
    const { o, b, s, lane, offset, stop, gate, origin, launch, initial, range } = c
    const turn = p.t + gate,
      r = p.r + gate,
      end = r + c.duration,
      half = c.half,
      beam = c.beam
    let x = 0,
      y = 0,
      h = 0,
      speed = c.speed,
      vx = speed,
      vy = 0
    let heading = initial,
      ux = Math.cos(heading),
      uy = Math.sin(heading),
      spin = 0
    let qx = origin.x + ux * lane * Math.max(0, -launch),
      qy = origin.y + uy * lane * Math.max(0, -launch)
    let aftSeen = false
    let mark = o.ping,
      expiry = mark === 1 ? s.ping1 : s.ping2,
      next = o.repeat === 2 ? s.pingReload : INF
    let used = false,
      affected = false,
      retag = false,
      frozen = false,
      drop = INF,
      free = INF,
      lit = INF,
      seen = INF,
      hit = INF,
      alignedAt = INF
    let best = INF,
      near = 0,
      frames = trace ? [] : null,
      atR = null,
      rt = 0,
      lastGuide = 0
    const full = Math.ceil(c.limit / dt - 1e-8)
    let out = false
    for (let i = 0; i <= full; i++) {
      const t = i === full ? c.limit : i * dt,
        active = t + 1e-7 >= launch
      const ca = Math.cos(h),
        sa = Math.sin(h),
        dx = qx - x,
        dy = qy - y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (active && hit === INF && lit === INF && dist <= s.detect * 1000) lit = t
      if (active && hit === INF && seen === INF && dist <= c.view) seen = t
      const along = Math.max(0, Math.abs(dx * ca + dy * sa) - (half - beam)),
        side = dy * ca - dx * sa
      const gap = active ? Math.sqrt(along * along + side * side) - beam : INF
      if (gap < best) {
        best = gap
        near = t
      }
      if (gap <= 0 && hit === INF) hit = t
      if (t + 1e-7 >= expiry) mark = 0
      if (c.second && !aftSeen && t >= c.second) {
        aftSeen = true
        if (t >= rt) {
          mark = mark || 1
          expiry = Math.max(expiry, t + s.ping1)
        }
      }
      if (t + 1e-7 >= next && t + 1e-7 >= rt) {
        mark = mark ? 2 : 1
        expiry = t + (mark === 2 ? s.ping2 : s.ping1)
        next = o.repeat === 2 ? t + s.pingReload : INF
      }
      if (active && !frozen && mark && dist <= stop[mark]) {
        frozen = true
        drop = t
      }
      if (active && !mark && dist <= stop[1]) frozen = true
      const mx = offset * ca - dx,
        my = offset * sa - dy
      const cone = c.cone[mark - 1] || 0
      const canSee =
        active && mx * ux + my * uy >= (cone ? cone * Math.sqrt(mx * mx + my * my) : 0) - 1e-7
      if (!used && t + 1e-7 >= r && mark && hit === INF) {
        affected = canSee && !frozen
        used = true
        atR = dist
        mark = 0
        rt = end
        next = o.repeat ? Math.max(end, s.pingReload) : INF
      }
      const guide = canSee && !!mark && !frozen
      if (guide) {
        lastGuide = t
        free = INF
        if (affected && hit === INF) retag = true
      } else if (active && free === INF) free = t
      if (trace && t <= hit) {
        const traveled = i === full ? range : clamp((t - launch) * lane, 0, range)
        frames.push({
          t,
          x,
          y,
          h,
          speed: speed / K,
          qx,
          qy,
          dist,
          gap,
          guide,
          mark,
          active,
          traveled,
          remain: range - traveled,
          frozen,
          heading,
          protected: used && t < end,
          lit: t >= lit,
        })
      }
      if (i === full) {
        out = hit === INF
        break
      }
      if (
        t > near + 2.4 &&
        active &&
        !guide &&
        (frozen || (!mark && next === INF)) &&
        gap > 0 &&
        t > launch + 2.4
      )
        break
      if (hit !== INF && t > hit + 3) break
      const step = Math.min(dt, c.limit - t)
      const motion = clamp(t + step - launch, 0, step)
      if (guide && hit === INF) {
        const fx = x + offset * ca - qx,
          fy = y + offset * sa - qy
        const eta = forecast(fx, fy, vx, vy, lane)
        const ax = fx + vx * eta,
          ay = fy + vy * eta
        const delta = Math.atan2(ux * ay - uy * ax, ux * ax + uy * ay)
        // Interpret ShipBuilder game values in degrees per second and per second squared.
        const cap = s.maxTurningSpeed[mark - 1] * DEG
        const accel = s.turningAcceleration[mark - 1] * DEG
        const before = Math.min(spin, cap)
        spin = Math.min(cap, before + accel * motion)
        const budget = (spin + before) * motion * 0.5
        if (Math.abs(delta) <= budget + 1e-9) {
          if (alignedAt === INF) alignedAt = t + (Math.abs(delta) < 1e-9 ? 0 : motion)
          heading += delta
          spin = Math.min(spin, Math.abs(delta) / motion)
        } else heading += Math.sign(delta) * budget
        ux = Math.cos(heading)
        uy = Math.sin(heading)
      } else spin = 0
      qx += ux * lane * motion
      qy += uy * lane * motion
      if (t + 0.5 * step >= Math.min(turn, p.gearAt ?? INF)) {
        const rud = clamp((t + 0.5 * step - turn) / c.helm, 0, Math.abs(p.dir)) * Math.sign(p.dir)
        const gear = t + 0.5 * step >= (p.gearAt ?? INF) ? p.gear : 4
        const target = gear * 0.25 * c.speed * (1 - 0.25 * Math.abs(rud))
        const nextSpeed =
          speed +
          (target - speed) * Math.min(1, step / (gear === 4 ? 8 : gear < 0 ? 16 : 22)) -
          (gear === 0 ? 0.022 * step * speed * Math.abs(rud) : 0)
        const mid = (speed + nextSpeed) / 2
        const dh = (rud * step * mid) / b.radius / Math.max(1, mid / (b.speed * K * 0.75))
        x += Math.cos(h + 0.5 * dh) * mid * step
        y += Math.sin(h + 0.5 * dh) * mid * step
        h += dh
        speed = nextSpeed
        vx = speed * Math.cos(h)
        vy = speed * Math.sin(h)
      } else x += speed * step
    }
    return {
      gap: best,
      near,
      hit,
      hits: +(hit !== INF),
      affected: +affected,
      drop,
      free,
      lit,
      seen,
      retag,
      used,
      atR,
      lastGuide,
      out,
      frames,
      dt,
      launch,
      initial,
      alignedAt,
      delta: c.delta,
    }
  }
  return { K, forecast, INF, setup, run }
})()

const Fleet = (() => {
  const E = Engine,
    I = E.INF,
    idle = { dir: 0, t: I, gear: 4, gearAt: I, r: I }
  function tailMeta(s) {
    const v = s.ss * E.K * 0.75,
      arc = (Math.PI * s.sr) / v,
      turn = arc + s.st / 4
    return { arc, turn, start: (s.bow - 1) * 0.42, end: (s.bow - 1) * 0.42 + turn }
  }
  function scene(o, shift, age, sign) {
    const { s, b } = o,
      dist = Math.min(s.range, s.pingRange, o.dist + shift)
    const tail = o.tail && s.aft
    const c = E.setup({
      ...o,
      dist,
      pre: age,
      seed: 247,
      power: 1,
      pattern: tail ? 'pack' : 'split',
      repeat: 1,
      self: 0,
    })
    if (!tail) return c
    const k = tailMeta(s),
      second = k.end - c.pre
    // Stylised defensive stress test. The other wave is not available until the icon has turned around.
    const theta = c.angle + Math.PI,
      origin = {
        ...c.origin,
        x: c.origin.x - sign * 2 * s.sr * Math.sin(theta),
        y: c.origin.y + sign * 2 * s.sr * Math.cos(theta),
        h: theta + Math.PI,
      }
    const prev = c.members[0]
    c.second = second
    for (const m of c.members) m.second = second
    for (let j = 0; j < s.aft; j++) {
      const launch = second + j * 0.42,
        dx = c.speed * launch - origin.x,
        dy = -origin.y
      const base = Math.atan2(dy, dx + c.speed * E.forecast(dx, dy, c.speed, 0, c.lane))
      const initial = base + (((j + 0.5) / s.aft - 0.5) * 2 * Math.PI) / 180
      c.members.push({
        ...prev,
        origin,
        launch,
        base,
        initial,
        limit: launch + c.range / c.lane,
        second,
      })
    }
    return c
  }
  function make(o, detailed) {
    const c = scene(o, 0, 7.5, 1),
      a = [c, scene(o, -0.5, 1, -1), scene(o, 0.5, 12, 1)]
    const n = c.members.length
    // WoWS desktop game simulation: reuse the one player icon's path for all scoring samples.
    // Full replay and non-standard scenarios still use Engine.run. No changes to grids or ranking.
    function sharedScores(o, c, n) {
      if (
        c.offset ||
        c.gate ||
        c.o.repeat !== 1 ||
        !c.members ||
        c.cone[0] ||
        c.cone[1] ||
        o.s.bow !== +o.s.bow ||
        c.members.some((m) => m.limit <= 0)
      )
        return null
      const s = o.s,
        b = o.b,
        D = Math.PI / 180,
        I = 1e5
      const radius = b.radius,
        helm = c.helm,
        vs = c.speed,
        lane = c.lane,
        half = c.half,
        beam = c.beam,
        stop1 = c.stop[1],
        stop2 = c.stop[2]
      const cap1 = s.maxTurningSpeed[0] * D,
        cap2 = s.maxTurningSpeed[1] * D,
        acc1 = s.turningAcceleration[0] * D,
        acc2 = s.turningAcceleration[1] * D
      const duration = c.duration,
        ping1 = s.ping1,
        ping2 = s.ping2,
        ping = o.ping,
        reload = s.pingReload
      let limit = 0,
        dt0 = 0,
        path = new Float64Array(8),
        cache = new Map(),
        prepared = new WeakMap()
      const countBow = s.bow
      function step(arr, j, p, t, d) {
        let x = arr[j - 8],
          y = arr[j - 7],
          ca = arr[j - 6],
          sa = arr[j - 5]
        let vx = arr[j - 4],
          vy = arr[j - 3],
          speed = arr[j - 2],
          h = arr[j - 1]
        if (t + 0.5 * d >= Math.min(p.t, p.gearAt)) {
          const rud =
            Math.min(Math.abs(p.dir), Math.max(0, (t + 0.5 * d - p.t) / helm)) * Math.sign(p.dir)
          const gear = t + 0.5 * d >= p.gearAt ? p.gear : 4
          const target = gear * 0.25 * vs * (1 - 0.25 * Math.abs(rud))
          const next =
            speed +
            (target - speed) * Math.min(1, d / (gear === 4 ? 8 : gear < 0 ? 16 : 22)) -
            (gear === 0 ? 0.022 * d * speed * Math.abs(rud) : 0)
          const mid = (speed + next) / 2,
            dh = (rud * d * mid) / radius / Math.max(1, mid / (b.speed * 2.685 * 0.75))
          x += Math.cos(h + 0.5 * dh) * mid * d
          y += Math.sin(h + 0.5 * dh) * mid * d
          h += dh
          speed = next
          ca = Math.cos(h)
          sa = Math.sin(h)
          vx = speed * ca
          vy = speed * sa
        } else x += speed * d
        arr[j] = x
        arr[j + 1] = y
        arr[j + 2] = ca
        arr[j + 3] = sa
        arr[j + 4] = vx
        arr[j + 5] = vy
        arr[j + 6] = speed
        arr[j + 7] = h
      }
      function player(p, dt) {
        const key = [p.t, p.dir, p.gear, p.gearAt].join('/')
        let a = cache.get(key)
        if (a) return a
        const stop = 8 * (limit + 1)
        a = new Float64Array(stop)
        a[2] = 1
        a[4] = a[6] = vs
        for (let j = 8; j < stop; j += 8) step(a, j, p, (j / 8 - 1) * dt, dt)
        cache.set(key, a)
        return a
      }
      function prep(cs, dt) {
        let v = prepared.get(cs)
        if (v) return v
        const rows = [],
          unique = new Map()
        for (const z of cs) {
          const k = z.d + '/' + z.pre
          let row = unique.get(k)
          if (!row) {
            row = { count: 0, front: [], aft: [] }
            unique.set(k, row)
            rows.push(row)
          }
          row.count++
          for (let t = 0; t < n; t++) {
            if (row.count > 1 && t < countBow) continue
            const m = z.members[t]
            const full = Math.ceil(m.limit / dt - 1e-8)
            limit = Math.max(limit, full)
            const ux = Math.cos(m.initial),
              uy = Math.sin(m.initial),
              tr = Math.max(0, -m.launch)
            const q = {
              limit: m.limit,
              full,
              second: m.second || 0,
              launch: m.launch,
              heading: m.initial,
              ux,
              uy,
              qx: m.origin.x + ux * lane * tr,
              qy: m.origin.y + uy * lane * tr,
            }
            if (t < countBow) row.front.push(q)
            else row.aft.push(q)
          }
        }
        prepared.set(cs, rows)
        return rows
      }
      function hit(m, p, dt, a) {
        let ux = m.ux,
          uy = m.uy,
          qx = m.qx,
          qy = m.qy,
          heading = m.heading,
          spin = 0
        const full = m.full,
          launch = m.launch,
          r = p.r,
          end = r + duration
        let second = m.second || I,
          mark = ping,
          expiry = ping === 1 ? ping1 : ping2,
          next = I
        let used = false,
          frozen = false,
          best = I,
          near = 0,
          rt = 0
        for (let i = 0; i <= full; i++) {
          const last = i === full,
            t = last ? m.limit : i * dt,
            active = t + 1e-7 >= launch
          let j = i << 3
          if (last) {
            // The final minimap sample may straddle the last uniform time step.
            const d = Math.min(dt, m.limit - (i - 1) * dt)
            for (let k = 0; k < 8; k++) path[k] = a[j - 8 + k]
            step(path, 8, p, (i - 1) * dt, d)
            j = 8
          }
          const buf = last ? path : a
          const dx = qx - buf[j],
            dy = qy - buf[j + 1]
          if (active) {
            const ca = buf[j + 2],
              sa = buf[j + 3],
              along = Math.max(0, Math.abs(dx * ca + dy * sa) - (half - beam)),
              side = dy * ca - dx * sa
            const gap = Math.sqrt(along * along + side * side) - beam
            if (gap <= 0) return 1
            if (gap < best) {
              best = gap
              near = t
            }
          }
          if (last) return 0
          if (t + 1e-7 >= expiry) mark = 0
          if (t >= second) {
            second = I
            if (t >= rt) {
              mark = mark || 1
              expiry = Math.max(expiry, t + ping1)
            }
          }
          if (t + 1e-7 >= next && t + 1e-7 >= rt) {
            mark = mark ? 2 : 1
            expiry = t + (mark === 2 ? ping2 : ping1)
            next = I
          }
          if (active && !frozen && Math.sqrt(dx * dx + dy * dy) <= (mark === 2 ? stop2 : stop1))
            frozen = true
          if (!used && t + 1e-7 >= r && mark) {
            used = true
            mark = 0
            rt = end
            next = Math.max(end, reload)
          }
          const guide = active && mark && !frozen && -dx * ux - dy * uy >= -1e-7
          if (
            t > near + 2.4 &&
            active &&
            !guide &&
            (frozen || (!mark && next === I)) &&
            t > launch + 2.4
          )
            return 0
          const stepT = Math.min(dt, m.limit - t)
          const motion = Math.min(stepT, Math.max(0, t + stepT - launch))
          if (guide) {
            const fx = buf[j] - qx,
              fy = buf[j + 1] - qy,
              vx = buf[j + 4],
              vy = buf[j + 5]
            const aa = lane * lane - vx * vx - vy * vy,
              k = fx * vx + fy * vy
            const eta =
              (Math.sqrt(Math.max(0, k * k + aa * (fx * fx + fy * fy))) + k) / Math.max(0.001, aa)
            const ax = fx + vx * eta,
              ay = fy + vy * eta,
              delta = Math.atan2(ux * ay - uy * ax, ux * ax + uy * ay)
            const cap = mark === 1 ? cap1 : cap2,
              acc = mark === 1 ? acc1 : acc2
            const before = Math.min(spin, cap)
            spin = Math.min(cap, before + acc * motion)
            const budget = (spin + before) * motion * 0.5
            if (Math.abs(delta) <= budget + 1e-9) {
              heading += delta
              spin = Math.min(spin, Math.abs(delta) / motion)
            } else heading += Math.sign(delta) * budget
            ux = Math.cos(heading)
            uy = Math.sin(heading)
          } else spin = 0
          qx += ux * lane * motion
          qy += uy * lane * motion
        }
        return 0
      }
      path = new Float64Array(16)
      return function (p, cs, dt) {
        if (dt !== dt0) {
          cache.clear()
          prepared = new WeakMap()
          dt0 = dt
          limit = 0
        }
        const rows = prep(cs, dt),
          a = player(p, dt)
        let max = 0,
          sum = 0,
          zero = 0,
          late = 0
        for (let j = 0; j < rows.length; j++) {
          const { front, aft, count } = rows[j]
          let h = 0
          for (let i = 0; i < front.length; i++) h += hit(front[i], p, dt, a)
          for (let k = 0; k < count; k++) {
            let n0 = h
            for (let i = k * (n - countBow); i < (k + 1) * (n - countBow); i++)
              n0 += hit(aft[i], p, dt, a)
            late += n0 - h
            max = Math.max(max, n0)
            sum += n0
            zero += +(n0 === 0)
          }
        }
        return { p, sum, max, zero, late, avg: sum / cs.length }
      }
    }

    const cached = sharedScores(o, c, n)
    function test(p, cs, dt) {
      if (cached) return cached(p, cs, dt)
      let sum = 0,
        max = 0,
        zero = 0,
        late = 0
      for (const z of cs) {
        let h = 0
        for (let i = 0; i < n; i++)
          if (E.run(z.members[i], p, false, dt).hits) {
            h++
            if (i >= o.s.bow) late++
          }
        sum += h
        max = Math.max(max, h)
        zero += +(h === 0)
      }
      return { p, sum, max, zero, late, avg: sum / cs.length }
    }
    // Let the time sweep compare fixed commands on the same game samples.
    if (detailed === 'score') return test
    const key = (v) =>
      v.sum * 1e6 +
      v.max * 1e4 -
      v.zero * 5 +
      (v.p.r < I ? 2 : 0) +
      (4 - v.p.gear) * 0.11 +
      Math.abs(v.p.dir) * 0.025 +
      Math.min(50, v.p.t) * 0.0001
    const rank = (a, b) => key(a) - key(b)
    const eta = Math.max(
      0,
      Math.min(52, Math.round((c.d - 1800) / (c.lane + c.speed * Math.cos(c.angle)) - 5)),
    )
    let arr = [],
      seen = new Set()
    function pick(dir, t, gear, gearAt, r) {
      const p = { dir, t: dir ? t : I, gear, gearAt: gear === 4 ? I : gearAt, r }
      const tag = Object.values(p).join('/')
      if (!seen.has(tag)) {
        seen.add(tag)
        arr.push(p)
      }
    }
    for (let dr of [-1, 1])
      for (let t of [0, Math.round(0.46 * eta)]) {
        for (let g of [4, 0]) {
          for (let r of [I, 0, Math.max(1, eta - Math.round(o.b.dcp * 0.55)), eta + 2])
            pick(dr, t, g, 0, r)
        }
      }
    for (let d of [-0.5, 0.5, 0]) for (let r of [I, Math.max(0, eta - 4)]) pick(d, 0, d ? 2 : 0, 0, r)
    let pre = arr.map((p) => test(p, a, 0.32)).sort(rank)
    let keep = pre
      .filter((z) => z.p.r === I)
      .slice(0, 2)
      .concat(pre.filter((z) => z.p.r < I).slice(0, 2))
    if (detailed) {
      arr = []
      for (let { p } of keep) {
        for (let gear = -1; gear <= 4; gear++)
          for (let when of [0, Math.max(1, Math.round(eta * 0.4)), Math.max(1, Math.round(eta * 0.8))])
            pick(p.dir, p.t, gear, when, p.r)
        for (let dir of [-1, -0.5, 0, 0.5, 1])
          for (let t of [0, 2, Math.round(0.25 * eta), Math.round(0.75 * eta), eta])
            pick(dir, t, p.gear, p.gearAt, p.r)
        if (p.r < I)
          for (let r = 0; r <= Math.min(54, eta + 9); r += 2) pick(p.dir, p.t, p.gear, p.gearAt, r)
      }
      let g = [
        ...a,
        scene(o, 0.2, 0, -1),
        scene(o, -0.3, 11, -1),
        scene(o, 0.4, 6, 1),
        scene(o, -0.4, 4, 1),
      ]
      let all = pre
        .map((v) => v.p)
        .concat(arr)
        .map((p) => test(p, g, 0.2))
        .sort(rank)
      arr = []
      for (const { p } of [
        ...all.filter((x) => x.p.r === I).slice(0, 3),
        ...all.filter((x) => x.p.r < I).slice(0, 4),
      ]) {
        for (const dt of [-4, -2, -1, 0, 1, 2, 4])
          for (const dr of p.r < I ? [-3, 0, 3] : [0])
            pick(p.dir, Math.max(0, p.t + dt), p.gear, p.gearAt, Math.max(0, p.r + dr))
      }
      all.push(...arr.map((p) => test(p, g, 0.2)))
      all.sort(rank)
      keep = all
        .filter((z) => z.p.r === I)
        .slice(0, 5)
        .concat(all.filter((z) => z.p.r < I).slice(0, 6))
      const dense = []
      for (let i = -5; i <= 5; i++)
        for (let j = 0; j < 13; j++) dense.push(scene(o, i * 0.1, j, (i + j) % 2 === 0 ? 1 : -1))
      // Both turn directions at each point for tail scenarios.
      if (o.tail && o.s.aft)
        for (let i = -5; i <= 5; i++)
          for (let j = 0; j < 13; j++) dense.push(scene(o, i * 0.1, j, (i + j) % 2 === 0 ? -1 : 1))
      const fin = [idle, ...keep.map((v) => v.p)].map((p) => test(p, dense, 0.125)).sort(rank)
      keep = fin
        .filter((z) => z.p.r === I)
        .slice(0, 2)
        .concat(fin.filter((z) => z.p.r < I).slice(0, 2))
      return score(keep, dense, 0.05)
    }
    return score(keep, a, 0.16)
    function score(keep, sc, dt) {
      const base = test(idle, sc, dt),
        all = [base, ...keep.map((v) => test(v.p, sc, dt))].sort(rank)
      let no = all.find((v) => v.p.r === I),
        yes = all[0]
      if (no.sum >= base.sum) no = base
      if (yes.sum >= no.sum) yes = no
      return { yes, no, base, n, count: sc.length, eta, second: c.second }
    }
  }
  function info(o, p) {
    const c = scene(o, 0, 7.5, 1)
    const z = E.run(c, p, true, 0.05)
    const frames = z.frames
      .filter((_, i) => i % 5 === 0)
      .map((q) => [q.t, q.speed, q.x, q.y, q.h].map((n) => +n.toFixed(3)))
    return { hits: z.hits, frames }
  }
  return { make, info, tailMeta, scene }
})()

if (typeof module !== 'undefined' && module.exports) module.exports = Fleet
