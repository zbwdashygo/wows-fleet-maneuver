;(() => {
  'use strict'
  const $ = (id) => document.getElementById(id),
    put = (id, value) => ($(id).textContent = value),
    escape = (s) =>
      String(s)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
  const icons = {
    search: '<circle cx="10.5" cy="10.5" r="7.2"/><path d="m16 16 5 5"/>',
    star: '<path d="M12 2.5 15 9l7 1-5.1 4.9 1.2 7-6.1-3.5-6.1 3.5 1.2-7L2 10l7-1Z"/>',
    saved: '<path d="M4 5h16M4 12h16M4 19h16"/><path d="M8 3v4m8 3v4m-5 3v4"/>',
    help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5 2.2c-1.7 1.2-2 1.3-2 2.7m0 3v.1"/>',
    reset: '<path d="M4 10a8.2 8.2 0 1 1 .5 6M4 4v6h6"/>',
    play: '<path fill="currentColor" d="m7 4 12 8-12 8Z"/>',
    pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
    go: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    jump: '<path d="M5 18 18 5M7 5h11v11"/>',
    close: '<path d="M6 6l12 12M6 18 18 6"/>',
    bb: '<path d="M2 14h20l-3 4H5Zm4-3h3V8h3V5m0 3h3v3h3M3 21h17" stroke-width="1.6"/>',
    sub: '<path d="M2 14Q4 11 7 11h10q3 0 5 3-2 3-6 3H8q-4 0-6-3Zm7-3V8h5v3M11 8V5h3M2 11v6" stroke-width="1.6"/>',
  }
  const icon = (s) =>
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    icons[s] +
    '</svg>'
  document.querySelectorAll('[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)))
  const { BBS, SUBS, cases, rows, bake, survey, resultCache, curves, scanKey } = JSON.parse(
      $('raw').textContent,
    ),
    ships = BBS.concat(SUBS),
    byid = Object.fromEntries(ships.map((x) => [x.id, x]))
  const read = (k, d) => {
      try {
        return JSON.parse(localStorage.getItem('fleet.open.v1.' + k)) ?? d
      } catch {
        return d
      }
    },
    save = (k, v) => {
      try {
        localStorage.setItem('fleet.open.v1.' + k, JSON.stringify(v))
        return true
      } catch {
        return false
      }
    }
  const def = { bb: 'PJSB018', ss: 'PGSS210', angle: 40, dist: 8, ping: 2, tail: false, mode: 'yes' }
  const valid = (x) =>
    x &&
    BBS.some((b) => b.id === x.bb) &&
    SUBS.some((s) => s.id === x.ss) &&
    Number.isInteger(x.angle) &&
    x.angle % 10 === 0 &&
    x.angle >= 0 &&
    x.angle < 360 &&
    Number.isFinite(x.dist) &&
    [1, 2].includes(x.ping) &&
    ['yes', 'no'].includes(x.mode)
  let state = read('state', def)
  if (!valid(state)) state = def
  let recent = read('recent', []).filter(valid),
    stars = read('stars', []).filter(valid),
    toastTimer,
    searchtype,
    options = [],
    idx = 0,
    gen = 0,
    o,
    v = null,
    detailWorker,
    ringWorker,
    playing = 0,
    rate = 1,
    stamp,
    timeBase,
    saveTimer
  const scenario = (x) => [x.bb, x.ss, x.angle, x.dist, x.ping, +x.tail, x.mode].join('/'),
    key = (x) => [x.b.id, x.s.id, x.ping, +x.tail, x.dist, x.angle].join('/'),
    label = (x) => x.cn || x.name
  const inf = 1e5,
    gears = ['倒车', '停船', '1/4', '1/2', '3/4', '全速'],
    gear = (g) => gears[g + 1],
    num = (x) => x.toFixed(2),
    when = (t) => (t === 0 ? '立即' : '第 ' + t + ' 秒'),
    sym = (a) => Math.min(a, 360 - a)
  const colors = { I: '#61dbc0', O: '#f6b464', S: '#7fb8fa', A: '#b7a4ff', X: '#637d8d', P: '#203f52' },
    names = { I: '内切', O: '外切', S: '直航', A: '侧切', X: '未减损' }
  function hel(d) {
    return !d
      ? '中舵'
      : (state.angle % 180 === 0 ? (d > 0 ? '侧切 A' : '侧切 B') : d > 0 ? '内切' : '外切') +
          (Math.abs(d) == 1 ? '满舵' : '半舵')
  }
  function toast(t) {
    clearTimeout(toastTimer)
    put('toast', t)
    $('toast').hidden = false
    toastTimer = setTimeout(() => ($('toast').hidden = true), 1600)
  }
  function mark() {
    const on = stars.some((x) => scenario(x) === scenario(state))
    $('star').classList.toggle('on', on)
    $('star').querySelector('span').textContent = on ? '已收藏' : '收藏'
  }
  function remember() {
    recent = [{ ...state }, ...recent.filter((x) => scenario(x) !== scenario(state))].slice(0, 14)
    save('recent', recent)
    save('state', state)
  }
  function favorite() {
    const known = stars.some((x) => scenario(x) === scenario(state))
    if (known) stars = stars.filter((x) => scenario(x) !== scenario(state))
    else stars.unshift({ ...state })
    toast(
      save('stars', stars) ? (known ? '已取消收藏' : '已收藏当前场景') : '本次运行有效，未能写入本机',
    )
    mark()
  }
  function popup(id) {
    pause()
    for (let t of ['finder', 'library', 'manual']) $(t).hidden = t !== id
    if (!$('modal').open) $('modal').showModal()
  }
  function collect() {
    clearTimeout(saveTimer)
    if (!lookup.active) remember()
    popup('library')
    const items = (list, kind) =>
      list
        .map(
          (x, n) =>
            '<div class="savepair"><button class="item" data-row="' +
            kind +
            n +
            '"><i>' +
            icon(kind === 's' ? 'star' : 'reset') +
            '</i><span><b>' +
            escape(label(byid[x.bb]) + ' × ' + label(byid[x.ss])) +
            '</b><small>' +
            x.dist +
            ' km　' +
            x.angle +
            '°　' +
            (x.ping === 1 ? '单标' : '双标') +
            ' · ' +
            (x.tail ? '甩尾后波' : '前管两批') +
            ' · ' +
            (x.mode === 'yes' ? '有' : '无') +
            '损管</small></span><em>' +
            x.bb +
            '</em></button>' +
            (kind === 's'
              ? '<button title="移除收藏" data-del="' + n + '"><i>' + icon('close') + '</i></button>'
              : '') +
            '</div>',
        )
        .join('')
    $('stored').innerHTML =
      '<h3>我的收藏 · ' +
      stars.length +
      '</h3>' +
      (items(stars, 's') || '<div class="empty">按 Ctrl+D 收藏当前舰艇、方位、距离和损管状态。</div>') +
      '<div class="line"><h3>最近查询</h3><button data-row="default">回到初始场景</button></div>' +
      items(recent, 'r')
  }
  $('stored').onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.del != null) {
      stars.splice(+b.dataset.del, 1)
      save('stars', stars)
      mark()
      collect()
      return
    }
    let k = b.dataset.row
    const x = k === 'default' ? def : (k[0] === 's' ? stars : recent)[+k.slice(1)]
    $('modal').close()
    lookup.advanced(x)
  }
  const subIds = new Set(SUBS.map((x) => x.id)),
    kind = (x) => (subIds.has(x.id) ? 'ss' : 'bb')
  function openFind(type, init = '') {
    popup('finder')
    searchtype = type
    $('query').value = init
    $('query').focus()
    match()
  }
  function match() {
    const q = $('query').value.trim(),
      arr = searchtype === 'all' ? ships : searchtype === 'bb' ? BBS : SUBS
    const r = ShipSearch.find(arr, q)
    if (!q) {
      const pref = new Set([
        state.bb,
        state.ss,
        ...recent.flatMap((x) => [x.bb, x.ss]),
        'PJSB018',
        'PGSS210',
        'PASB017',
        'PGSS510',
        'PGSB210',
        'PGSS208',
      ])
      options = [
        ...Array.from(pref)
          .map((id) => byid[id])
          .filter((x) => arr.includes(x)),
        ...r.filter((x) => !pref.has(x.id)),
      ]
    } else options = r
    idx = 0
    for (let el of $('type').children) el.classList.toggle('sel', el.dataset.kind === searchtype)
    put('count', options.length + ' 条记录')
    drawMatches()
  }
  let endRow = 0
  function drawMatches() {
    endRow = Math.min(options.length, 36)
    $('matches').innerHTML = options.length
      ? htmlRows(0, endRow)
      : '<div class="empty">没有匹配的舰艇，试试舰名、首字母或编号。</div>'
    $('matches').scrollTop = 0
  }
  function htmlRows(start, end) {
    return options
      .slice(start, end)
      .map((x, j) => {
        let i = start + j,
          isSub = kind(x) === 'ss'
        return (
          '<button tabindex="-1" class="item ' +
          (isSub ? 'sub ' : '') +
          (i === idx ? 'sel' : '') +
          '" data-id="' +
          x.id +
          '" data-i="' +
          i +
          '"><i>' +
          icon(isSub ? 'sub' : 'bb') +
          '</i><span><b>' +
          escape(label(x)) +
          (x.extra ? ' · 额外' : '') +
          '</b><small>' +
          escape(
            (isSub ? '潜艇' : '战列舰') +
              ' · ' +
              ShipSearch.nation(x) +
              ' ' +
              x.tier +
              ' 级　' +
              ((x.en || x.name) !== label(x) ? x.en || x.name : ''),
          ) +
          '</small></span><em>' +
          x.id +
          '</em></button>'
        )
      })
      .join('')
  }
  function grow(n) {
    if (endRow < options.length) {
      let next = Math.min(options.length, Math.max(endRow + 36, n + 1))
      $('matches').insertAdjacentHTML('beforeend', htmlRows(endRow, next))
      endRow = next
    }
  }
  $('matches').onscroll = () => {
    let el = $('matches')
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80) grow(endRow)
  }
  function choose(i) {
    const x = options[i]
    if (!x) return
    $('modal').close()
    if (lookup.active && kind(x) === 'ss') lookup.scope = 'single'
    change({ [kind(x)]: x.id })
  }
  $('matches').onclick = (e) => {
    let el = e.target.closest('[data-i]')
    if (el) choose(+el.dataset.i)
  }
  $('query').oninput = match
  $('type').onclick = (e) => {
    if (e.target.dataset.kind) {
      searchtype = e.target.dataset.kind
      match()
      $('query').focus()
    }
  }
  function toggleKind(back) {
    const a = ['all', 'bb', 'ss']
    searchtype = a[(a.indexOf(searchtype) + (back ? 2 : 1)) % 3]
    match()
    $('query').focus()
  }
  $('modal').onclick = (e) => {
    if (e.target.classList.contains('close') || e.target === $('modal')) $('modal').close()
  }
  function keys(e) {
    if ($('sheet').open) return
    if (e.isComposing || e.keyCode === 229) return
    const k = e.key.toLowerCase()
    if (e.ctrlKey && ['k', '1', '2'].includes(k)) {
      e.preventDefault()
      openFind(k === '1' ? 'bb' : k === '2' ? 'ss' : 'all')
      return
    }
    if ($('modal').open) {
      if ($('finder').hidden) return
      if (k === 'tab') {
        e.preventDefault()
        toggleKind(e.shiftKey)
      }
      if (k === 'enter') {
        e.preventDefault()
        choose(idx)
      }
      if (['arrowdown', 'arrowup', 'pagedown', 'pageup', 'home', 'end'].includes(k) && options.length) {
        e.preventDefault()
        let j = idx + { arrowdown: 1, arrowup: -1, pagedown: 6, pageup: -6, home: -1000, end: 1000 }[k]
        idx = Math.max(0, Math.min(options.length - 1, j))
        if (idx >= endRow) grow(idx)
        $('matches')
          .querySelectorAll('.sel')
          .forEach((el) => el.classList.remove('sel'))
        const b = $('matches').children[idx]
        b.classList.add('sel')
        b.scrollIntoView({ block: 'nearest' })
      }
      return
    }
    if (lookup.active && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return
    if (e.ctrlKey || e.metaKey) {
      if (k === 'd') {
        e.preventDefault()
        if (lookup.active) toast('进入高级分析后可收藏具体场景')
        else favorite()
      }
      return
    }
    if (e.altKey) return
    if (k === '/') {
      e.preventDefault()
      openFind('all')
    } else if (/^[a-z0-9]$/.test(k)) {
      e.preventDefault()
      openFind('all', k)
    }
    if (lookup.active) return
    if (k === ' ') {
      e.preventDefault()
      $('play').click()
    }
    if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault()
      rotate(state.angle + (k === 'arrowright' ? 10 : -10))
    }
    if (k === 'arrowup' || k === 'arrowdown') {
      e.preventDefault()
      let a = [...$('dists').children]
      a[a.findIndex((x) => x.classList.contains('sel')) + (k === 'arrowup' ? 1 : -1)]?.click()
    }
  }
  document.addEventListener('keydown', keys)
  $('star').onclick = favorite
  $('saved').onclick = collect
  $('about').onclick = () => popup('manual')
  for (let [id, k] of [
    ['find', 'all'],
    ['bb', 'bb'],
    ['ss', 'ss'],
  ])
    $(id).onclick = () => openFind(k)
  const pt = (a, r) =>
    [240 + r * Math.sin((a * Math.PI) / 180), 240 - r * Math.cos((a * Math.PI) / 180)]
      .map((y) => y.toFixed(2))
      .join(',')
  const typ = (v, m, a) =>
    v.base.sum && v[m].sum === v.base.sum
      ? 'X'
      : !v[m].p.dir
        ? 'S'
        : a % 180 === 0
          ? 'A'
          : v[m].p.dir > 0
            ? 'I'
            : 'O'
  const sel = (a) => sym(state.angle) === a
  function dial() {
    let svg =
      '<defs><radialGradient id="sea"><stop stop-color="#133d50"/><stop offset="1" stop-color="#081e2d"/></radialGradient></defs><circle cx="240" cy="240" r="159" fill="url(#sea)" stroke="#325466"/>'
    for (let a = 0; a < 360; a += 10) {
      if (a % 30 === 0) {
        let [x, y] = pt(a, 222).split(',')
        svg +=
          '<text x="' +
          x +
          '" y="' +
          y +
          '" fill="#c1d8e2" text-anchor="middle" dominant-baseline="central" font-size="17" font-weight="500">' +
          a +
          '°</text>'
      }
      svg +=
        '<path d="M' +
        pt(a, 148) +
        'L' +
        pt(a, a % 30 ? 154 : 157) +
        '" stroke="#426477" stroke-width="1.6"/><path id="a' +
        a +
        '" class="hit" data-a="' +
        a +
        '" fill="' +
        colors.P +
        '" d="M' +
        pt(a - 5, 160) +
        'L' +
        pt(a - 5, 198) +
        'A198,198 0 0 1 ' +
        pt(a + 5, 198) +
        'L' +
        pt(a + 5, 160) +
        'A160,160 0 0 0 ' +
        pt(a - 5, 160) +
        'Z"><title>' +
        a +
        '°</title></path>'
      $('angle').add(new Option(a + '°', a))
    }
    svg +=
      '<g id="pointer" pointer-events="none"><path d="M231 103L240 88L249 103Z" fill="#ffda93"/><path d="M221 36Q240 33 259 36" stroke="white" stroke-width="4" fill="none" stroke-linecap="round"/></g>'
    svg +=
      '<g stroke="#527991" fill="none" opacity=".5"><circle cx="240" cy="196" r="66" stroke-dasharray="3 6"/><path d="M132 196H348M240 122V261"/></g>'
    svg +=
      '<g id="model" stroke="#a7ffe9" stroke-linejoin="round"><path d="M240 131Q225 148 225 176L226 241Q240 254 254 241L255 176Q255 148 240 131Z" fill="#296a75" stroke-width="2"/><path d="M234 180H246V216H234Z M235 223H245V236H235Z" fill="#83d5c7"/><g fill="#082634"><circle cx="240" cy="160" r="5"/><circle cx="240" cy="173" r="5"/><circle cx="240" cy="228" r="5"/></g></g>'
    svg +=
      '<text id="heading" x="240" y="298" fill="white" text-anchor="middle" font-weight="700" font-size="26"/><text id="distance" x="240" y="330" fill="#b2d5df" text-anchor="middle" font-weight="600" font-size="19"/>'
    $('ring').innerHTML = svg
    $('legend').innerHTML = Object.keys(names)
      .map((k) => '<span><i style="background:' + colors[k] + '"></i>' + names[k] + '</span>')
      .join('')
  }
  function paint(a, k) {
    const el = $('a' + a)
    el.setAttribute('fill', colors[k])
    el.style.stroke = a === state.angle ? 'white' : ''
    el.style.strokeWidth = a === state.angle ? '3.5' : ''
    el.firstChild.textContent = a + '° · ' + (names[k] || '计算中')
  }
  function fill(a, k) {
    paint(a, k)
    if (a && a !== 180) paint(360 - a, k)
  }
  const full = new Map(cases.map((x) => [key(x), x])),
    quick = new Map(),
    history = read(resultCache, {}),
    precomputed = { ...bake }
  for (const row of rows) precomputed[[row.id, 'PGSS210', 2, 0, 8, 40].join('/')] = row
  function get(x) {
    const id = key(x)
    return full.get(id) || precomputed[id] || history[id]
  }
  const workerSource =
    $('worker').textContent +
    String.fromCharCode(10) +
    'onmessage=({data:{o,id,tag,fast,pre}})=>{try{let r=pre||Fleet.make(o,!fast);if(!fast){for(const m of ["yes","no"])r[m].demo=Fleet.info(o,r[m].p)}postMessage({r,id,tag,fast})}catch(e){postMessage({id,tag,error:String(e)})}}'
  const job = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }))
  let queue = [],
    active = '',
    activeAt = 0,
    ringBusy = false,
    req = null,
    timer = 0
  function trim(map, n) {
    if (map.size > n) map.delete(map.keys().next().value)
  }
  function refreshRing() {
    queue = []
    $('pointer').setAttribute('transform', 'rotate(' + state.angle + ' 240 240)')
    put('distance', state.angle + '°　/　' + state.dist + ' km')
    for (let a = 0; a <= 180; a += 10) {
      const x = { ...o, angle: a },
        res = get(x) || quick.get(key(x))
      if (res) fill(a, typ(res, state.mode, a))
      else if (
        survey[o.b.id] &&
        o.s.id === 'PGSS210' &&
        !o.tail &&
        o.ping === 2 &&
        o.dist >= 4 &&
        o.dist <= 12 &&
        Number.isInteger(o.dist)
      )
        fill(a, survey[o.b.id][((a / 10) * 9 + o.dist - 4) * 2 + (state.mode === 'no' ? 1 : 0)])
      else {
        fill(a, 'P')
        if (sel(a)) queue.unshift(x)
        else queue.push(x)
      }
    }
    nextRing()
  }
  function nextRing() {
    if (!queue.length || ringBusy) return
    const x = queue.shift()
    ringBusy = true
    if (!ringWorker) {
      ringWorker = new Worker(job)
      ringWorker.onmessage = ({ data: { r, id, tag, error } }) => {
        ringBusy = false
        if (!error) {
          quick.set(id, r)
          trim(quick, 500)
          const a = +id.split('/').at(-1)
          if (id === key({ ...o, angle: a })) {
            fill(a, typ(get({ ...o, angle: a }) || r, state.mode, a))
            if (sel(a) && !v && !get(o)) put('heading', '预览 · ' + names[typ(r, state.mode, a)])
          }
        }
        nextRing()
      }
      ringWorker.onerror = () => {
        ringBusy = false
        ringWorker.terminate()
        ringWorker = null
      }
    }
    ringWorker.postMessage({ o: x, tag: gen, id: key(x), fast: true })
  }
  function compute() {
    if (!req || active) return
    let { x, tag, pre } = req
    req = null
    active = key(x)
    activeAt = performance.now()
    if (!detailWorker) {
      detailWorker = new Worker(job)
      detailWorker.onmessage = ({ data: { r, id, tag, error } }) => {
        active = ''
        if (!error) {
          full.set(id, r)
          trim(full, 155)
          if (!precomputed[id] && !history[id]) {
            let saveRow = { ...r }
            for (let k of ['yes', 'no']) {
              saveRow[k] = { ...r[k] }
              delete saveRow[k].demo
            }
            history[id] = saveRow
            if (Object.keys(history).length > 400) delete history[Object.keys(history)[0]]
            save(resultCache, history)
          }
          const a = +id.split('/').at(-1)
          if (id === key(o)) show(r)
          else if (id === key({ ...o, angle: a })) fill(a, typ(r, state.mode, a))
        } else if (id === key(o)) problem()
        if (req && full.has(key(req.x))) req = null
        compute()
      }
      detailWorker.onerror = () => {
        active = ''
        detailWorker.terminate()
        detailWorker = null
        problem()
      }
    }
    detailWorker.postMessage({ o: x, id: active, tag, pre })
  }
  function problem() {
    put('ready', '未能完成')
    put('status', '请重新选择场景或重启程序')
    put('heading', '计算中断')
  }
  function rotate(a) {
    change({ angle: (360 + a) % 360 })
  }
  function change(fields) {
    pause()
    gen++
    state = { ...state, ...fields }
    const requestedDist = state.dist
    const b = byid[state.bb],
      s = byid[state.ss]
    const pooled = lookup.active && lookup.scope !== 'single'
    if (!pooled && !s.aft) state.tail = false
    const max = pooled
      ? Math.max(...SUBS.filter((x) => !state.tail || x.aft).map((x) => Math.min(x.range, x.pingRange)))
      : Math.min(s.range, s.pingRange)
    state.dist = Math.min(max, Math.max(2, state.dist))
    if (
      state.dist !== max &&
      !(
        pooled &&
        SUBS.some((x) => (!state.tail || x.aft) && state.dist === Math.min(x.range, x.pingRange))
      )
    )
      state.dist = Math.round(state.dist)
    if (lookup.active) {
      if (requestedDist !== state.dist) toast('已按当前潜艇范围调整为 ' + state.dist + ' km')
      clearTimeout(saveTimer)
      clearTimeout(timer)
      req = null
      queue = []
      if (detailWorker) {
        detailWorker.terminate()
        detailWorker = null
        active = ''
      }
      if (ringWorker) {
        ringWorker.terminate()
        ringWorker = null
        ringBusy = false
      }
      save('state', state)
      lookup.render(state)
      return
    }
    const { dist, ping, angle, mode, tail } = state
    o = { b, s, angle: sym(angle), dist, ping, tail }
    const opts = []
    for (let i = 2; i < max; i++) opts.push(i)
    opts.push(max)
    $('dists').innerHTML = opts
      .map(
        (d) =>
          '<button class="' + (dist === d ? 'sel' : '') + '" data-d="' + d + '">' + d + '</button>',
      )
      .join('')
    put('limit', '射程 ' + s.range + ' · 标记范围 ' + s.pingRange + ' km')
    $('angle').value = angle
    $('tail').disabled = !s.aft
    $('tail').title = s.aft ? '前波＋后波的假设情景' : '这艘潜艇没有固定后管'
    for (const k of ['yes', 'no', 'one', 'two', 'front', 'tail']) {
      let val = [mode, ping === 1 ? 'one' : 'two', tail ? 'tail' : 'front'].includes(k)
      $(k).classList.toggle('sel', val)
      $(k).setAttribute('aria-pressed', val)
    }
    put('bbtext', b.name)
    put('sstext', s.cn)
    $('bb').querySelector('small').textContent = '战列舰 · ' + b.tier + ' 级'
    $('ss').querySelector('small').textContent = '潜艇 · ' + s.tier + ' 级'
    put('title', b.name + ' × ' + s.cn)
    put('code', b.id + '　/　' + s.id + (b.extra ? '　·　额外记录' : ''))
    $('spec').innerHTML = [
      '极速 <b>' + b.speed + ' 节</b>',
      '舵时 <b>' + b.rudder + ' 秒</b>',
      '半径 <b>' + b.radius + ' 米</b>',
      '损管 <b>' + b.dcp + ' 秒</b>',
    ]
      .map((x) => '<span>' + x + '</span>')
      .join('')
    put(
      'note',
      tail
        ? '甩尾假设 · 潜艇转向半径 ' + s.sr + ' 米 · 前 ' + s.bow + ' ＋ 后 ' + s.aft + ' 枚'
        : '前管 ' +
            s.bow +
            ' 枚 · ' +
            (ping === 1 ? '单' : '双') +
            '标脱锁 ' +
            (ping === 1 ? s.stop1 : s.stop2) +
            ' km · ' +
            (s.aft ? '可切换甩尾后波' : '无固定后管'),
    )
    mark()
    save('state', state)
    clearTimeout(saveTimer)
    saveTimer = setTimeout(remember, 380)
    $('time').value = 0
    v = null
    const known = get(o),
      id = key(o)
    clearTimeout(timer)
    req = null
    if (active && active !== id && (performance.now() - activeAt > 90 || (known && !known.yes.demo))) {
      detailWorker.terminate()
      detailWorker = null
      active = ''
    }
    refreshRing()
    if (known) {
      show(known)
      if (known.yes.demo) return
    } else {
      put('heading', '推演中')
      put('ready', '精算中')
      $('ready').className = 'busy'
      put('sample', '正在对比' + (tail ? 286 : 143) + ' 组条件')
      put('status', '正在本机计算，可继续切换条件')
      $('steps').innerHTML = ['舵令', '车钟', '损管']
        .map((k) => '<button disabled><small>' + k + '</small><strong>…</strong><b>精算中</b></button>')
        .join('')
      $('metrics').innerHTML = ['直航均值 / 枚', '当前均值 / 枚', '最多命中 / 枚']
        .map((k) => '<div><small>' + k + '</small><b>—</b></div>')
        .join('')
      $('metrics').title = ''
      $('compare').textContent = '正在计算两种损管状态…'
      $('compare').title = ''
      for (let k of ['play', 'reset', 'time', 'compare']) $(k).disabled = true
      update()
    }
    if (active !== id) {
      req = { x: o, tag: gen, pre: known }
      if (known) compute()
      else timer = setTimeout(compute, 40)
    }
  }
  function show(r) {
    v = r
    const { mode, angle } = state,
      z = v[mode],
      p = z.p,
      d = typ(v, mode, o.angle)
    fill(o.angle, d)
    put('heading', d === 'X' ? '未见减损' : p.dir ? hel(p.dir) : '直航')
    put('sample', '标记命中为 0 秒  ·  ' + v.count + ' 组 / ' + v.n + ' 枚')
    put('ready', d === 'X' ? '未见减损' : '精算完成')
    $('ready').className = d === 'X' ? 'busy' : ''
    put('status', '圈色为预览 · 选中方位为精算结果')
    let steps = [
      ['舵令', p.t, hel(p.dir)],
      ['车钟', p.gearAt, p.gear === 4 ? '保持全速' : '切至 ' + gear(p.gear)],
      ['损管', p.r, mode === 'no' ? '冷却中' : p.r < inf ? '按 R 清标' : '保留损管'],
    ]
    $('steps').innerHTML = steps
      .sort((a, b) => a[1] - b[1])
      .map(
        ([k, t, l]) =>
          '<button data-t="' +
          t +
          '" title="跳至对应时点"><small>' +
          k +
          '</small><i>' +
          icon('jump') +
          '</i><strong>' +
          (t < inf ? when(t) : k === '损管' ? '不按' : '全程') +
          '</strong><b>' +
          l +
          '</b></button>',
      )
      .join('')
    if (state.tail)
      put(
        'note',
        '转向半径 ' +
          o.s.sr +
          ' 米 · 前 ' +
          o.s.bow +
          ' ＋ 后 ' +
          o.s.aft +
          ' 枚 · 示例约 ' +
          v.second.toFixed(1) +
          ' 秒出现后波',
      )
    $('metrics').innerHTML = [
      ['直航均值 / 枚', num(v.base.avg)],
      ['当前均值 / 枚', num(z.avg)],
      ['最多命中 / 枚', z.max],
    ]
      .map(([k, t]) => '<div><small>' + k + '</small><b>' + t + '</b></div>')
      .join('')
    $('metrics').title =
      '平均少吃 ' +
      num(v.base.avg - z.avg) +
      ' 枚，零命中 ' +
      z.zero +
      ' 组。' +
      (state.tail ? '后波平均命中 ' + num(z.late / v.count) + ' 枚。' : '')
    const alt = mode === 'yes' ? v.no : v.yes,
      q = alt.p
    $('compare').innerHTML =
      '<b>切换到' +
      (mode === 'yes' ? '无' : '有') +
      '损管</b><span>' +
      (q.dir ? when(q.t) + hel(q.dir) : '中舵') +
      ' · ' +
      (q.gear === 4 ? '全速' : when(q.gearAt) + gear(q.gear)) +
      (q.r < inf ? ' · ' + when(q.r) + '按 R' : '') +
      ' · 均值 ' +
      num(alt.avg) +
      ' 枚</span><i>' +
      icon('go') +
      '</i>'
    $('compare').disabled = false
    $('compare').title = $('compare').textContent
    for (const k of ['play', 'reset', 'time']) $(k).disabled = !z.demo
    if (z.demo) $('time').max = z.demo.frames.at(-1)[0]
    update()
  }
  function update() {
    const t = +$('time').value,
      z = v?.[state.mode],
      p = z?.p,
      F = z?.demo?.frames,
      frame = F ? F[Math.min(F.length - 1, Math.round(t * 4))] : [0, o.b.speed, 0, 0, 0]
    const g = p && t >= p.gearAt ? p.gear : 4,
      h = p && t >= p.t ? p.dir : 0
    put('clock', t.toFixed(1) + ' s')
    put('speed', frame[1].toFixed(1))
    put('head', hel(h))
    $('head').title = '模拟航向变化 ' + ((Math.abs(frame[4]) * 180) / Math.PI).toFixed(1) + '°'
    put(
      'rstate',
      !p
        ? '计算中'
        : state.mode === 'no'
          ? '损管冷却'
          : p.r >= inf
            ? '保留损管'
            : t < p.r
              ? '距 R ' + (p.r - t).toFixed(1) + ' 秒'
              : t < p.r + o.b.dcp
                ? '保护剩余 ' + (p.r + o.b.dcp - t).toFixed(1) + ' 秒'
                : '保护结束',
    )
    $('spdbar').style.width = Math.max(0, frame[1] / o.b.speed) * 100 + '%'
    $('actual').style.left =
      50 +
      Math.sign(h) * Math.min(Math.abs(h), p ? (Math.max(0, t - p.t) * 2) / o.b.rudder : 0) * 50 +
      '%'
    const axial = state.angle % 180 === 0
    $('gears').innerHTML = gears
      .map((l, i) => '<span class="' + (i === g + 1 ? 'on' : '') + '">' + l + '</span>')
      .join('')
    $('helm').innerHTML = (
      axial ? ['B满', 'B半', '中舵', 'A半', 'A满'] : ['外满', '外半', '中舵', '内半', '内满']
    )
      .map((l, i) => '<span class="' + (i === 2 + h * 2 ? 'on' : '') + '">' + l + '</span>')
      .join('')
    $('model').setAttribute(
      'transform',
      'rotate(' + ((frame[4] * 180) / Math.PI) * (state.angle > 180 ? -1 : 1) + ' 240 196)',
    )
    for (let el of $('steps').children)
      el.classList.toggle('now', t >= +el.dataset.t && t < +el.dataset.t + 1.75)
  }
  function pause() {
    cancelAnimationFrame(playing)
    playing = 0
    $('play').innerHTML = '<i>' + icon('play') + '</i>'
  }
  function jump(v) {
    pause()
    $('time').value = v
    update()
  }
  $('play').onclick = () => {
    if (playing) {
      pause()
      return
    }
    const el = $('time')
    if (+el.value >= +el.max) el.value = 0
    stamp = performance.now()
    timeBase = +el.value
    $('play').innerHTML = '<i>' + icon('pause') + '</i>'
    function tick(now) {
      const last = el.value
      el.value = timeBase + (rate * (now - stamp)) / 1000
      if (el.value !== last) update()
      if (+el.value >= +el.max) pause()
      else playing = requestAnimationFrame(tick)
    }
    update()
    playing = requestAnimationFrame(tick)
  }
  $('rate').onclick = () => {
    rate = rate === 4 ? 1 : rate * 2
    stamp = performance.now()
    timeBase = +$('time').value
    put('rate', rate + '×')
  }
  $('steps').onclick = (e) => {
    const el = e.target.closest('button')
    if (el && v?.[state.mode]?.demo) jump(+el.dataset.t >= inf ? 0 : +el.dataset.t)
  }
  $('reset').onclick = () => jump(0)
  $('time').oninput = () => {
    pause()
    update()
  }
  for (const k of ['yes', 'no']) $(k).onclick = () => change({ mode: k })
  $('compare').onclick = () => change({ mode: state.mode === 'yes' ? 'no' : 'yes' })
  $('one').onclick = () => change({ ping: 1 })
  $('two').onclick = () => change({ ping: 2 })
  $('front').onclick = () => change({ tail: false })
  $('tail').onclick = () => change({ tail: true })
  $('dists').onclick = (e) => {
    if (e.target.dataset.d) change({ dist: +e.target.dataset.d })
  }
  $('ring').onclick = (e) => {
    if (e.target.dataset.a) rotate(+e.target.dataset.a)
  }
  $('angle').onchange = (e) => rotate(+e.target.value)
  $('prev').onclick = () => rotate(state.angle - 10)
  $('next').onclick = () => rotate(state.angle + 10)
  const lookup = installLookup({
    $,
    put,
    escape,
    BBS,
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
    popup,
    toast,
  })
  window.addEventListener('pagehide', () => {
    if (!lookup.active) remember()
  })
  dial()
  change({})
  ShipSearch.warm(ships)
})()
