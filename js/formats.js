// Reading and writing LRC, Lyricsfile and plain text.

const stampRe = /\[(\d+):(\d+(?:[.:]\d+)?)\]/g
const secs = (m, s) => m * 60 + parseFloat(s.replace(':', '.'))
const fmt = t => {
  const c = Math.round(t * 100), p = n => String(n).padStart(2, '0')
  return p(Math.floor(c / 6000)) + ':' + p(Math.floor(c / 100) % 60) + '.' + p(c % 100)
}
const textOf = L => L.words.map(w => w.s).join('').trim()

function split(text) { // "ohjad - härjal": a lone "-" joins the word before it
  const out = []
  for (const s of text.match(/\S+\s*/g) || [])
    if (out.length && !/[\p{L}\p{N}]/u.test(s)) out.at(-1).s += s
    else out.push({ s, t: null })
  return out
}

function parseWords(body) { // "<00:01.00>word <00:02.00> word"
  const words = []
  let end = null
  body.split(/(?=<\d+:\d+(?:[.:]\d+)?>)/).forEach(part => {
    const m = part.match(/^<(\d+):(\d+(?:[.:]\d+)?)>/)
    const rest = m ? part.slice(m[0].length) : part
    if (/^\s/.test(rest) && words.length && !/\s$/.test(words.at(-1).s)) words.at(-1).s += ' '
    const add = split(rest)
    if (m && add.length) add[0].t = secs(m[1], m[2])
    if (m && !add.length) end = secs(m[1], m[2])
    words.push(...add)
  })
  return { words, end }
}

function parseLrc(text) {
  const out = [], meta = {}, marks = new Set()
  let repeated = false
  for (const raw of text.trim().split(/\r?\n/)) {
    const tag = raw.match(/^\[([a-z#]+):(.*)\]\s*$/i)
    if (tag) { meta[tag[1].toLowerCase()] = tag[2].trim(); continue }
    const head = raw.match(/^\s*(?:\[\d+:\d+(?:[.:]\d+)?\]\s*)*/)[0]
    const times = [...head.matchAll(stampRe)].map(m => secs(m[1], m[2]))
    const { words, end } = parseWords(raw.slice(head.length))
    if (!words.length) {
      const prev = out.at(-1)
      if (!times.length || !prev || prev.words.length || prev.t == null) out.push({ t: times[0] ?? null, words: [] })
      continue
    }
    if (times.length > 1) repeated = true
    for (const t of times.length ? times : [words[0].t]) out.push({ t, words: words.map(w => ({ ...w })) })
    if (end != null && times.length < 2) { // a time after the last word is the end of the line
      const mark = { t: end, words: [] }
      marks.add(mark)
      out.push(mark)
    }
  }
  // An end that just meets the next line needs no line of its own.
  for (const m of marks) {
    const i = out.indexOf(m)
    if (out.slice(i + 1).find(L => L.t != null)?.t < m.t + 0.05) out.splice(i, 1)
  }
  while (out.length && !out[0].words.length) out.shift()
  return { meta, lines: repeated ? out.filter(L => L.words.length || L.t != null).sort((a, b) => a.t - b.t) : out }
}

function toLrc(byWord, src = lines) {
  return src.map(L => {
    const time = L.t == null ? '' : `[${fmt(L.t)}]`
    if (!L.words.length) return time
    return time + (time && ' ') + (byWord ? L.words.map(w => (w.t == null ? '' : `<${fmt(w.t)}>`) + w.s).join('').trim() : textOf(L))
  }).join('\n').trim() + '\n'
}

const plain = src => src.map(textOf).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'

function merged() { // all voices as one list: the first voice, with the others slotted in by time
  const out = [...voices[0]]
  for (const L of voices.slice(1).flat()) {
    if (!L.words.length && L.t == null) continue
    let i = L.t == null ? -1 : out.findIndex(n => n.t != null && n.t > L.t)
    if (i < 0) i = out.length
    else while (i && !out[i - 1].words.length && out[i - 1].t == null) i--
    out.splice(i, 0, L)
  }
  // A line can't be ended here if another voice has started since, as that would end the other one too.
  return out.filter((L, i) => {
    if (L.words.length || L.t == null) return true
    const before = out.slice(0, i).findLast(n => n.words.length && n.t != null)
    return !before || voices.find(v => v.includes(L)).includes(before)
  })
}

function toYaml(src) {
  const q = s => `'${s.replaceAll("'", "''")}'`, ms = t => Math.round(t * 1000)
  let y = `version: '1.0'\nmetadata:\n  title: ${q($('title').value)}\n  artist: ${q($('artist').value)}\n`
  if ($('album').value) y += `  album: ${q($('album').value)}\n`
  if (audio.duration) y += `  duration_ms: ${ms(audio.duration)}\n`
  y += '  instrumental: false\n'
  const timed = src.filter(L => L.words.length && L.t != null).sort((a, b) => a.t - b.t)
  y += timed.length ? 'lines:\n' : 'lines: []\n'
  for (const L of timed) {
    y += `- text: ${q(textOf(L))}\n  start_ms: ${ms(L.t)}\n`
    const end = lineEnd(L)
    if (end < Infinity) y += `  end_ms: ${ms(end)}\n`
    if (!L.words.some(w => w.t != null)) continue
    const words = []
    for (const w of L.words)
      if (w.t == null && words.length) words.at(-1).s += w.s
      else words.push({ s: w.s, t: w.t ?? L.t })
    words.at(-1).s = words.at(-1).s.trimEnd()
    y += '  words:\n' + words.map(w => `  - text: ${q(w.s)}\n    start_ms: ${ms(w.t)}\n`).join('')
  }
  return y + 'plain: |\n' + plain(src).trimEnd().split('\n').map(l => l && '  ' + l).join('\n') + '\n'
}

function parseYaml(y) { // the lines/words part of a Lyricsfile, as a list of voices
  const rows = y.split(/\r?\n/), out = []
  let i = rows.findIndex(r => /^lines:/.test(r)), col = null, line, word
  if (i < 0) return []
  while (++i < rows.length && !/^[a-z_]+:/.test(rows[i])) {
    const m = rows[i].match(/^(\s*)(- +)?(text|start_ms|end_ms):\s*(.*)$/)
    const other = rows[i].match(/^(\s*)- +words:/)
    if (other) { col ??= other[1].length + 2; line = {}; line.words = []; out.push(line); continue }
    if (!m) continue
    const c = m[1].length + (m[2] || '').length
    col ??= c
    if (m[2] && c === col) out.push(line = { words: [] })
    if (m[2] && c > col) line.words.push(word = {})
    let v = m[4].trim()
    if (/^[>|][-+\d]*$/.test(v)) {
      const block = []
      while (i + 1 < rows.length && rows[i + 1].match(/^\s*/)[0].length > c) block.push(rows[++i].trim())
      v = block.join(' ')
    } else if (v[0] === "'") v = v.slice(1, -1).replaceAll("''", "'")
    else if (v[0] === '"') try { v = JSON.parse(v) } catch { v = v.slice(1, -1) }
    ;(c === col ? line : word)[m[3]] = v
  }
  // The format has no voices, only lines that overlap. A line that starts well before
  // the previous one ends goes to the next voice that is free.
  const found = []
  for (const L of out) {
    const words = L.words.length ? L.words.map(w => ({ s: String(w.text ?? ''), t: w.start_ms != null ? w.start_ms / 1000 : null })) : split(L.text || '')
    if (L.start_ms == null || !words.length) continue
    const line = { t: L.start_ms / 1000, end: L.end_ms != null ? L.end_ms / 1000 : null, words }
    const free = found.find(v => (v.at(-1).end ?? 0) - line.t < 0.5)
    free ? free.push(line) : found.push([line])
  }
  // Ends become empty lines, except those that just meet the next line.
  return found.map(v => v.flatMap(({ t, end, words }, i) =>
    end == null || end > v[i + 1]?.t - 0.05 ? { t, words } : [{ t, words }, { t: end, words: [] }]))
}

function readLyrics(text) { // any supported file, as {meta, voices}
  text = text.replace(/^\uFEFF/, '')
  if (!/^(version|metadata|lines|plain):/m.test(text)) {
    const { meta, lines } = parseLrc(text)
    return { meta, voices: [lines] }
  }
  const value = re => {
    const v = text.match(re)?.[1].trim() || ''
    if (v[0] === '"') try { return JSON.parse(v) } catch {}
    return v[0] === "'" ? v.slice(1, -1).replaceAll("''", "'") : v
  }
  const meta = { ti: value(/^ +title:(.*)$/m), ar: value(/^ +artist:(.*)$/m), al: value(/^ +album:(.*)$/m) }
  const voices = parseYaml(text)
  if (!voices.length) { // not synced yet: use the plain text
    const block = text.match(/^plain: *[|>][-+\d]*[^\n]*\n((?:[ \t]+.*(?:\n|$)|\r?\n)*)/m)
    voices.push(parseLrc(block ? block[1].replace(/^[ \t]+/gm, '') : value(/^plain:(.*)$/m)).lines)
  }
  return { meta, voices }
}
