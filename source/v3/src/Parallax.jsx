import { useEffect } from 'react'

const src = (n) => `${import.meta.env.BASE_URL}img/plx/${n}.webp`
const set = (n) => `${src(n + '-s')} 1200w, ${src(n)} 2200w`

/**
 * Layered parallax header, after Osmo's parallax layers: one real photograph of CO split into sky, island and
 * sea-plus-yacht layers, with the title sitting between the island and the yacht. As the header scrolls past,
 * the back layers sink faster than the front ones, so the scene opens up in depth.
 */
export function ParallaxHeader() {
  return (
    <section className="plx" data-plx aria-label="CO at anchor off a Greek island">
      <div className="plx-layers">
        <img data-depth=".42" className="plx-l" src={src('L1_sky')} srcSet={set('L1_sky')} sizes="100vw" alt="" decoding="async" />
        <img data-depth=".3" className="plx-l" src={src('L2_island')} srcSet={set('L2_island')} sizes="100vw" alt="" decoding="async" />
        <div data-depth=".2" className="plx-l plx-title">
          <span className="kicker">Benetti Oasis 40M · 2024</span>
          <h2>Into the blue.</h2>
        </div>
        <img data-depth=".04" className="plx-l" src={src('L4_front')} srcSet={set('L4_front')} sizes="100vw" alt="CO at anchor off a rocky island under a cloudy blue sky" decoding="async" />
      </div>
      <div className="plx-fade" aria-hidden="true" />
    </section>
  )
}

/**
 * One scroll loop for every parallax element on the page:
 * - [data-plx] headers: each [data-depth] layer sinks by depth × header height as the header passes.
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
        // 0 when the header's top meets the top of the screen, 1 when its bottom does
        const p = Math.min(1, Math.max(0, -r.top / r.height))
        el.querySelectorAll('[data-depth]').forEach((l) => {
          l.style.transform = `translate3d(0, ${(p * +l.dataset.depth * r.height).toFixed(1)}px, 0)`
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
