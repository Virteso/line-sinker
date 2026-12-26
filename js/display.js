// Drawing the lyrics and following playback.

let view = [], ends = [], rows = [] // what is on screen: one voice in Sync, all of them in Preview

function problems(lines) { // indexes of lines whose times run backwards
  const bad = new Set()
  let prev = 0, p = 0
  lines.forEach((L, i) => {
    if (L.t == null) return
    if (L.t < (L.words.length ? prev : p)) bad.add(i)
    prev = p = L.t
    for (const w of L.words) if (w.t != null) { if (w.t < p - 0.001) bad.add(i); p = w.t }
  })
  return bad
}

function render() {
  const all = tab === 'preview', bad = problems(lines)
  view = all ? merged() : lines
  ends = view.map(lineEnd)
  rows = view.map((L, i) => {
    const l = all ? -1 : i, v = all ? voices.findIndex(x => x.includes(L)) : voice
    const pick = w => all ? audio.currentTime = L.words[w]?.t ?? L.t ?? audio.currentTime : select(l, w)
    const row = document.createElement('div')
    row.className = 'line' + (l === cur.l ? ' cur' : '') + (bad.has(l) ? ' bad' : '') + (L.words.length || L.t == null ? '' : ' end') + ' v' + v % 4
    const time = document.createElement('span')
    time.className = 'time'
    time.textContent = L.t == null ? '--:--.--' : fmt(L.t)
    if (bad.has(l)) time.title = 'This time runs backwards'
    ;(L.words.length ? time : row).onclick = () => pick(0)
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
    return row
  })
  $('list').replaceChildren(...rows)
  if (tab === 'sync') rows[cur.l]?.scrollIntoView({ block: 'center' })
  $('voices').hidden = !lines.length && voices.length < 2
  $('voices').replaceChildren(...voices.map((_, i) => {
    const b = el('button', 'Voice ' + (i + 1))
    b.setAttribute('aria-pressed', i === voice)
    b.className = 'v' + i % 4
    b.onclick = () => { takeText(); useVoice(i) }
    return b
  }), Object.assign(el('button', '+'), { title: 'Add a voice', ariaLabel: 'Add a voice', onclick: () => {
    takeText(); snap(); voices.push([]); useVoice(voices.length - 1); show('text'); $('text').focus()
  } }), Object.assign(el('button', '−'), { id: 'remove', hidden: voices.length < 2, title: 'Delete the selected voice', ariaLabel: 'Delete the selected voice', onclick: () => {
    if (!confirm(`Delete voice ${voice + 1}?`)) return
    takeText(); snap(); voices.splice(voice, 1); useVoice(Math.max(0, voice - 1)); say('Voice deleted. Undo brings it back.')
  } }))
  $('scope').hidden = voices.length < 2
  const sung = lines.filter(L => L.words.length), done = sung.filter(L => L.t != null).length
  if (sung.length) say((voices.length > 1 ? `Voice ${voice + 1}: ` : '') + `${done} of ${sung.length} lines timed` + (bad.size ? ` · ${bad.size} with times running backwards, first at ${fmt(lines[Math.min(...bad)].t)}` : ''), bad.size)
  paint(true)
}

// audio.currentTime moves in uneven steps, worst at slow speeds. While playing, this clock runs
// steadily from frame to frame and is only nudged towards it.
let clock = null, reported = 0
const clockAt = now => clock.song + (now - clock.at) / 1000 * audio.playbackRate
const resetClock = () => { clock = null; reported = audio.currentTime }
function songTime() {
  const now = performance.now(), real = audio.currentTime
  if (audio.paused || audio.seeking) return resetClock(), real
  if (!clock && real === reported) return real // not moving yet
  let song = clock ? clockAt(now) : real
  if (clock) song += (real - song) * Math.min(1, (now - clock.at) / 150)
  song = Math.max(real - 0.04, Math.min(song, real + 0.04)) // the player can stall for a moment after a jump
  clock = { song, at: now }
  return song
}

let onNow = ''
function paint(force) {
  // While playing, follow what is heard, which can be later than what is being played.
  const at = songTime(), t = at - (audio.paused ? 0 : delays.showDelay / 1000 * audio.playbackRate), on = []
  view.forEach((L, i) => {
    const active = L.words.length && L.t != null && t >= L.t && t < ends[i]
    rows[i]?.classList.toggle('on', !!active)
    if (!active) return
    on.push(i)
    const spans = rows[i].querySelectorAll('.w')
    let at = L.t
    L.words.forEach((w, n) => { at = w.t ?? at; spans[n].classList.toggle('sung', at <= t) })
  })
  if (tab === 'preview' && on.length && (force || on.join() !== onNow))
    rows[on[0]].scrollIntoView({ block: 'center', behavior: force ? 'auto' : 'smooth' })
  onNow = on.join()
  $('time').textContent = `${fmt(at)} / ${fmt(audio.duration || 0)}`
  drawStrip(t)
}
function loop() { paint(); if (!audio.paused) requestAnimationFrame(loop) }
audio.onplay = () => { following = true; loop() }
audio.onpause = audio.ondurationchange = () => { resetClock(); paint() }
audio.onseeked = () => { resetClock(); following = true; paint() }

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
  showStrip()
  if (tab === 'text') $('text').value = toLrc(true).trimStart()
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab))
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode))
  render()
}
