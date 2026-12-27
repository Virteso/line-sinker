// What is being edited: the voices, undo history and autosave.

const $ = id => document.getElementById(id), audio = $('audio')
// A line is {t, words: [{s, t}]}, in seconds or null. A line without words is empty: with a time, the line before it ends there.
// Each voice is its own list of lines; `lines` is always voices[voice], the one being edited.
let voices = [[]], voice = 0, lines = voices[0], cur = { l: 0, w: 0 }, last = null, undo = [], tab = 'text', mode = 'word', base = ''

function lineEnd(L) {
  const own = voices.find(v => v.includes(L)) || lines
  const after = own.reduce((e, n) => n.t != null && n.t > L.t && !(n.t >= e?.t) ? n : e, null), next = after?.t ?? Infinity
  if (after && !after.words.length) return next
  // With several voices, one that goes quiet shouldn't stay lit until its next line.
  return voices.length > 1 ? Math.min(next, Math.max(L.t, ...L.words.map(w => w.t ?? 0)) + 5) : next
}
const say = (text, bad) => { $('msg').textContent = text; $('msg').className = bad ? 'bad' : '' }
const item = p => p && lines[p.l] && (mode === 'word' && lines[p.l].words.length ? lines[p.l].words[p.w] : lines[p.l])
const snap = () => { undo.push({ voices: structuredClone(voices), voice, cur: { ...cur } }); if (undo.length > 300) undo.shift() }

const VOICE_BREAK = '\n[next voice]\n'
function store() {
  try {
    localStorage.lrc = voices.map(v => toLrc(true, v)).join(VOICE_BREAK)
    for (const k of ['title', 'artist', 'album']) localStorage[k] = $(k).value
  } catch {}
}
const plainView = () => lines.map(textOf).join('\n')
function changed() { $('text').value = plainView(); store(); render() }

function setLines(next, ...more) { // replaces the current voice; more voices are added after the last
  snap()
  voices[voice] = next
  voices.push(...more)
  useVoice(voice)
}

function useVoice(i) {
  voice = i
  lines = voices[i]
  last = null
  const l = lines.findIndex(L => L.words.length && (L.t == null || mode === 'word' && L.words.every(w => w.t == null)))
  cur = { l: Math.max(0, l), w: 0 }
  changed()
}

function doUndo() {
  const u = undo.pop()
  if (!u) return say('Nothing to undo.')
  voices = u.voices
  voice = u.voice
  lines = voices[voice]
  cur = u.cur
  last = null
  changed()
}
