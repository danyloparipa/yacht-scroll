import { useEffect, useRef, useState } from 'react'

// One unbroken flight around CO, scrubbed by scroll: straight down over her at sea -> low over the hot tub on
// her sun deck -> down her side -> in behind her stern, over the aft jacuzzi -> through the glass doors into the salon.
// A single take, no cuts. The canvas is sticky inside a tall section; frames load coarse-to-fine.

const SPECS = [['40.8', 'm', 'Length'], ['8.5', 'm', 'Beam'], ['10', '', 'Guests'], ['9', '', 'Crew'], ['17', 'kn', 'Top speed'], ['4,000', 'nm', 'Range at 11 kn']]

// seg = chapter index; from/to = position inside that chapter; at = where the copy sits
const BEATS = [
  { seg: 0, from: 0, to: 0.8, at: 'hero' },
  { seg: 1, from: 0.2, to: 0.95, at: 'right', kicker: 'The sun deck', title: ['A hot tub', 'above it all.'], body: 'Up top, ahead of the hardtop: warm water and the whole horizon.' },
  { seg: 2, from: 0.05, to: 0.5, at: 'specs' },
  { seg: 2, from: 0.6, to: 1.0, at: 'left', kicker: 'Underway', title: ['A different', 'kind of away.'], body: 'A clean white hull, launched by Benetti in 2024.' },
  { seg: 3, from: 0.1, to: 0.85, at: 'left', kicker: 'The jacuzzi', title: ['Your own', 'jacuzzi at sea.'], body: 'Set into the teak of the aft deck, warm water with the wake just behind you.' },
  { seg: 4, from: 0.25, to: 0.6, at: 'left', kicker: 'The main salon', title: ['Step', 'inside.'], body: 'Curved sofas under a round ceiling, glass on every side.' },
  { seg: 4, from: 0.72, to: 1.01, at: 'end', kicker: 'Step aboard', title: ['Your days at sea', 'are waiting.'], cta: true },
]
const CHAPTERS = ['From above', 'The sun deck', 'Underway', 'The jacuzzi deck', 'Inside']
// one flight at midday: the clock runs gently with the film (12:00 -> 12:30)
const CLOCK = [[0, 720], [1, 750]]
// phones crop the 16:9 film to portrait: where the yacht sits (0..1 across) at each keyframe
const FOCUS = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]

function beatRange(b, segments) {
  const [a, z] = segments?.[b.seg] || [b.seg / 5, (b.seg + 1) / 5]
  return [a + (z - a) * b.from, a + (z - a) * b.to]
}
const lerpTable = (t, tab) => {
  for (let k = 1; k < tab.length; k++) if (t <= tab[k][0]) { const [a, va] = tab[k - 1], [z, vz] = tab[k]; return va + (vz - va) * ((t - a) / (z - a || 1)) }
  return tab[tab.length - 1][1]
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
  const hud = useRef(null)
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
    const H = hud.current
    const clockEl = H.querySelector('.clock b'), chapEl = H.querySelector('.chap'), sunEl = H.querySelector('.sun'), arc = H.querySelector('.arc-on')
    const arcLen = arc.getTotalLength()
    arc.style.strokeDasharray = arcLen
    let raf, cur = 0, lastP = -1, still = 0, chap = -1, lastMin = -1, lastQ = -1, lastI = 0, dirn = 1, lastT = performance.now()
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

      // HUD: chapter, clock and the sun travelling its arc (it sets, then the moon is up)
      const s = Math.max(0, segs.findIndex(([a, z]) => q >= a - 1e-6 && q <= z + 1e-6))
      if (s !== chap) { chap = s; chapEl.textContent = `${String(s + 1).padStart(2, '0')} — ${CHAPTERS[s]}`; chapEl.classList.remove('in'); void chapEl.offsetWidth; chapEl.classList.add('in') }
      const min = Math.round(lerpTable(q, CLOCK))
      if (min !== lastMin) { lastMin = min; clockEl.textContent = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}` }
      const pt = arc.getPointAtLength(arcLen * q)
      sunEl.setAttribute('cx', pt.x); sunEl.setAttribute('cy', pt.y)
      arc.style.strokeDashoffset = arcLen * (1 - q)
      H.classList.toggle('night', false)
      if (cue.current) cue.current.style.opacity = Math.max(0, 1 - p * 40)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); win.clear() }
  }, [meta.count, full, prev, head])

  return (
    <section ref={section} className="hero" id="home" style={{ height: '1400vh' }}>
      <div className="hero-stick">
        <canvas ref={canvas} className={`hero-cv ${ready ? 'on' : ''}`} aria-label="Film: one flight around CO at sea, over her hot tubs and into her salon" role="img" />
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
        <div ref={hud} className="hud" aria-hidden="true">
          <span className="chap" />
          <svg viewBox="0 0 120 64" className="arc">
            <line x1="2" y1="60" x2="118" y2="60" />
            <path className="arc-off" d="M8 60 A52 52 0 0 1 112 60" />
            <path className="arc-on" d="M8 60 A52 52 0 0 1 112 60" />
            <circle className="sun" r="4.2" cx="8" cy="60" />
          </svg>
          <span className="clock"><b>12:00</b></span>
        </div>
        <div ref={cue} className="cue"><span>Scroll to set sail</span><i /></div>
      </div>
    </section>
  )
}
