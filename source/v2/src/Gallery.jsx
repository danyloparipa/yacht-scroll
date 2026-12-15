import { useCallback, useEffect, useRef, useState } from 'react'
import { GALLERY, full, thumb } from './gallery-data.js'
import { DIMS } from './gallery-dims.js'

const HOME = import.meta.env.BASE_URL
const ALL = GALLERY.flatMap((g) => g.items.map(([id, alt]) => ({ id, alt, group: g.title })))

// Number of masonry columns for the current width (3 on desktop, 2 on tablet and phone).
function useCols() {
  const get = () => (window.innerWidth >= 1000 ? 3 : 2)
  const [cols, setCols] = useState(get)
  useEffect(() => {
    const on = () => setCols(get())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return cols
}

// Deal photos into columns, always onto the shortest one, so the columns end level.
function toColumns(items, cols) {
  const out = Array.from({ length: cols }, () => [])
  const h = Array(cols).fill(0)
  items.forEach((it) => {
    const [w, hh] = DIMS[it.id] || [3, 2]
    const c = h.indexOf(Math.min(...h))
    out[c].push(it)
    h[c] += hh / w
  })
  return out
}

// A photo box that keeps the photo's real shape while it loads, then fades the photo in once it has
// loaded and scrolled into view.
function Tile({ it, onOpen, eager }) {
  const ref = useRef(null)
  const [seen, setSeen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    const el = ref.current
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '0px 0px -6% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const [w, h] = DIMS[it.id] || [3, 2]
  return (
    <button ref={ref} className={`tile ${seen && loaded ? 'on' : ''}`} style={{ aspectRatio: `${w} / ${h}` }} onClick={onOpen} aria-label={`Open photo: ${it.alt}`}>
      <img src={thumb(it.id)} alt={it.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" ref={(im) => { if (im?.complete && im.naturalWidth) setLoaded(true) }} onLoad={() => setLoaded(true)} />
    </button>
  )
}

// Gentle parallax: the middle column drifts against the outer ones as you scroll. Off on phones and
// for reduced motion.
function useColumnParallax() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const tick = () => {
      raf = 0
      const vh = window.innerHeight
      document.querySelectorAll('.mason[data-cols="3"]').forEach((m) => {
        const r = m.getBoundingClientRect()
        if (r.bottom < -200 || r.top > vh + 200) return
        const p = (r.top + r.height / 2 - vh / 2) / (vh + r.height) // about -0.5..0.5 while on screen
        m.style.setProperty('--py', `${(p * 90).toFixed(1)}px`)
      })
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(tick) }
    tick()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [])
}

function Lightbox({ index, onClose, onStep }) {
  const item = ALL[index]
  const start = useRef(null)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') onStep(1)
      if (e.key === 'ArrowLeft') onStep(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onStep])
  // warm the neighbours so stepping is instant
  useEffect(() => {
    ;[1, -1].forEach((d) => { const n = ALL[(index + d + ALL.length) % ALL.length]; const im = new Image(); im.src = full(n.id) })
  }, [index])
  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={item.alt}
      onPointerDown={(e) => { start.current = e.clientX }}
      onPointerUp={(e) => { if (start.current == null) return; const dx = e.clientX - start.current; start.current = null; if (Math.abs(dx) > 50) onStep(dx < 0 ? 1 : -1) }}>
      <button className="lb-x" onClick={onClose} aria-label="Close">×</button>
      <button className="lb-nav prev" onClick={() => onStep(-1)} aria-label="Previous photo">←</button>
      <figure key={item.id}>
        <img src={full(item.id)} alt={item.alt} />
        <figcaption><span>{item.group}</span>{item.alt}<b>{index + 1} / {ALL.length}</b></figcaption>
      </figure>
      <button className="lb-nav next" onClick={() => onStep(1)} aria-label="Next photo">→</button>
    </div>
  )
}

export default function Gallery() {
  const [open, setOpen] = useState(null)
  const [active, setActive] = useState(GALLERY[0].key)
  const step = useCallback((d) => setOpen((i) => (i + d + ALL.length) % ALL.length), [])
  const close = useCallback(() => setOpen(null), [])
  const cols = useCols()
  useColumnParallax()

  useEffect(() => {
    const lenis = window.__lenis
    if (open != null) { lenis?.stop(); document.body.style.overflow = 'hidden' }
    else { lenis?.start(); document.body.style.overflow = '' }
  }, [open])

  // reveal on scroll + track which deck is in view for the chip bar
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -8% 0px' })
    document.querySelectorAll('.rv').forEach((el) => io.observe(el))
    const spy = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: '-45% 0px -50% 0px' })
    GALLERY.forEach((g) => { const el = document.getElementById(g.key); el && spy.observe(el) })
    return () => { io.disconnect(); spy.disconnect() }
  }, [])

  const jump = (e, key) => {
    e.preventDefault()
    const el = document.getElementById(key)
    if (window.__lenis) window.__lenis.scrollTo(el, { offset: -130, duration: 1.4 })
    else el.scrollIntoView({ behavior: 'smooth' })
  }

  let n = -1
  return (
    <>
      <header className="bar solid">
        <a className="brand" href={HOME} aria-label="M/Y CO home"><span className="mono">CO</span><span>M/Y CO</span></a>
        <a className="g-back" href={HOME}>← Back to the yacht</a>
        <a className="pill" href={`${HOME}#enquire`}>Enquire</a>
      </header>

      <main className="gal">
        <div className="gal-head rv">
          <span className="kicker">The gallery</span>
          <h1>Every deck,<br /><em>every room.</em></h1>
          <p>{ALL.length} photographs of CO, from the sun deck down to the guest cabins. Tap any photo to see it full size.</p>
        </div>

        <nav className="chips" aria-label="Jump to a deck">
          {GALLERY.map((g) => <a key={g.key} href={`#${g.key}`} className={active === g.key ? 'on' : ''} onClick={(e) => jump(e, g.key)}>{g.title}</a>)}
        </nav>

        {GALLERY.map((g) => (
          <section key={g.key} id={g.key} className="gs">
            <div className="gs-h rv"><h2>{g.title}</h2><p>{g.note}</p><span>{String(g.items.length).padStart(2, '0')}</span></div>
            <div className="mason" data-cols={cols}>
              {toColumns(g.items.map(([id, alt]) => { n += 1; return { id, alt, i: n } }), cols).map((col, c) => (
                <div key={c} className="mcol">
                  {col.map((it) => <Tile key={it.id} it={it} eager={it.i < 6} onOpen={() => setOpen(it.i)} />)}
                </div>
              ))}
            </div>
          </section>
        ))}

        <div className="gal-cta rv">
          <h2>Seen enough<br /><em>to picture it?</em></h2>
          <a className="btn dark" href={`${HOME}#enquire`}>Send an enquiry<i>→</i></a>
        </div>
      </main>

      <footer className="foot">
        <a className="brand big" href={HOME}><span className="mono">CO</span></a>
        <nav><a href={HOME}>The yacht</a><a href={`${HOME}#enquire`}>Enquire</a></nav>
        <small>Photography of the yacht herself, published under her former name, M/Y Confessa. Images © their respective rights holders.</small>
      </footer>

      {open != null && <Lightbox index={open} onClose={close} onStep={step} />}
    </>
  )
}
