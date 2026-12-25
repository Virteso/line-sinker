// Timing and changing lyrics in the Sync tab.

function splitVoice(start, end) { // moves text between the symbols to a new voice; no end symbol means the rest of the line
  if (!start) return say('Enter the symbol that starts the second voice.', true)
  const kept = [], moved = []
  for (const L of lines) {
    const stay = [], go = []
    let inside = false
    for (const w of L.words) {
      let { s, t } = w
      while (s) {
        const symbol = inside ? end : start, i = symbol ? s.indexOf(symbol) : -1
        const piece = i < 0 ? s : s.slice(0, i), list = inside ? go : stay
        if (piece === w.s || /[\p{L}\p{N}]/u.test(piece)) {
          list.push({ s: inside && i >= 0 ? piece + ' ' : piece, t })
          t = null // only the first piece of a cut word keeps its time
        } else if (list.length) list.at(-1).s = list.at(-1).s.trimEnd() + piece
        if (i < 0) break
        s = s.slice(i + symbol.length)
        inside = !inside
      }
    }
    if (stay.length || !go.length) kept.push({ ...L, t: go.length ? stay[0].t ?? L.t : L.t, words: stay })
    if (go.length) moved.push({ t: go[0].t, end: null, words: go })
  }
  if (!moved.length) return say(`This voice has nothing between ${start} and ${end || 'the end of a line'}.`, true)
  snap()
  voices[voice] = kept
  voices.push(moved)
  useVoice(voices.length - 1)
}

function moveLine(L, delta) {
  L.t = Math.max(0, L.t + delta)
  if (L.end != null) L.end = Math.max(0, L.end + delta)
  for (const w of L.words) if (w.t != null) w.t = Math.max(0, w.t + delta)
}

function advance() {
  if (mode === 'word' && cur.w + 1 < lines[cur.l].words.length) return cur.w++
  do cur.l++; while (lines[cur.l] && !lines[cur.l].words.length)
  cur.w = 0
}

// The song position when a key or button was pressed, even if the page was too busy to react at once.
const pressedAt = e => Math.max(0, audio.currentTime - (performance.now() - e.timeStamp) / 1000 * audio.playbackRate)

function stamp(t) {
  if (audio.paused) return audio.src ? audio.play() : say('Open a song first.', true)
  const L = lines[cur.l]
  if (!L) return say('Every line is done. Check it in Preview.')
  snap()
  if (mode === 'line') {
    if (L.t == null) L.t = t
    else moveLine(L, t - L.t)
  } else {
    L.words[cur.w].t = t
    if (cur.w === 0 || L.t == null) L.t = t
  }
  if (L.end != null && L.end <= t) L.end = null
  last = { ...cur }
  advance()
  requestAnimationFrame(changed) // drawing is slow, so it waits until the stamp is done
}

function endLine(t) {
  const L = last && lines[last.l]
  if (!L || L.t == null || t <= L.t) return say('Stamp a line first, then press E when its singing stops.', true)
  snap()
  L.end = t
  changed()
}

function nudge(delta) {
  const p = item(cur)?.t != null ? cur : last, it = item(p)
  if (it?.t == null) return
  snap()
  const L = lines[p.l]
  if (mode === 'line') moveLine(L, delta)
  else {
    it.t = Math.max(0, it.t + delta)
    if (p.w === 0) L.t = it.t
  }
  changed()
}

function select(l, w) {
  cur = { l, w: mode === 'word' ? w : 0 }
  render()
  if (!audio.src) return say('Open a song first.', true)
  const from = leadIn(l, item(cur)?.t)
  if (from != null) audio.currentTime = from
  audio.play()
}

function leadIn(l, t) { // where to start playing so there is time to hear the selected item coming
  const before = lines.slice(0, l).findLast(L => L.t != null)?.t
  if (t == null) return lines[l].t ?? before // not timed yet: start from the last thing that is
  return before <= t && t - before <= 5 ? before : Math.max(0, t - 3)
}

function stepLine(d) {
  let l = cur.l + d
  while (lines[l] && !lines[l].words.length) l += d
  if (lines[l]) { cur = { l, w: 0 }; render() }
}
