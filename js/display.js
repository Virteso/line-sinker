// Drawing the lyrics and following playback.

let view = [], ends = [] // what is on screen: one voice in Sync, all of them in Preview

function problems(lines) { // indexes of lines whose times run backwards
  const bad = new Set()
  let prev = 0
  lines.forEach((L, i) => {
    if (L.t == null) return
    if (L.t < prev) bad.add(i)
    prev = L.t
    let p = L.t
    for (const w of L.words) if (w.t != null) { if (w.t < p - 0.001) bad.add(i); p = w.t }
  })
  return bad
}

function render() {
  const all = tab === 'preview', bad = problems(lines)
  view = all ? merged() : lines
  ends = view.map(lineEnd)
  $('list').replaceChildren(...view.map((L, i) => {
    const l = all ? -1 : i, v = all ? voices.findIndex(x => x.includes(L)) : voice
    const pick = w => all ? audio.currentTime = L.words[w].t ?? L.t ?? audio.currentTime : select(l, w)
    const row = document.createElement('div')
    row.className = 'line' + (l === cur.l ? ' cur' : '') + (bad.has(l) ? ' bad' : '') + ' v' + v % 4
    if (!L.words.length) return row
    const time = document.createElement('span')
    time.className = 'time'
    time.textContent = L.t == null ? '--:--.--' : fmt(L.t)
    if (bad.has(l)) time.title = 'This time runs backwards'
    time.onclick = () => pick(0)
    const words = document.createElement('span')
    words.className = 'words'
    L.words.forEach((w, i) => {
      const s = document.createElement('span'), body = w.s.trimEnd()
      s.className = 'w' + (w.t != null ? ' timed' : '') + (mode === 'word' && l === cur.l && i === cur.w ? ' cur' : '')
      s.textContent = body
      if (w.t != null) s.title = fmt(w.t)
      s.onclick = () => pick(i)
      words.append(s, w.s.slice(body.length))
    })
    row.append(time, words)
    if (L.end != null) {
      const e = document.createElement('span')
      e.className = 'end'
      e.textContent = 'ends ' + fmt(L.end)
      row.append(e)
    }
    return row
  }))
  if (tab === 'sync') $('list').children[cur.l]?.scrollIntoView({ block: 'center' })
  $('voices').hidden = !lines.length && voices.length < 2
  $('voices').replaceChildren(...voices.map((_, i) => {
    const b = el('button', 'Voice ' + (i + 1))
    b.setAttribute('aria-pressed', i === voice)
    b.className = 'v' + i % 4
    b.onclick = () => { takeText(); useVoice(i) }
    return b
  }), Object.assign(el('button', '+'), { title: 'Add a voice', ariaLabel: 'Add a voice', onclick: () => {
    takeText(); snap(); voices.push([]); useVoice(voices.length - 1); show('text'); $('text').focus()
  } }))
  $('remove').hidden = $('scope').hidden = voices.length < 2
  const sung = lines.filter(L => L.words.length), done = sung.filter(L => L.t != null).length
  if (sung.length) say((voices.length > 1 ? `Voice ${voice + 1}: ` : '') + `${done} of ${sung.length} lines timed` + (bad.size ? ` · ${bad.size} with times running backwards, first at ${fmt(lines[Math.min(...bad)].t)}` : ''), bad.size)
  paint(true)
}

let onNow = ''
function paint(force) {
  const t = audio.currentTime, rows = $('list').children, on = []
  view.forEach((L, i) => {
    const active = L.t != null && t >= L.t && t < ends[i]
    rows[i]?.classList.toggle('on', active)
    if (!active) return
    on.push(i)
    const spans = rows[i].querySelectorAll('.w')
    let at = L.t
    L.words.forEach((w, n) => { at = w.t ?? at; spans[n].classList.toggle('sung', at <= t) })
  })
  if (tab === 'preview' && on.length && (force || on.join() !== onNow))
    rows[on[0]].scrollIntoView({ block: 'center', behavior: force ? 'auto' : 'smooth' })
  onNow = on.join()
}
function loop() { paint(); if (!audio.paused) requestAnimationFrame(loop) }
audio.onplay = loop
audio.onseeked = () => paint()

function takeText() { // apply edits made in the Text tab
  if (tab === 'text' && $('text').value.trim() !== toLrc(true).trim()) setLines(parseLrc($('text').value).lines)
}

function show(next) {
  takeText()
  tab = next
  document.body.className = tab
  $('text').hidden = tab !== 'text'
  $('list').hidden = tab === 'text'
  $('tools').hidden = tab !== 'sync'
  if (tab === 'text') $('text').value = toLrc(true).trimStart()
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab))
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode))
  render()
}
