import { useEffect, useRef, useState } from 'react'

// A walkthrough of CO, scrubbed by scroll. It opens on a true bird's-eye view from straight overhead (a real drone
// photo), then the camera comes down and round her a full half turn to dead astern, flies in over the pool and through
// the aft deck doors (magi_2 takes 6e6fe2b0 then da88939c, which starts on the first take's last frame and is cut at
// the doorway) -> the main lounge and dining -> the sky lounge -> the master suite. Each room is its own magi_2 take that starts on a real photo of that room and
// holds the wide framing with a slow sideways drift (20d2e2ab, 32552573, b7255250 with the old name taken off the
// pillows), so the whole room shows. On phones the portrait crop pans across each room (see enc2.sh).
// Rooms are joined by a short fade through black, as if passing through a door.
// The canvas is sticky inside a tall section; frames load coarse-to-fine.

const SPECS = [['40.8', 'm', 'Length'], ['8.5', 'm', 'Beam'], ['10', '', 'Guests'], ['9', '', 'Crew'], ['17', 'kn', 'Top speed'], ['4,000', 'nm', 'Range at 11 kn']]

// seg = chapter index; from/to = position inside that chapter; at = where the copy sits
const BEATS = [
  { seg: 0, from: 0, to: 0.55, at: 'hero' },
  { seg: 0, from: 0.6, to: 1.0, at: 'specs' },
  { seg: 1, from: 0.08, to: 0.45, at: 'left', kicker: 'Around her', title: ['A different', 'kind of away.'], body: 'Three decks of teak, with the pool set into the aft deck by the water.' },
  { seg: 1, from: 0.58, to: 0.95, at: 'left', kicker: 'Come aboard', title: ['In from', 'the stern.'], body: 'Over the pool, across the aft deck and in through the glass doors.' },
  { seg: 2, from: 0.25, to: 0.8, at: 'left', kicker: 'The main lounge', title: ['Step', 'inside.'], body: 'Curved sofas under a round ceiling, then dining for ten beside the sea.' },
  { seg: 3, from: 0.1, to: 0.8, at: 'left', kicker: 'The sky lounge', title: ['Light on', 'every side.'], body: 'Oak floors, cognac leather and windows from end to end on the upper deck.' },
  { seg: 4, from: 0.35, to: 0.7, at: 'left', kicker: 'The master suite', title: ['Wake up', 'to the sea.'], body: 'A full-beam master cabin forward on the main deck, with a wide window onto the water.' },
  { seg: 4, from: 0.78, to: 1.01, at: 'end', kicker: 'Step aboard', title: ['Your days at sea', 'are waiting.'], cta: true },
]
const CHAPTERS = ['From above', 'Around her', 'The main lounge', 'The sky lounge', 'The master suite']
// phones crop the 16:9 film to portrait: where the yacht sits (0..1 across) at each keyframe
const FOCUS = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]

function beatRange(b, segments) {
  const [a, z] = segments?.[b.seg] || [b.seg / 5, (b.seg + 1) / 5]
  return [a + (z - a) * b.from, a + (z - a) * b.to]
}

// Two tiers per frame: a tiny preview (the whole film is scrubbable within a second or two) and the full
// 1920px frame, which streams in nearest the playhead first and replaces the preview as it lands.
const strideOrder = (count) => {
  const order = [], seen = new Set()
  for (const stride of [24, 8, 4, 2, 1]) for (let i = 0; i < count; i += stride) if (!seen.has(i)) { seen.add(i); order.push(i) }
  if (!seen.has(count - 1)) order.push(count - 1)
  return order
}

function useFrames(count, dir) {
  const full = useRef([]), prev = useRef([]), head = useRef({ i: 0, dir: 1 })
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!count) return
    let alive = true
    full.current = new Array(count); prev.current = new Array(count)
    const base = `${import.meta.env.BASE_URL}frames/`, name = (i) => `${String(i + 1).padStart(4, '0')}.webp`
    const get = (url) => fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
    // previews, coarse to fine
    const pOrder = strideOrder(count)
    let pNext = 0, pDone = false
    const pWorker = () => {
      if (!alive) return
      if (pNext >= pOrder.length) { if (!pDone) { pDone = true; for (let k = 0; k < 5; k++) fWorker() } return }
      const i = pOrder[pNext++]
      get(base + 'p' + dir + '/' + name(i)).then((b) => { if (alive) { prev.current[i] = b; if (i === 0) setReady(true) } }).catch(() => {}).finally(pWorker)
    }
    // full frames: whatever is just ahead of the playhead first, then fill in coarse to fine
    const fOrder = strideOrder(count), busy = new Set()
    let fNext = 0
    const pickFull = () => {
      const { i, dir: d } = head.current
      for (let k = 0; k <= 60; k++) for (const j of k <= 12 ? [i + k * d, i - k * d] : [i + k * d]) {
        if (j >= 0 && j < count && !full.current[j] && !busy.has(j)) return j
      }
      while (fNext < fOrder.length && (full.current[fOrder[fNext]] || busy.has(fOrder[fNext]))) fNext++
      return fNext < fOrder.length ? fOrder[fNext] : -1
    }
    const fWorker = () => {
      if (!alive) return
      const j = pickFull()
      if (j < 0) return
      busy.add(j)
      get(base + dir + '/' + name(j)).then((b) => { if (alive) { full.current[j] = b; if (j === 0) setReady(true) } }).catch(() => {}).finally(() => { busy.delete(j); fWorker() })
    }
    for (let k = 0; k < 10; k++) pWorker()
    fWorker() // the opening frames in full straight away; more full-res downloads once every preview is in
    return () => { alive = false }
  }, [count, dir])
  return { full, prev, head, ready }
}

// Decoded frames around the playhead. drawImage on a plain <img> decodes the webp on the main thread every time
// (big frames = dropped frames while scrolling); ImageBitmaps decode off-thread once. A preview bitmap is upgraded
// to the full frame as soon as that arrives.
const AHEAD = 40, BEHIND = 12
function bitmapWindow(full, prev, onReady) {
  const bmps = new Map(), pending = new Set()
  return {
    exact: (i) => bmps.get(i)?.b || null,
    nearest(i) {
      for (let d = 0; d <= AHEAD + 20; d++) { const a = bmps.get(i - d) || bmps.get(i + d); if (a) return a.b }
      return null
    },
    around(i, dir) {
      const order = [i, i + dir]
      for (let d = 2; d <= AHEAD; d++) { order.push(i + d * dir); if (d <= BEHIND) order.push(i - d * dir) }
      for (const j of order) {
        if (pending.size >= 6) break
        if (pending.has(j)) continue
        const have = bmps.get(j), hi = full.current[j], lo = prev.current[j]
        const src = hi || lo
        if (!src || (have && (have.hi || !hi))) continue
        pending.add(j)
        createImageBitmap(src).then((b) => { pending.delete(j); bmps.get(j)?.b.close(); bmps.set(j, { b, hi: !!hi }); onReady?.(j) }, () => pending.delete(j))
      }
      for (const [k, v] of bmps) if ((k - i) * dir > AHEAD + 10 || (i - k) * dir > BEHIND + 18) { v.b.close(); bmps.delete(k) }
    },
    clear() { for (const v of bmps.values()) v.b.close(); bmps.clear() },
  }
}

export default function Hero() {
  const section = useRef(null)
  const canvas = useRef(null)
  const beatEls = useRef([])
  const cue = useRef(null)
  const [meta, setMeta] = useState({ count: 0 })
  const dir = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches ? 'm' : 'd'
  const { full, prev, head, ready } = useFrames(meta.count, dir)

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}frames/manifest.json`).then(r => r.json()).then(setMeta).catch(() => {})
  }, [])

  useEffect(() => {
    if (!meta.count) return
    const cv = canvas.current
    const ctx = cv.getContext('2d', { alpha: false }) // opaque: nothing to blend with the page behind it
    const ranges = BEATS.map(b => beatRange(b, meta.segments))
    const segs = meta.segments || CHAPTERS.map((_, k) => [k / 3, (k + 1) / 3])
    const rest = meta.rest?.length ? meta.rest : null
    const nearestRest = t => {
      let lo = 0, hi = rest.length - 1
      while (lo < hi) { const m = (lo + hi) >> 1; if (rest[m] < t) lo = m + 1; else hi = m }
      const b = rest[lo], a = rest[Math.max(0, lo - 1)]
      return Math.abs(a - t) <= Math.abs(b - t) ? a : b
    }
    let raf, cur = 0, lastP = -1, still = 0, lastQ = -1, lastI = 0, dirn = 1, lastT = performance.now()
    let shownA = null, shownB = null, shownT = -1, dirty = true
    const win = bitmapWindow(full, prev, (j) => { if (Math.abs(j - cur) < 2) dirty = true })
    const beatO = BEATS.map(() => -1)
    const size = () => {
      // never render the canvas above the frames' own resolution (upscaling only costs fill-rate)
      const srcW = dir === 'm' ? 720 : 1920
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, srcW / cv.clientWidth * 1.15))
      cv.width = Math.round(cv.clientWidth * dpr)
      cv.height = Math.round(cv.clientHeight * dpr)
      dirty = true
    }
    size()
    window.addEventListener('resize', size)

    // full-bleed cover fit; on portrait screens the crop follows the yacht across the frame
    const draw = (img, q, alpha = 1) => {
      const cw = cv.width, ch = cv.height, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height
      const s = Math.max(cw / iw, ch / ih), w = iw * s, h = ih * s
      let x = (cw - w) / 2
      if (w > cw * 1.15) {
        const k = Math.max(0, segs.findIndex(([a, z]) => q <= z + 1e-6)), [a, z] = segs[k] || [0, 1]
        let f = Math.min(1, Math.max(0, (q - a) / (z - a || 1))); f = f * f * (3 - 2 * f)
        const fx = FOCUS[k] + (FOCUS[k + 1] - FOCUS[k]) * f
        x = Math.min(0, Math.max(cw - w, cw / 2 - fx * w))
      }
      ctx.globalAlpha = alpha
      ctx.drawImage(img, x, (ch - h) / 2, w, h)
      ctx.globalAlpha = 1
    }

    const tick = () => {
      const el = section.current
      const total = el.offsetHeight - window.innerHeight
      const p = Math.min(1, Math.max(0, -el.getBoundingClientRect().top / total))
      let target = p * (meta.count - 1)
      // once scrolling settles, drift onto the nearest sharp frame (never rest on a blur)
      still = Math.abs(p - lastP) < 1e-5 ? still + 1 : 0
      lastP = p
      if (rest && still > 8) target = nearestRest(target)
      // The page scroll is already smoothed (Lenis), so while scrolling the film follows it exactly (blending between
      // frames keeps it gliding): no second layer of easing for the picture to trail behind your wheel.
      // Only once you stop does it ease the last fraction onto the nearest sharp frame (same speed on 60/120 Hz).
      const t = performance.now(), dt = Math.min(64, t - lastT); lastT = t
      if (rest && still > 8) {
        cur += (target - cur) * (1 - Math.pow(0.82, dt / 16.67))
        if (Math.abs(target - cur) < 0.004) cur = target
      } else cur = target
      const f = Math.min(meta.count - 1, Math.floor(cur)), frac = cur - f
      const q = cur / (meta.count - 1)
      if (f !== lastI) { dirn = f > lastI ? 1 : -1; lastI = f }
      head.current.i = f; head.current.dir = dirn
      win.around(f, dirn)
      // between two frames: draw both, the next one faded in by how far we are, so the film glides instead of stepping
      const A = win.exact(f) || win.nearest(f), B = frac > 0.01 ? win.exact(f + 1) : null
      const fade = B ? Math.round(frac * 32) / 32 : 0
      if (A && (dirty || A !== shownA || B !== shownB || fade !== shownT)) {
        draw(A, q)
        if (B && fade > 0) draw(B, q, fade)
        shownA = A; shownB = B; shownT = fade; dirty = false
      }
      if (q === lastQ) { raf = requestAnimationFrame(tick); return }
      lastQ = q

      beatEls.current.forEach((b, k) => {
        if (!b) return
        const [at, out] = ranges[k]
        const fadeIn = at <= 0 ? 1 : Math.min(1, Math.max(0, (q - at) / 0.022))
        const fadeOut = out >= 1 ? 1 : Math.min(1, Math.max(0, (out - q) / 0.022))
        const o = Math.round(Math.min(fadeIn, fadeOut) * 1000) / 1000
        if (o === beatO[k]) return
        beatO[k] = o
        b.style.opacity = o
        b.style.visibility = o < 0.002 ? 'hidden' : 'visible'
        b.style.setProperty('--o', o)
        b.style.setProperty('--dir', q < at + 0.022 ? 1 : -1)
      })

      if (cue.current) cue.current.style.opacity = Math.max(0, 1 - p * 40)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); win.clear() }
  }, [meta.count, full, prev, head])

  return (
    <section ref={section} className="hero" id="home" style={{ height: '1000vh' }}>
      <div className="hero-stick">
        <canvas ref={canvas} className={`hero-cv ${ready ? 'on' : ''}`} aria-label="Film: CO seen from straight overhead, then round her stern, in through the aft deck doors, and through her main lounge, sky lounge and master suite" role="img" />
        <div className="hero-shade" />
        {BEATS.map((b, k) => (
          <div key={k} ref={el => (beatEls.current[k] = el)} className={`beat beat-${b.at} ${k === 0 ? 'first' : ''}`}>
            {b.at === 'hero' && (
              <div className="intro">
                <span className="kicker">A Benetti Oasis 40M</span>
                <h1><span>CO</span></h1>
                <p>A private world, shaped by the sea.<br />40.8 metres of considered escape.</p>
                <div className="acts">
                  <a className="btn" href="#enquire">Begin an enquiry<i>→</i></a>
                  <a className="lnk" href="#film">Watch the walkthrough</a>
                </div>
              </div>
            )}
            {b.at === 'specs' && (
              <div className="specs">
                <span className="kicker">Built in 2024 · Benetti, Italy</span>
                <ul>{SPECS.map(([n, u, t], j) => <li key={t} style={{ '--j': j }}><strong>{n}<em>{u}</em></strong><span>{t}</span></li>)}</ul>
              </div>
            )}
            {b.title && (
              <div className="blk">
                <span className="kicker">{b.kicker}</span>
                <h2>{b.title.map((w, j) => <span key={j}>{w}</span>)}</h2>
                {b.body && <p>{b.body}</p>}
                {b.cta && <a className="btn" href="#enquire">Begin an enquiry<i>→</i></a>}
              </div>
            )}
          </div>
        ))}
        <div ref={cue} className="cue"><span>Scroll to set sail</span><i /></div>
      </div>
    </section>
  )
}
