// Timing and changing lyrics in the Sync tab.

function splitVoice(start, end) { // moves text between the symbols to a new voice; no end symbol means the rest of the line
  if (!start) return say('Enter the symbol that starts the second voice.', true)
  const kept = [], moved = []
  let home = kept // where the last line went
  for (const L of lines) {
    if (!L.words.length) { (L.t == null ? kept : home).push(L); continue }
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
    if (go.length) moved.push({ t: go[0].t ?? (stay.length ? null : L.t), words: go })
    home = stay.length || !go.length ? kept : moved
  }
  if (!moved.length) return say(`This voice has nothing between ${start} and ${end || 'the end of a line'}.`, true)
  snap()
  voices[voice] = kept
  voices.push(moved)
  useVoice(voices.length - 1)
}

// Which old item each new one continues, as indexes or -1. Equal ones are matched in order, and an
// item that was changed continues the old one in its place.
function matches(before, after) {
  const n = before.length, m = after.length, common = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0))
  for (let i = n; i--;) for (let j = m; j--;)
    common[i][j] = before[i] === after[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
  if (n === m && after.filter((x, i) => x === before[i]).length === common[0][0]) return after.map((_, i) => i) // nothing moved
  const from = Array(m).fill(-1)
  for (let i = 0, j = 0; i < n && j < m;) {
    if (before[i] === after[j]) from[j++] = i++
    else common[i + 1][j] >= common[i][j + 1] ? i++ : j++
  }
  let at = -1
  for (let j = 0; j < m; j++) {
    if (from[j] < 0 && at + 1 < n && !from.includes(at + 1)) from[j] = at + 1
    if (from[j] >= 0) at = from[j]
  }
  return from
}

function reworded(L, text) { // the line with a new text and the times that still fit
  if (text.trim() === textOf(L)) return L
  const words = split(text), from = matches(L.words.map(w => w.s.trim()), words.map(w => w.s.trim()))
  words.forEach((w, i) => w.t = L.words[from[i]]?.t ?? null)
  return { t: words[0]?.t ?? L.t, words }
}

function takeText() { // apply edits made in the Text tab
  const text = $('text').value
  if (tab !== 'text' || text === plainView()) return
  if (/^\s*\[(\d+:\d|[a-z#]+:.*\]\s*$)|<\d+:\d|^(version|metadata|lines|plain):/im.test(text)) return useLyrics(readLyrics(text))
  const rows = text.split('\n'), from = matches(lines.map(textOf), rows.map(r => r.trim()))
  const next = rows.map((r, i) => from[i] < 0 ? { t: null, words: split(r) } : reworded(lines[from[i]], r))
  while (next.length && !next.at(-1).words.length && next.at(-1).t == null) next.pop()
  setLines(text.trim() ? next : [])
}

function editLine(l) { // turns a row of the Sync tab into a text field
  const row = rows[l], input = document.createElement('input'), remove = el('button', 'Delete')
  let open = true
  const close = change => {
    if (!open) return
    open = false
    const { scrollTop } = $('main')
    if (change) {
      snap()
      change()
      last = null
      if (l === cur.l) cur.w = 0
      changed()
    } else render()
    $('main').scrollTop = scrollTop
  }
  const save = () => close(input.value.trim() !== textOf(lines[l]) && (() => lines[l] = reworded(lines[l], input.value)))
  input.value = textOf(lines[l])
  input.ariaLabel = 'Text of this line'
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) save()
    if (e.key === 'Escape') close()
  }
  remove.onclick = () => close(() => { lines.splice(l, 1); if (l < cur.l) cur.l-- })
  row.onclick = null
  row.replaceChildren(row.firstChild, input, remove)
  input.focus()
  row.addEventListener('focusout', e => row.contains(e.relatedTarget) || save())
}

function moveLine(L, delta) {
  L.t = Math.max(0, L.t + delta)
  for (const w of L.words) if (w.t != null) w.t = Math.max(0, w.t + delta)
}

function advance() {
  if (mode === 'word' && cur.w + 1 < lines[cur.l].words.length) return cur.w++
  cur.l++
  cur.w = 0
}

// The song position when a key or button was pressed, even if the page was too busy to react at once.
const pressedAt = (e, player = audio, delay = 0) => {
  const then = e.timeStamp - delay
  return Math.max(0, player === audio && clock ? clockAt(then) : player.currentTime - (performance.now() - then) / 1000 * player.playbackRate)
}
const stampedAt = e => pressedAt(e, audio, delays.tapDelay) // the sound the press was meant for

function stamp(t) {
  if (audio.paused) return audio.src ? audio.play() : say('Open a song first.', true)
  place(t)
}

function place(t) { // times the selected word or line and moves on to the next
  const L = lines[cur.l]
  if (!L) return say('Every line is done. Check it in Preview.')
  snap()
  if (mode === 'line') {
    if (L.t == null) L.t = t
    else moveLine(L, t - L.t)
  } else {
    if (L.words.length) L.words[cur.w].t = t
    if (cur.w === 0 || L.t == null) L.t = t
  }
  last = { ...cur }
  advance()
  requestAnimationFrame(changed) // drawing is slow, so it waits until the stamp is done
}

// Adds an empty line. While playing it goes after the line stamped last and gets the time, so that line ends there.
// While paused it goes below the selected line, to be stamped later. An empty line that is already there is used.
function newLine(t) {
  const playing = !audio.paused, l = playing && last ? last.l : Math.min(cur.l, lines.length - 1), at = l + 1
  if (!lines[l]?.words.length) return say(lines[l] ? 'This line is already empty.' : 'Add some lyrics first.', true)
  snap()
  if (!lines[at] || lines[at].words.length) {
    lines.splice(at, 0, { t: null, words: [] })
    if (cur.l >= at) cur.l++
  }
  if (playing) {
    lines[at].t = t
    last = { l: at, w: 0 }
    if (cur.l === at) advance()
  } else cur = { l: at, w: 0 }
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
  last = null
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
  const l = cur.l + d
  if (lines[l]) { cur = { l, w: 0 }; last = null; render() }
}
