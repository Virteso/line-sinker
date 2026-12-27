// The spectrogram strip in the Sync tab, with a marker for every timed word or line of the current voice.

const strip = $('strip'), RATE = 16000 // samples per second
let samples = null, wanted = localStorage.spectrogram !== 'false'
let stripStart = 0, stripSpan = 10, stripNow = 0, following = true, drag = null
let stillUntil = 0, drawnAt = 0 // the picture doesn't move by itself right after the mouse was used on it

function showStrip(visible = wanted) {
  wanted = visible
  try { localStorage.spectrogram = wanted } catch {}
  $('spectral').setAttribute('aria-pressed', wanted)
  strip.hidden = !wanted || tab !== 'sync' || !samples
}

async function loadStrip(file) {
  const song = audio.src
  samples = null
  showStrip()
  try {
    const buffer = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer())
    if (audio.src !== song) return // another song was opened meanwhile
    samples = buffer.getChannelData(0)
    if (buffer.numberOfChannels > 1) { // voices are usually in both channels
      const right = buffer.getChannelData(1)
      samples = samples.map((v, i) => (v + right[i]) / 2)
    }
    stripStart = 0
    following = true
    showStrip()
    paint()
  } catch { say('This song can be played, but its spectrogram could not be read.', true) }
}

const stripLength = () => samples.length / RATE
const timeAt = x => stripStart + x / strip.clientWidth * stripSpan
const scrollStrip = start => { stripStart = Math.max(0, Math.min(start, stripLength() - stripSpan)) }

function markers() {
  const out = []
  lines.forEach((L, l) => {
    if (L.t == null) return
    if (mode === 'line' || !L.words.length) out.push({ l, w: 0, t: L.t, text: textOf(L), move: t => moveLine(L, t - L.t) })
    else L.words.forEach((word, w) => word.t != null && out.push({ l, w, t: word.t, text: word.s.trim(), move: t => { word.t = t; if (!w) L.t = t } }))
  })
  return out
}

function markerAt(x) { // the closest one within 5 pixels
  const far = m => Math.abs((m.t - stripStart) / stripSpan * strip.clientWidth - x)
  const m = markers().reduce((a, b) => a && far(a) <= far(b) ? a : b, null)
  return m && far(m) <= 5 ? m : null
}

function drawStrip(now = stripNow) {
  stripNow = now
  if (strip.hidden) return
  const inView = () => now >= stripStart && now <= stripStart + stripSpan
  const time = performance.now(), passed = Math.min(50, time - drawnAt) / 1000
  drawnAt = time
  if (following && !drag) {
    const ahead = now - stripSpan * 2 / 3 - stripStart
    // While playing, the line stops at two thirds and the picture moves instead. It glides there if the line was further.
    if (!audio.paused && ahead > 0 && ahead < stripSpan) {
      if (time > stillUntil) scrollStrip(stripStart + Math.min(ahead, passed * Math.max(stripSpan * 1.5, ahead * 4)))
    } else if (!inView() && time > stillUntil) scrollStrip(now - stripSpan * 0.1) // turn the page
  }
  if (inView()) following = true

  const W = strip.clientWidth, H = strip.clientHeight, dpr = devicePixelRatio, g = strip.getContext('2d')
  if (strip.width !== Math.round(W * dpr) || strip.height !== Math.round(H * dpr)) { strip.width = Math.round(W * dpr); strip.height = Math.round(H * dpr) }
  strip.className = 'v' + voice % 4
  // Canvas can't read CSS variables, so style.css puts the colours on properties it can.
  const { caretColor: hot, outlineColor: fg, textDecorationColor: end } = getComputedStyle(strip)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, W, H)
  g.font = '12px system-ui, sans-serif'
  drawSpectrogram(g, samples, stripStart, stripSpan, 18, W, H - 18, fg)
  for (const m of markers().sort((a, b) => a.t - b.t)) {
    const x = (m.t - stripStart) / stripSpan * W
    if (x < -200 || x > W) continue
    const chosen = m.l === cur.l && m.w === cur.w
    if (m.text) g.clearRect(x, 0, W, 18) // a long word gives way to the next one
    g.fillStyle = m.text ? hot : end
    g.fillRect(x - (chosen ? 1 : 0), m.text ? 0 : 18, chosen ? 3 : m.text ? 1.5 : 2, H)
    g.fillStyle = chosen ? hot : fg
    g.fillText(m.text, x + 4, 13)
  }
  g.fillStyle = fg
  g.fillRect((now - stripStart) / stripSpan * W - 1, 18, 2, H)
}

function zoomStrip(factor, x = (stripNow - stripStart) / stripSpan * strip.clientWidth) { // keeps the time at x in place
  if (strip.hidden) return
  if (x < 0 || x > strip.clientWidth) x = strip.clientWidth / 2
  const t = timeAt(x)
  stripSpan = Math.min(stripLength(), Math.max(1, stripSpan * factor))
  scrollStrip(t - x / strip.clientWidth * stripSpan)
  if (audio.paused) following = false // while playing, the view returns to the line if that ended up outside
  drawStrip()
}

strip.onwheel = e => {
  e.preventDefault()
  stillUntil = performance.now() + 1500
  const by = (e.deltaY || e.deltaX) * (e.deltaMode ? 30 : 1)
  if (e.ctrlKey) return zoomStrip(1.002 ** by, e.offsetX)
  scrollStrip(stripStart + by / 1000 * stripSpan)
  if (audio.paused) following = false
  drawStrip()
}
strip.onpointerdown = e => {
  if (e.button) return
  strip.setPointerCapture(e.pointerId)
  stillUntil = performance.now() + 600 // so both presses of a double-click hit the same spot
  drag = { x: e.offsetX, marker: markerAt(e.offsetX), moved: false }
}
strip.onpointermove = e => {
  if (!drag) return strip.style.cursor = markerAt(e.offsetX) ? 'ew-resize' : 'crosshair'
  if (!drag.marker || !drag.moved && Math.abs(e.offsetX - drag.x) < 3) return
  if (!drag.moved) { snap(); drag.moved = true }
  drag.marker.move(Math.max(0, Math.min(timeAt(e.offsetX), stripLength())))
  drawStrip()
}
strip.onpointerup = e => {
  if (!drag) return
  const { marker, moved } = drag
  drag = null
  if (marker) { cur = { l: marker.l, w: marker.w }; last = null }
  if (moved) changed()
  else {
    if (marker) render()
    audio.currentTime = marker ? marker.t : timeAt(e.offsetX)
  }
}
strip.onpointercancel = () => { if (drag?.moved) changed(); drag = null }
strip.ondblclick = e => { if (!markerAt(e.offsetX)) place(timeAt(e.offsetX)) }
new ResizeObserver(() => drawStrip()).observe(strip)
