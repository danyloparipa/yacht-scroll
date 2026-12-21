import { useEffect, useRef } from 'react'
import { full } from './gallery-data.js'

// Centre photo first: it grows to fill the screen by the end. The other six are details that fly past.
const SCALE = [4, 5, 6, 5, 6, 8, 9]
const IMAGES = [
  ['exterior-04', 'CO at anchor at dusk, her decks lit'],
  ['baths-09', 'Marble shower and brushed-steel fittings'],
  ['main-10', 'Marble and brass table with flowers in the main lounge'],
  ['main-11', 'Quilted leather dining chairs in the main lounge'],
  ['main-03', 'Main deck dining room'],
  ['master-05', 'Blue leather chaise by the master suite window'],
  ['upper-01', 'Foredeck lounge on the upper deck'],
]

/**
 * Zoom parallax, after the 21st.dev ZoomParallax: seven photos in a sticky frame that scale up at different
 * rates as you scroll, until the centre photo fills the screen. Plain CSS instead of Tailwind and a small scroll
 * loop instead of framer-motion; positions live in styles.css (.zp-0 … .zp-6). Phones show five photos.
 */
export default function ZoomParallax() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.classList.add('zp-still'); return }
    const layers = [...el.querySelectorAll('.zp-layer')]
    const title = el.querySelector('.zp-title'), cap = el.querySelector('.zp-cap')
    let raf = 0
    const tick = () => {
      raf = 0
      const r = el.getBoundingClientRect(), vh = window.innerHeight
      if (r.bottom < 0 || r.top > vh) return
      // 0 when the section's top meets the top of the screen, 1 when its bottom meets the bottom
      const p = Math.min(1, Math.max(0, -r.top / (r.height - vh)))
      // The centre photo is laid out full-screen and scaled down at the start (so it stays sharp when it
      // fills the screen); the others grow from their small size.
      const z0 = parseFloat(getComputedStyle(el).getPropertyValue('--z0')) || 0.25
      layers.forEach((l, i) => {
        const s = i === 0 ? z0 + (1 - z0) * p : 1 + (SCALE[i] - 1) * p
        l.style.transform = `scale(${s.toFixed(4)})`
      })
      const t = Math.min(1, p / 0.14)
      title.style.opacity = 1 - t
      title.style.transform = `translate3d(0, ${-40 * t}px, 0)`
      cap.style.opacity = Math.min(1, Math.max(0, (p - 0.82) / 0.14))
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(tick) }
    tick()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [])

  return (
    <section ref={ref} className="zp" aria-label="In her element">
      <div className="zp-stick">
        {IMAGES.map(([id, alt], i) => (
          <div key={id} className={`zp-layer zp-${i}`}>
            <div className="zp-box">
              <img src={full(id)} alt={alt} loading="lazy" decoding="async" />
            </div>
          </div>
        ))}
        <div className="zp-title">
          <span className="kicker">The details</span>
          <h2>In her<br /><em>element.</em></h2>
        </div>
        <p className="zp-cap">CO at anchor, after dark</p>
      </div>
    </section>
  )
}
