// Buttons, keyboard shortcuts and startup. Loaded last.

const on = (id, func) => $(id).onclick = func

on('open', () => $('file').click())
on('import', () => $('lyrics').click())
$('lyrics').onchange = $('file').onchange = e => { openFiles([...e.target.files]); e.target.value = '' }
on('swap', () => { [$('title').value, $('artist').value] = [$('artist').value, $('title').value]; store() })
on('find', find); on('publish', publish); on('save', save); on('undo', doUndo)
for (const [id, func] of [['stamp', stamp], ['end', endLine]]) { // on press, as a click only comes on release
  $(id).onpointerdown = e => e.button || func(pressedAt(e))
  $(id).onclick = e => e.detail || func(pressedAt(e)) // pressed with the keyboard
}
on('less', () => nudge(-0.05)); on('more', () => nudge(0.05))
on('shift', () => { const d = $('ms').value / 1000; snap(); lines.forEach(L => L.t != null && moveLine(L, d)); changed() })
on('clear', () => { snap(); lines.forEach(L => { L.t = L.end = null; L.words.forEach(w => w.t = null) }); cur = { l: 0, w: 0 }; last = null; changed(); say('Timings cleared. Undo brings them back.') })
on('split', () => splitVoice($('splitStart').value.trim(), $('splitEnd').value.trim()))
on('remove', () => { snap(); voices.splice(voice, 1); useVoice(Math.max(0, voice - 1)); say('Voice removed. Undo brings it back.') })
on('dialogClose', () => $('dialog').close())
function setSpeed(value) { // the slider keeps the value between 0.25 and 2
  if (value) $('speed').value = value
  audio.playbackRate = $('speed').value
  $('speedText').value = audio.playbackRate.toFixed(2)
}
$('speed').oninput = e => setSpeed(e.target.value)
$('speedText').onchange = e => { setSpeed(parseFloat(e.target.value.replace(',', '.'))); e.target.blur() }
for (const k of ['title', 'artist', 'album']) $(k).onchange = store
$('text').onchange = takeText
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => show(b.dataset.tab))
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
  takeText()
  mode = b.dataset.mode
  $('format').value = mode
  cur.w = 0
  last = null
  show(tab)
})
// Mouse clicks shouldn't leave focus on a control, or Space would press it again instead of stamping.
document.addEventListener('click', e => { if (e.detail && e.target.closest('button, audio')) document.activeElement.blur() })
audio.addEventListener('focus', () => audio.blur())
$('speed').addEventListener('pointerup', e => e.target.blur())

document.addEventListener('keydown', e => {
  const t = pressedAt(e)
  if (e.ctrlKey || e.metaKey || e.altKey || tab === 'text' || $('dialog').open || e.target.closest('input, textarea, select, button')) return
  const toggle = () => audio.paused ? audio.src && audio.play() : audio.pause()
  const keys = { ArrowLeft: () => audio.currentTime -= 3, ArrowRight: () => audio.currentTime += 3, p: toggle, ' ': toggle }
  if (tab === 'sync') Object.assign(keys, {
    ' ': () => e.repeat || stamp(t), e: () => endLine(t), Backspace: doUndo, ',': () => nudge(-0.05), '.': () => nudge(0.05),
    ArrowUp: () => stepLine(-1), ArrowDown: () => stepLine(1),
    Enter: () => lines[cur.l] && select(cur.l, cur.w)
  })
  const f = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]
  if (f) { e.preventDefault(); f() }
})
document.addEventListener('dragover', e => e.preventDefault())
document.addEventListener('drop', e => { e.preventDefault(); openFiles([...e.dataTransfer.files]) })

for (const k of ['title', 'artist', 'album']) $(k).value = localStorage[k] || ''
voices = (localStorage.lrc || '').split(VOICE_BREAK).map(v => parseLrc(v).lines)
lines = voices[0]
$('text').value = lines.length ? toLrc(true) : ''
show(lines.length ? 'sync' : 'text')
if (!lines.length) say('Open a song, then paste lyrics or find them on LRCLIB.')
