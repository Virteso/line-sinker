// Opening songs and lyrics, saving exports.

function useLyrics({ meta, voices: found }) {
  setLines(...found)
  for (const [k, id] of [['ti', 'title'], ['ar', 'artist'], ['al', 'album']]) if (meta[k]) $(id).value = meta[k]
}

async function openFiles(files) {
  for (const f of files) {
    if (!/^(audio|video)\//.test(f.type) && !/\.(opus|ogg|oga|ogx|mp3|m4a|flac|wav|aac|webm)$/i.test(f.name)) {
      const found = readLyrics(await f.text())
      if (!found.voices.some(v => v.length)) { say('No lyrics found in ' + f.name, true); continue }
      takeText()
      useLyrics(found)
      tab = 'sync'
      show('sync')
    } else {
      URL.revokeObjectURL(audio.src)
      audio.src = URL.createObjectURL(f)
      audio.playbackRate = $('speed').value
      loadStrip(f)
      base = f.name.replace(/\.[^.]+$/, '')
      const m = base.match(/^(.+?) - (.+?)(?: \((.+)\))?$/) // Title - Artist (Album)
      $('title').value = m ? m[1] : base
      $('artist').value = m ? m[2] : ''
      $('album').value = m?.[3] || ''
      say('Loaded ' + f.name)
    }
  }
  store()
}

function save() {
  takeText()
  const src = $('scope').value === 'all' ? merged() : lines
  if (!src.length) return say('There are no lyrics to save yet.', true)
  const kind = $('format').value
  const head = [['ti', 'title'], ['ar', 'artist'], ['al', 'album']].filter(([, id]) => $(id).value).map(([k, id]) => `[${k}: ${$(id).value}]\n`).join('')
  const body = kind === 'yaml' ? toYaml(src) : kind === 'txt' ? plain(src) : head + toLrc(kind === 'word', src)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/plain' }))
  a.download = (base || [$('title').value, $('artist').value].filter(Boolean).join(' - ') || 'lyrics').replace(/[/\\]/g, '_') + (kind === 'yaml' ? '.yaml' : kind === 'txt' ? '.txt' : '.lrc')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  say('Saved ' + a.download)
}
