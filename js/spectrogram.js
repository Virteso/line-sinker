// Computes the spectrogram picture: which pitches sound when.

const FFT = 512, half = FFT / 2 // 32 ms at 16 kHz
const fade = Float32Array.from({ length: FFT }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / FFT))
const cosine = Float32Array.from({ length: half }, (_, i) => Math.cos(2 * Math.PI * i / FFT))
const sine = Float32Array.from({ length: half }, (_, i) => Math.sin(2 * Math.PI * i / FFT))
const flipped = Uint16Array.from({ length: FFT }, (_, i) => { let r = 0; for (let b = 1; b < FFT; b *= 2) r = r * 2 + (i & b ? 1 : 0); return r })
const re = new Float32Array(FFT), im = new Float32Array(FFT)

function transform(samples, from) { // leaves the spectrum of FFT samples in re and im
  for (let i = 0; i < FFT; i++) { re[flipped[i]] = (samples[from + i] || 0) * fade[i]; im[i] = 0 }
  for (let size = 2; size <= FFT; size *= 2)
    for (let at = 0; at < FFT; at += size)
      for (let k = 0; k < size / 2; k++) {
        const c = cosine[k * FFT / size], s = sine[k * FFT / size], a = at + k, b = a + size / 2
        const x = re[b] * c + im[b] * s, y = im[b] * c - re[b] * s
        re[b] = re[a] - x; im[b] = im[a] - y
        re[a] += x; im[a] += y
      }
}

const picture = document.createElement('canvas')
let pictured = {}, loudest = 0

// Draws the W by H picture of samples from start on. When it has only moved, just the new columns are computed,
// so shades are compared to the whole song rather than to the part in view.
function drawSpectrogram(target, samples, start, span, top, W, H, colour) {
  const perPixel = span / W, first = Math.floor(start / perPixel), columns = Math.ceil(W) + 1
  const g = picture.getContext('2d')
  let from = 0, to = columns
  if (pictured.samples !== samples) loudest = loudestIn(samples)
  if (pictured.samples === samples && pictured.perPixel === perPixel && pictured.H === H && pictured.colour === colour) {
    const moved = first - pictured.first
    if (moved > 0) from = Math.max(0, columns - moved)
    else to = Math.min(columns, -moved)
    if (moved && from < to && to - from < columns) {
      g.globalCompositeOperation = 'copy'
      g.drawImage(picture, -moved, 0)
    }
  } else {
    picture.width = columns
    picture.height = H
  }
  if (from < to) g.putImageData(columnsOf(samples, first + from, to - from, perPixel, H, colour), from, 0)
  pictured = { samples, perPixel, first, H, colour }
  target.drawImage(picture, first - start / perPixel, top)
}

function loudestIn(samples) { // in dB, from a look at every 50 ms
  let most = 0
  for (let at = 0; at < samples.length; at += RATE / 20) {
    transform(samples, at)
    for (let b = 0; b < half; b++) most = Math.max(most, re[b] * re[b] + im[b] * im[b])
  }
  return 10 * Math.log10(most + 1e-9)
}

function columnsOf(samples, first, count, perPixel, H, colour) {
  // Rows are spaced the way we hear pitch, from 100 Hz at the bottom to 7 kHz at the top.
  const mel = f => Math.log(1 + f / 700), low = mel(100), high = mel(7000)
  const bins = Float32Array.from({ length: H }, (_, y) => 700 * (Math.exp(high - (high - low) * y / (H - 1)) - 1) * FFT / RATE)
  const image = new ImageData(count, H), pixels = image.data, [red, green, blue] = colour.match(/[\d.]+/g).map(Number)
  for (let x = 0; x < count; x++) {
    transform(samples, Math.round((first + x + 0.5) * perPixel * RATE) - half)
    for (let y = 0; y < H; y++) {
      const b = bins[y] | 0, part = bins[y] - b, i = (y * count + x) * 4
      const level = 10 * Math.log10((re[b] ** 2 + im[b] ** 2) * (1 - part) + (re[b + 1] ** 2 + im[b + 1] ** 2) * part + 1e-9)
      const strength = Math.min(1, Math.max(0, 1 + (level - loudest + 12) / 55)) // darkest from 12 dB below the loudest, blank 55 dB further down
      pixels[i] = red
      pixels[i + 1] = green
      pixels[i + 2] = blue
      pixels[i + 3] = 255 * strength * Math.sqrt(strength)
    }
  }
  return image
}
