import { useEffect } from 'react'

const src = (n) => `${import.meta.env.BASE_URL}img/plx/${n}.webp`
const set = (n) => `${src(n + '-s')} 1200w, ${src(n)} 2200w`

/**
 * Layered parallax header, after Osmo's parallax layers: one real photograph of CO split into sky, island and
 * sea-plus-yacht layers, with the title sitting between the island and the yacht. The header is pinned while
 * you scroll: it opens on sky and title only, then the island and the sea rise into frame at different speeds
 * and the yacht comes up in front of the title, as if the camera tilts down from the sky onto her.
 * data-rise = how far below its resting place a layer starts, as a share of the screen height.
 */
export function ParallaxHeader() {
  return (
    <section className="plx" data-plx aria-label="CO at anchor off a Greek island">
      <div className="plx-pin">
        <div className="plx-layers">
          <img data-rise="-.08" className="plx-l plx-sky" src={src('L1_sky')} srcSet={set('L1_sky')} sizes="100vw" alt="" decoding="async" />
          <img data-rise=".88" className="plx-l plx-box" src={src('L2_island')} srcSet={set('L2_island')} sizes="(max-width: 760px) 220vw, 100vw" alt="" decoding="async" />
          <div data-rise=".06" className="plx-l plx-title">
            <span className="kicker">Benetti Oasis 40M · 2024</span>
            <h2>Into the blue.</h2>
          </div>
          <div data-rise=".8" className="plx-l plx-sea" aria-hidden="true" />
          <img data-rise=".8" className="plx-l plx-box plx-front" src={src('L4_front')} srcSet={set('L4_front')} sizes="(max-width: 760px) 220vw, 100vw" alt="CO at anchor off a rocky island under a cloudy blue sky" decoding="async" />
        </div>
        <div className="plx-fade" aria-hidden="true" />
      </div>
    </section>
  )
}

/**
 * One scroll loop for every parallax element on the page:
 * - [data-plx] headers: pinned; each [data-rise] layer rises into place as the pin scrolls through.
 * - [data-px] photo frames: the photo inside drifts against its frame (sets --py).
 * Off for reduced motion. Lenis drives the native scroll, so plain scroll events are enough.
 */
export function useParallax() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const tick = () => {
      raf = 0
      const vh = window.innerHeight
      document.querySelectorAll('[data-plx]').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.bottom < 0 || r.top > vh) return
        // 0 when the header pins to the top of the screen, 1 when it lets go
        const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh)))
        const e = 1 - Math.pow(1 - Math.min(1, p / 0.86), 2.2) // settle a little before the pin ends
        el.querySelectorAll('[data-rise]').forEach((l) => {
          const z = 1 + (+l.dataset.zoom || 0) * (1 - e)
          l.style.transform = `translate3d(0, ${((1 - e) * +l.dataset.rise * vh).toFixed(1)}px, 0) scale(${z.toFixed(4)})`
        })
        el.style.setProperty("--p", p.toFixed(3))
      })
      document.querySelectorAll('[data-px]').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.bottom < -100 || r.top > vh + 100) return
        const p = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2) // -1..1 across the screen
        el.style.setProperty('--py', `${(p * r.height * 0.08).toFixed(1)}px`)
      })
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(tick) }
    tick()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [])
}
