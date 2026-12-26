// Measuring how late sound and taps are on this computer.

// In milliseconds. showDelay: how long after its place in the song a sound is heard, compared to the screen.
// tapDelay: how late a press lands after the sound it was meant for.
const delays = { showDelay: +localStorage.showDelay || 0, tapDelay: +localStorage.tapDelay || 0 }
const BEAT = 0.4, BAR = BEAT * 4, WARMUP = 1, TAPS = 6, STEADY = 15 // ms the latest presses may vary by
let clicks = null, taps = null

function clickTrack() { // 32 bars as a WAV file, so the clicks take the same path to your ears as a song
  const rate = 48000, n = Math.round(rate * BAR * 32), wav = new DataView(new ArrayBuffer(44 + n * 2))
  const text = (at, s) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt()))
  text(0, 'RIFF'); wav.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); wav.setUint32(16, 16, true)
  wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true)
  wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); text(36, 'data'); wav.setUint32(40, n * 2, true)
  for (let beat = 0; beat < 128; beat++) {
    const fourth = beat % 4 === 3, first = Math.round(beat * BEAT * rate)
    for (let i = 0; i < rate * 0.04; i++) { // a cosine is loudest at its very first sample, so there is no lead-in
      const t = i / rate
      wav.setInt16(44 + (first + i) * 2, (fourth ? 30000 : 15000) * Math.exp(-t * 150) * Math.cos(2 * Math.PI * (fourth ? 2400 : 1600) * t), true)
    }
  }
  return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
}

function setDelay(name, ms) {
  delays[name] = Math.min(1000, Math.max(-500, Math.round(ms) || 0))
  try { localStorage[name] = delays[name] } catch {}
  for (const e of document.querySelectorAll(`[data-delay=${name}]`)) e.value = delays[name]
}

const mean = a => a.reduce((x, y) => x + y) / a.length
const lateBy = ms => `${Math.abs(Math.round(ms))} ms ${ms < 0 ? 'early' : 'late'}`

function calibrate() {
  audio.pause()
  const field = (name, props) => {
    const e = Object.assign(document.createElement('input'), props, { value: delays[name] })
    e.dataset.delay = name
    e[props.type === 'range' ? 'oninput' : 'onchange'] = () => setDelay(name, e.value)
    return e
  }
  const row = (...kids) => Object.assign(el('p', '', ...kids), { className: 'group' })
  const number = (name, label) => field(name, { type: 'number', step: 5, ariaLabel: label })
  const showButton = el('button', 'Start'), tapButton = el('button', 'Start'), result = el('p', '')
  const bars = Object.assign(el('div', '', ...'1234'.split('').map(n => el('span', n))), { className: 'bars' })
  result.role = 'status'

  const stop = () => {
    clicks?.pause()
    taps = null
    result.textContent = ''
    showButton.textContent = tapButton.textContent = 'Start'
    for (const b of bars.children) b.className = ''
  }
  const toggle = (button, tapping) => {
    const running = button.textContent === 'Stop'
    stop()
    if (running) return
    clicks ??= Object.assign(new Audio(clickTrack()), { loop: true })
    clicks.volume = audio.volume
    clicks.currentTime = 0
    clicks.play()
    button.textContent = 'Stop'
    if (tapping) { taps = []; result.textContent = 'Press Space on every fourth beat.' }
    draw()
  }
  const draw = () => {
    if (clicks.paused) return
    const beat = ((clicks.currentTime - delays.showDelay / 1000) / BEAT % 4 + 4) % 4
    ;[...bars.children].forEach((b, i) => b.className = i === Math.floor(beat) && beat % 1 < 0.5 ? 'lit' : '')
    requestAnimationFrame(draw)
  }
  const tap = e => {
    // Step 1 found how late the sound is, so a press for the fourth beat is expected around then.
    const expected = delays.showDelay / 1000
    const off = ((pressedAt(e, clicks) - BEAT * 3 - expected) % BAR + BAR * 1.5) % BAR - BAR / 2, late = expected + off
    if (Math.abs(off) > BEAT * 0.75) return result.textContent = 'Press only on the fourth beat.'
    taps.push(late * 1000)
    const latest = taps.slice(WARMUP).slice(-TAPS)
    result.textContent = `${latest.length ? `Press ${taps.length - WARMUP}` : 'Warming up'} · ${lateBy(late * 1000)}`
    if (latest.length < TAPS) return
    // Goes on until the latest presses agree. The earliest and latest of them are left out, so one bad press doesn't matter.
    const middle = latest.toSorted((x, y) => x - y).slice(1, -1), delay = mean(middle)
    const spread = Math.round(mean(middle.map(x => Math.abs(x - delay))))
    if (spread > STEADY) return result.textContent += ` · varying by ${spread} ms, stops at ${STEADY} ms or less`
    stop()
    setDelay('tapDelay', delay)
    result.textContent = `Saved. You press ${lateBy(delay)}, usually within ${spread} ms of that.`
  }
  // On the document, as clicking Start leaves nothing in the dialog focused.
  const onKey = e => {
    if (e.key !== ' ' || !taps) return
    e.preventDefault()
    if (!e.repeat) tap(e)
  }

  showButton.onclick = () => toggle(showButton, false)
  tapButton.onclick = () => toggle(tapButton, true)
  document.addEventListener('keydown', onKey)
  $('dialog').addEventListener('close', () => { stop(); document.removeEventListener('keydown', onKey) }, { once: true })

  $('dialogBody').replaceChildren(el('h2', 'Calibrate'),
    el('p', 'Use the headphones or speakers you sync with. Bluetooth needs its own calibration.'), bars,
    el('h2', '1. Screen'), el('p', 'Move the slider until the bars light up exactly on the clicks.'),
    row(showButton, field('showDelay', { type: 'range', min: -200, max: 600, step: 5, ariaLabel: 'Screen delay' }), number('showDelay', 'Screen delay in milliseconds'), 'ms'),
    el('h2', '2. Presses'), el('p', 'Press Space on every fourth beat, when the wide bar lights up, until your presses are consistent. New stamps are then corrected by the result.'),
    row(tapButton, number('tapDelay', 'Press delay in milliseconds'), 'ms'), result)
  $('dialog').showModal()
}
