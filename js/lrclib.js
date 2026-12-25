// Searching and publishing on LRCLIB.

const el = (tag, text, ...kids) => { const e = document.createElement(tag); e.textContent = text; e.append(...kids); return e }
const mmss = s => Math.floor(s / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0')

async function find() {
  const title = $('title').value.trim()
  if (!title) return say('Enter a title to search for.', true)
  const q = new URLSearchParams({ track_name: title })
  if ($('artist').value.trim()) q.set('artist_name', $('artist').value.trim())
  $('dialogBody').replaceChildren(el('h2', 'Searching LRCLIB…'))
  $('dialog').showModal()
  try {
    const r = await fetch('https://lrclib.net/api/search?' + q, { headers: { 'Lrclib-Client': 'line-sinker v1.0 (https://github.com/Virteso/line-sinker)' } })
    if (!r.ok) throw Error(r.status === 429 ? 'too many requests, wait a moment' : 'error ' + r.status)
    const hits = (await r.json()).filter(h => !h.instrumental)
    const off = h => audio.duration ? Math.abs(h.duration - audio.duration) : 0
    hits.sort((a, b) => off(a) - off(b))
    $('dialogBody').replaceChildren(el('h2', hits.length ? `${hits.length} found` : 'Nothing found on LRCLIB'), ...hits.map(h => {
      const kind = h.hasWordSync ? 'word sync' : h.syncedLyrics ? 'line sync' : 'text only'
      const use = el('button', 'Use')
      use.onclick = () => {
        let next = h.hasWordSync ? parseYaml(h.lyricsfile) : []
        if (!next.length) next = [parseLrc(h.syncedLyrics || h.plainLyrics || '').lines]
        takeText()
        tab = 'sync'
        setLines(...next)
        if (!$('artist').value) $('artist').value = h.artistName
        if (!$('album').value) $('album').value = h.albumName || ''
        $('dialog').close()
        show('sync')
        store()
      }
      const row = el('div', '', el('div', `${h.trackName} · ${h.artistName}`, el('br', ''),
        el('small', `${h.albumName || 'no album'} · ${mmss(h.duration)}${off(h) > 2 ? ' (different length)' : ''} · ${kind}`)), use)
      row.className = 'hit'
      return row
    }))
  } catch (e) { $('dialogBody').replaceChildren(el('h2', 'Search failed'), el('p', e.message)) }
}

function publish() {
  takeText()
  const src = merged(), sung = src.filter(L => L.words.length), timed = sung.filter(L => L.t != null).length
  const words = sung.flatMap(L => L.words), wt = words.filter(w => w.t != null).length
  const stop = location.protocol === 'file:' ? 'Publishing needs the helper: run "bun server.ts" and open http://localhost:8765.'
    : !sung.length ? 'There are no lyrics to publish.'
    : !audio.duration ? 'Open the song first. LRCLIB matches lyrics by song length.'
    : ['title', 'artist', 'album'].some(k => !$(k).value.trim()) ? 'Fill in title, artist and album first.'
    : timed && timed < sung.length ? `${sung.length - timed} lines have no time yet.`
    : voices.some(v => problems(v).size) ? 'Some times run backwards. Check each voice for highlighted lines.' : ''
  if (stop) return say(stop, true)
  const go = el('button', 'Publish to LRCLIB'), status = el('p', '')
  go.onclick = async () => {
    go.disabled = true
    status.textContent = 'Publishing. LRCLIB asks for some computation first, so this can take a minute…'
    const body = { trackName: $('title').value.trim(), artistName: $('artist').value.trim(), albumName: $('album').value.trim(), duration: Math.round(audio.duration), plainLyrics: plain(src) }
    if (timed) { body.syncedLyrics = toLrc(false, src); body.lyricsfile = toYaml(src) }
    try {
      const r = await fetch('/publish', { method: 'POST', body: JSON.stringify(body) })
      status.textContent = r.ok ? 'Published. Thank you for contributing!' : await r.text()
      go.disabled = r.ok
    } catch (e) { status.textContent = 'The helper did not answer: ' + e.message; go.disabled = false }
  }
  $('dialogBody').replaceChildren(el('h2', 'Publish these lyrics?'),
    el('p', `${$('title').value} · ${$('artist').value} · ${$('album').value} · ${mmss(audio.duration)}`),
    el('p', `${sung.length} lines${voices.length > 1 ? ` in ${voices.length} voices` : ''}, ${!timed ? 'text only' : wt ? `word sync (${wt} of ${words.length} words timed)` : 'line sync'}`),
    el('p', 'LRCLIB is public, and there is no way to delete a submission from here.'), go, status)
  $('dialog').showModal()
}
