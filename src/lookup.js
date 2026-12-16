function installLookup({
  $,
  put,
  escape,
  SUBS,
  byid,
  curves,
  scanKey,
  read,
  save,
  openFind,
  change,
  gear,
  when,
  toast,
}) {
  const palette = ['#5dedc6', '#7cbcff', '#ffb963', '#e79af7']
  const secs = Array.from({ length: 25 }, (_, t) => t)
  const showN = (v) => v.toFixed(2)
  const active = [true, true, true, true]
  const page = { active: true, scope: 'all', render, advanced }
  const cache = new Map()
  let state,
    r,
    tip,
    at,
    worker,
    job = '',
    seq = 0,
    plotSize,
    exportData,
    labels
  const code =
    $('worker').textContent +
    '\nonmessage=({data:{q,lane,parts}})=>{try{if(parts){postMessage({result:Sweep.combine(parts)});return} const row=Sweep.calculate(q,v=>postMessage({v}),lane);postMessage(lane==null?{result:Sweep.compact(row)}:{row})}catch(err){postMessage({error:String(err)})}}'
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  const toggle = (btn, on) => {
    btn.classList.toggle('sel', on)
    btn.setAttribute('aria-pressed', on)
  }
  const qName = () => byid[state.bb].name
  const qShips = () => (page.scope === 'single' ? [byid[state.ss]] : SUBS)
  const limit = (s) => Math.min(s.range, s.pingRange)
  const pooled = () => page.scope !== 'single'
  const axes = () => page.scope !== 'all' && state.angle % 180 === 0
  const dir = (k) => (axes() ? (k < 2 ? '侧切 A' : '侧切 B') : k < 2 ? '内切' : '外切')
  const helm = (k) => dir(k) + (Math.abs(r.plans[k].dir) === 1 ? '满舵' : '半舵')
  const motor = (p) =>
    p.gear === 4 ? '保持全速' : p.gear === 0 ? '立即停船' : '立即切至 ' + gear(p.gear)
  const status = (p) => (p.r < 100000 ? when(p.r) + ' 按 R' : '不按 R')
  const scopeInfo = () =>
    page.scope === 'all' ? '4 / 6 / 9 km · 40° / 90° / 140°' : state.dist + ' km · ' + state.angle + '°'
  const details = () =>
    [
      qName(),
      pooled() ? Object.keys(r.breakdown).length + ' 条潜艇记录' : byid[state.ss].cn,
      scopeInfo(),
      state.ping === 1 ? '单标' : '双标',
      state.tail ? '甩尾后波' : '前管两批',
    ].join(' · ')
  const nav = (on) => {
    page.active = on
    document.body.classList.toggle('fast', on)
    toggle($('simple'), on)
    toggle($('advanced'), !on)
  }
  function cancel() {
    worker?.forEach((w) => w.terminate())
    worker = null
    seq++
    job = ''
  }
  function advanced(x = {}) {
    cancel()
    nav(false)
    if (page.scope !== 'single' && state && !x.ss) {
      const s = [byid[state.ss], ...SUBS].find((s) => (!state.tail || s.aft) && limit(s) >= state.dist)
      if (s) x = { ...x, ss: s.id }
    }
    change(x)
  }
  $('advanced').onclick = () => {
    if (page.active) {
      if (pooled()) toast('高级分析按一艘潜艇和一个方位单独精算')
      advanced()
    }
  }
  $('simple').onclick = () => {
    if (!page.active) {
      page.scope = 'single'
      nav(true)
      change({})
    }
  }
  $('chooseBB').onclick = () => openFind('bb')
  $('chooseSS').onclick = () => openFind('ss')
  $('scope').onclick = (e) => {
    if (!e.target.dataset.scope) return
    page.scope = e.target.dataset.scope
    change(page.scope === 'all' ? { ping: 2, tail: false } : {})
  }
  $('qYes').onclick = () => change({ mode: 'yes' })
  $('qNo').onclick = () => change({ mode: 'no' })
  $('qDist').onchange = (e) => change({ dist: +e.target.value })
  $('qAngle').onchange = (e) => change({ angle: +e.target.value })
  $('qPing').onchange = (e) => change({ ping: +e.target.value })
  $('qTail').onchange = (e) => change({ tail: !!+e.target.value })
  $('detail').onclick = () => {
    if (page.scope === 'single') {
      advanced()
      toast('高级分析会重新优化操作组合，结果可能不同')
      return
    }
    if (page.scope === 'group') {
      openFind('ss')
      return
    }
    page.scope = 'group'
    change({})
  }
  function render(x) {
    state = x
    if (page.scope === 'all' && (x.ping !== 2 || x.tail)) {
      change({ ping: 2, tail: false })
      return
    }
    const b = byid[x.bb],
      s = byid[x.ss]
    put('qTier', '我的战列舰  /  ' + b.tier + ' 级' + (b.extra ? ' · 额外记录' : ''))
    put('qName', b.name)
    put('qSub', s.cn)
    $('chooseBB').title = b.id + ' · ' + b.speed + ' 节'
    $('qextra').hidden = page.scope === 'all'
    $('chooseSS').hidden = pooled()
    for (const el of $('scope').children) toggle(el, el.dataset.scope === page.scope)
    toggle($('qYes'), x.mode === 'yes')
    toggle($('qNo'), x.mode === 'no')
    $('qTail').lastElementChild.disabled = !pooled() && !s.aft
    const distances = new Set()
    for (const sub of qShips()) {
      if (x.tail && !sub.aft) continue
      for (let d = 2; d < limit(sub); d++) distances.add(d)
      distances.add(limit(sub))
    }
    $('qDist').innerHTML = [...distances]
      .sort((a, b) => a - b)
      .map((d) => '<option value="' + d + '">' + d + ' km</option>')
      .join('')
    if (!$('qAngle').children.length)
      for (let a = 0; a < 360; a += 10) $('qAngle').add(new Option(a + '°', a))
    $('qDist').value = x.dist
    $('qAngle').value = x.angle
    $('qPing').value = x.ping
    $('qTail').value = +x.tail
    const key = [
      page.scope,
      b.id,
      pooled() ? '' : s.id,
      page.scope === 'all' ? '' : scopeInfo(),
      x.ping,
      +x.tail,
    ].join('|')
    const shipKey = [b.length, b.width, b.speed, b.radius, b.rudder, b.dcp].join('/')
    if (job === key && worker) return
    cancel()
    const storage = 'lookup.' + scanKey + '.' + key
    const found = (page.scope === 'all' && curves[shipKey]) || cache.get(key) || read(storage, null)
    if (found?.summary && found.curves?.length === 4) {
      display(found)
      return
    }
    r = null
    job = key
    $('qResult').hidden = true
    $('busyScan').hidden = false
    $('retry').hidden = true
    put('busyTitle', b.name + ' · 正在对比 25 个转舵时点')
    put('busyInfo', '本机计算中，可随时切换条件。已算过的组合会在本机缓存。')
    put('qContext', scopeInfo())
    $('scanProgress').value = 0
    const run = seq
    function fail() {
      if (run !== seq) return
      cancel()
      put('busyTitle', '未完成这组推演')
      put('busyInfo', '请重新计算或更换条件。')
      $('retry').hidden = false
    }
    try {
      const lanes = navigator.hardwareConcurrency >= 4 ? 4 : 1
      const parts = [],
        progress = Array(lanes).fill(0)
      worker = []
      for (let i = 0; i < lanes; i++) {
        const w = new Worker(url)
        worker.push(w)
        w.onerror = fail
        w.onmessage = ({ data }) => {
          if (run !== seq) return
          if (data.error) {
            fail()
            return
          }
          if (data.v != null) {
            progress[i] = data.v
            $('scanProgress').value = (100 * progress.reduce((a, b) => a + b, 0)) / lanes
            return
          }
          if (data.row) {
            parts[i] = data.row
            progress[i] = 1
            if (parts.filter(Boolean).length === lanes) w.postMessage({ parts })
            return
          }
          cancel()
          cache.set(key, data.result)
          if (cache.size > 80) cache.delete(cache.keys().next().value)
          const recent = [storage, ...read('lookupIndex', []).filter((k) => k !== storage)]
          for (const k of recent.slice(40))
            if (k.startsWith('lookup.'))
              try {
                localStorage.removeItem('fleet.open.v1.' + k)
              } catch {}
          save('lookupIndex', recent.slice(0, 40))
          save(storage, data.result)
          display(data.result)
        }
        w.postMessage({
          q: {
            b,
            subs: qShips(),
            scope: page.scope,
            dist: x.dist,
            angle: x.angle,
            ping: x.ping,
            tail: x.tail,
          },
          lane: lanes === 1 ? null : i,
        })
      }
    } catch {
      fail()
    }
  }
  $('retry').onclick = () => change({})
  function display(data) {
    r = data
    tip = r.summary[state.mode]
    const { k, t, lo, hi, sum, none, improved, worse, unstable, tied } = tip
    const plan = r.plans[k],
      peak = sum / r.count,
      base = r.base / r.count
    at = t
    active.fill(true)
    $('busyScan').hidden = true
    $('qResult').hidden = false
    put(
      'qTag',
      (state.mode === 'yes' ? '有损管' : '无损管') +
        '  /  ' +
        (none ? '对照结果' : unstable ? '结果不稳定' : '本组推荐'),
    )
    $('mainTip').innerHTML = none
      ? '未找到优于直航的转舵方案'
      : '<strong>' + when(t) + '</strong> ' + helm(k)
    const delta = t <= 21 ? showN((r.curves[k][t + 3] - sum) / r.count) : null
    const act = [{ t: 0, v: motor(plan) }]
    if (state.mode === 'yes') act.push({ t: plan.r, v: plan.r >= 100000 ? '保留损管' : status(plan) })
    put(
      'subTip',
      none
        ? '全速直航的均值不高于所测四条曲线中可用的方案。请缩小范围再看。'
        : act.map((x) => x.v).join('，') +
            '。' +
            (tied ? '另一方向也达到相同均值。' : '') +
            (unstable ? '没有稳定的通用窗口。' : ''),
    )
    const stat = (a, b) => '<div><small>' + a + '</small><b>' + b + '</b></div>'
    $('qStats').innerHTML =
      stat(
        none ? '直航均值' : '转舵时间窗',
        none ? showN(base) + ' 枚' : lo === hi ? '仅第 ' + lo + ' 秒' : lo + ' – ' + hi + ' 秒',
      ) +
      stat(
        none ? '最低转舵均值' : '直航 → 当前均值',
        none ? showN(peak) + ' 枚' : showN(base) + ' → ' + showN(peak) + ' 枚',
      ) +
      stat(
        '晚 3 秒转舵',
        delta === null
          ? '超出范围'
          : (none ? '均值 ' + showN(r.curves[k][t + 3] / r.count) : '+' + delta) + ' 枚',
      )
    const same = r.total - improved - worse
    const band =
      '<div class="qband">' +
      [improved, same, worse].map((n) => '<i style="flex:' + n + '"></i>').join('') +
      '</div>'
    $('support').innerHTML = pooled()
      ? '<b>' +
        r.total +
        ' 个组合</b> · 与全速直航对比' +
        band +
        '<div class="line"><strong>' +
        improved +
        ' 个更好</strong><span>' +
        same +
        ' 个持平</span><em>' +
        worse +
        ' 个更差</em></div>'
      : '同一条件下对比 <b>' +
        r.count +
        ' 组</b>样本。转舵时间从标记命中算起。' +
        (axes() ? ' A 为顺时针，B 为逆时针。' : '')
    put('qDelayTitle', none ? '转舵方案对照' : '同一操作，晚几秒？')
    $('qDelay').innerHTML = [0, 1, 3, 5]
      .map(
        (dt) =>
          '<button data-at="' +
          (t + dt) +
          '" ' +
          (t + dt > 24 ? 'disabled' : '') +
          '><small>' +
          (dt ? '晚 ' + dt + ' 秒' : '最低点') +
          '</small><b>' +
          (t + dt > 24 ? '—' : showN(r.curves[k][t + dt] / r.count)) +
          '</b></button>',
      )
      .join('')
    put('qContext', details() + ' · ' + r.count + ' 组样本')
    put(
      'detail',
      page.scope === 'all' ? '选距离和方位 →' : pooled() ? '指定潜艇 →' : '高级分析与回放 →',
    )
    put('split', pooled() ? '分潜艇看' : '比较全部潜艇')
    labels = r.plans.map((p, i) => dir(i) + ' · ' + (p.r < 100000 ? '用损管' : '无损管'))
    $('lineKeys').innerHTML = labels
      .map(
        (l, i) =>
          '<button data-line="' +
          i +
          '" aria-pressed="true" style="--c:' +
          palette[i] +
          '" title="' +
          helm(i) +
          ' · ' +
          motor(r.plans[i]) +
          ' · ' +
          status(r.plans[i]) +
          '"><i></i>' +
          l +
          '</button>',
      )
      .join('')
    draw()
  }
  function draw() {
    if (!r || !page.active) return
    const svg = $('plot'),
      w = svg.clientWidth,
      h = svg.clientHeight
    if (!w || !h) return
    const left = 34,
      right = w - 15,
      top = 33,
      bottom = h - 28,
      dx = (right - left) / 24
    plotSize = { left, dx }
    const max = Math.max(1, Math.ceil(Math.max(r.base, ...r.curves.flat()) / r.count))
    const x = (i) => left + dx * i,
      y = (v) => bottom - ((bottom - top) * v) / max,
      n = tip.k
    const line = (a, b, c, d, color, dash = '', width = 1) =>
      '<line x1="' +
      a +
      '" x2="' +
      c +
      '" y1="' +
      b +
      '" y2="' +
      d +
      '" stroke="' +
      color +
      '" stroke-width="' +
      width +
      '" stroke-dasharray="' +
      dash +
      '"/>'
    const txt = (a, b, str, color = '#a7c3ce', anchor = 'middle') =>
      '<text x="' +
      a +
      '" y="' +
      b +
      '" fill="' +
      color +
      '" font-size="12" text-anchor="' +
      anchor +
      '">' +
      str +
      '</text>'
    let out =
      txt(0, 14, '平均命中数（枚） ↓', '#a7c3ce', 'start') +
      txt(right, 14, '标记后转舵时间（秒）', '#a7c3ce', 'end')
    const ticks = max > 5 ? 4 : max
    for (let i = 0; i <= ticks; i++) {
      const v = (max * i) / ticks
      out +=
        line(left, y(v), right, y(v), '#284959') +
        txt(left - 8, y(v) + 4, +v.toFixed(2), undefined, 'end')
    }
    for (let i = 0; i <= 24; i += 3) out += txt(x(i), h - 5, i)
    const bx = y(r.base / r.count)
    out += line(left, bx, right, bx, '#b8c6cb', '2 5')
    if (!tip.none && active[n]) {
      const a = Math.max(left, x(tip.lo) - dx / 2),
        b = Math.min(right, x(tip.hi) + dx / 2)
      out +=
        '<rect x="' +
        a +
        '" y="' +
        top +
        '" width="' +
        (b - a) +
        '" height="' +
        (bottom - top) +
        '" fill="#64ffca" opacity=".11"/>'
    }
    for (const i of [0, 1, 2, 3].sort((a, b) => +(a === n) - +(b === n))) {
      if (!active[i]) continue
      out +=
        '<polyline points="' +
        r.curves[i].map((v, t) => x(t) + ',' + y(v / r.count)).join(' ') +
        '" stroke="' +
        palette[i] +
        '" fill="none" stroke-linejoin="round" stroke-width="' +
        (i === n ? 3.4 : 2.2) +
        '" stroke-dasharray="' +
        (i % 2 ? '6 4' : '') +
        '" opacity="' +
        (state.mode === 'no' && i % 2 === 0 ? 0.48 : 1) +
        '"/>'
    }
    out += line(x(at), top - 5, x(at), bottom + 3, '#d7ecf6', '4 4')
    for (const i of [0, 1, 2, 3])
      if (active[i])
        out +=
          '<circle cx="' +
          x(at) +
          '" cy="' +
          y(r.curves[i][at] / r.count) +
          '" r="' +
          (i === n ? 5.7 : 4.2) +
          '" fill="' +
          palette[i] +
          '" stroke="#081f30" stroke-width="1.7"/>'
    svg.innerHTML = out
    $('scrub').value = at
    $('probeTime').innerHTML =
      (at ? '第 ' + at + ' 秒转舵' : '立即转舵') +
      '<small>点线为直航均值 ' +
      showN(r.base / r.count) +
      ' 枚</small>'
    for (const el of $('qDelay').children) el.classList.toggle('lit', +el.dataset.at === at)
    $('readout').innerHTML = r.plans
      .map(
        (p, i) =>
          '<div style="--c:' +
          palette[i] +
          '"><span>' +
          helm(i) +
          '</span><b>' +
          (active[i] ? showN(r.curves[i][at] / r.count) : '—') +
          '</b><small>' +
          (p.gear === 4 ? '全速' : gear(p.gear)) +
          ' · ' +
          (p.r < 100000 ? p.r + ' 秒 R' : '不按 R') +
          '</small></div>',
      )
      .join('')
  }
  $('lineKeys').onclick = (e) => {
    const el = e.target.closest('button')
    if (!el) return
    const i = +el.dataset.line
    if (active[i] && active.filter(Boolean).length === 1) {
      toast('至少保留一条曲线')
      return
    }
    active[i] = !active[i]
    el.setAttribute('aria-pressed', active[i])
    draw()
  }
  $('qDelay').onclick = (e) => {
    const btn = e.target.closest('button')
    if (btn && !btn.disabled) {
      at = +btn.dataset.at
      active[tip.k] = true
      $('lineKeys').children[tip.k].setAttribute('aria-pressed', 'true')
      draw()
    }
  }
  $('scrub').oninput = (e) => {
    at = +e.target.value
    draw()
  }
  $('snap').onclick = () => {
    at = tip.t
    active[tip.k] = true
    $('lineKeys').children[tip.k].setAttribute('aria-pressed', 'true')
    draw()
  }
  function point(e) {
    if (!plotSize) return
    at = Math.max(
      0,
      Math.min(
        24,
        Math.round((e.clientX - $('plot').getBoundingClientRect().left - plotSize.left) / plotSize.dx),
      ),
    )
    draw()
  }
  $('plot').onpointerdown = point
  $('plot').onpointermove = (e) => {
    if (e.buttons === 1) point(e)
  }
  new ResizeObserver(draw).observe($('chartArea'))
  function sheet(title, note, body, rows) {
    put('sheetName', title)
    put('sheetNote', note)
    $('sheetBody').innerHTML = body
    exportData = rows
    $('export').hidden = !rows
    $('sheet').showModal()
    $('sheetBody').scrollTop = 0
  }
  $('dismiss').onclick = () => $('sheet').close()
  $('sheet').onclick = (e) => {
    if (e.target === $('sheet')) $('sheet').close()
  }
  function table(rows, attrs) {
    return (
      '<table><thead><tr>' +
      rows[0].map((x) => '<th>' + escape(x) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows
        .slice(1)
        .map(
          (row, i) =>
            '<tr ' +
            attrs(i) +
            '>' +
            row
              .map((v, j) => '<td>' + (j ? escape(v) : '<button>' + escape(v) + '</button>') + '</td>')
              .join('') +
            '</tr>',
        )
        .join('') +
      '</tbody></table>'
    )
  }
  $('qTable').onclick = () => {
    const rows = [
      ['转舵秒数', '全速直航', ...labels],
      ...secs.map((t) => [t, showN(r.base / r.count), ...r.curves.map((c) => showN(c[t] / r.count))]),
    ]
    const explain = r.plans.map((p, i) => [labels[i], helm(i), motor(p), status(p)])
    sheet(
      '逐秒对照 · ' + qName(),
      '单位为平均命中枚数。点任意行回到对应秒数。',
      table(rows, (i) => 'data-t="' + i + '" class="' + (i === at ? 'selected' : '') + '"'),
      [...rows, [], ['曲线', '方向舵', '车钟', '损管'], ...explain],
    )
  }
  $('split').onclick = () => {
    if (!pooled()) {
      page.scope = 'group'
      change({})
      return
    }
    const ids = Object.keys(r.breakdown),
      col = state.mode === 'yes' ? 2 : 3
    const diff = (id) => {
      const d = r.breakdown[id]
      return (d[col] - d[1]) / d[0]
    }
    ids.sort((a, b) => diff(b) - diff(a))
    const rows = [
      ['潜艇', '样本', '直航均值', '转舵均值', '相差（枚）'],
      ...ids.map((id) => {
        const d = r.breakdown[id]
        return [
          byid[id].cn,
          d[0],
          showN(d[1] / d[0]),
          showN(d[col] / d[0]),
          (diff(id) > 0 ? '+' : '') + showN(diff(id)),
        ]
      }),
    ]
    sheet(
      '同一动作 · 分潜艇对照',
      '统一按第 ' +
        tip.t +
        ' 秒' +
        helm(tip.k) +
        '对照。正数表示更多。点舰名进入指定潜艇模式' +
        (page.scope === 'all' ? '，默认取当前距离和方位，超出范围时自动缩短距离。' : '。'),
      table(rows, (i) => 'data-sub="' + ids[i] + '"'),
      rows,
    )
  }
  $('sheetBody').onclick = (e) => {
    const tr = e.target.closest('tr')
    if (!tr) return
    if (tr.dataset.t != null) {
      at = +tr.dataset.t
      $('sheet').close()
      draw()
    }
    if (tr.dataset.sub) {
      $('sheet').close()
      page.scope = 'single'
      change({ ss: tr.dataset.sub })
    }
  }
  $('export').onclick = () => {
    const rows = [
      [details(), state.mode === 'yes' ? '有损管' : '无损管', r.count + ' 组样本'],
      [
        '游戏模拟均值 / 枚',
        helm(tip.k),
        tip.t + ' 秒转舵',
        motor(r.plans[tip.k]),
        status(r.plans[tip.k]),
      ],
      [],
      ...exportData,
    ]
    const file = rows
      .map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
      .join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + file], { type: 'text/csv;charset=utf-8;' }))
    a.download = qName() + '-' + $('sheetName').textContent.split(' · ')[0] + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  $('rules').onclick = () =>
    sheet(
      '怎么读速查结果',
      '模拟不包含地形或队友干扰，也不代表实战命中概率。',
      '<p><b>只选战舰</b>　遍历 27 条潜艇记录，双标、前管两批，取 4、6、9 km 与 40°、90°、140° 的组合。跳过超过该艇范围的距离，每个组合取 3 组样本，按样本等权平均，不按出场率加权。</p><p><b>已知距离和方位</b>　仅保留范围内的潜艇，每艘取 15 组样本。指定潜艇后增加到 143 组。甩尾后波要求有固定后管，样本翻倍。两侧方位对称，正前或正后用 A、B 表示两个方向。</p><p><b>曲线越低越好</b>　从全速中舵开始，标记命中为 0 秒。先粗选舵量、车钟和用损管的秒数，再固定每条线的操作，逐秒比较 0 至 24 秒的转舵指令。车钟改变一律在第 0 秒下令。不同线的车钟和舵量可能不同，点线名可隐藏。点曲线或拖动滑块查看数值。</p><p><b>本组推荐</b>　有损管时允许保留，比较全部四条线。无损管时只比较两条不按 R 的线。均值相同时优先保留损管。最低点只针对所测方案，未优于全速直航时不建议转舵。</p><p><b>时间窗</b>　从最低点向两侧连续扩展，要求均值增加不超过 0.25 枚且优于直航。仅单个秒点合格或超过四分之一的组合表现更差时提示不稳定。每个组合指潜艇、距离及方位的一种搭配。分潜艇表沿用同一套动作，进入单艇后会重新计算。</p><p><b>高级分析</b>　按当前选中的单一场景重新搜索更多档位与损管时点，回放其独立结果。首次换条件时会在本机计算，最近 40 组结果可复用。</p>',
    )
  nav(true)
  return page
}
