import { useEffect, useRef, useState } from 'react'
import Hero from './Hero.jsx'
import EdgeMarquee from './EdgeMarquee.jsx'
import { ParallaxHeader, useParallax } from './Parallax.jsx'
import ZoomParallax from './ZoomParallax.jsx'
import { MARQUEE_ROWS, GALLERY, thumb } from './gallery-data.js'

const img = p => `${import.meta.env.BASE_URL}img/${p}`

const NAV = [['#experience', 'The Experience'], ['#decks', 'Decks'], ['#suites', 'Suites'], ['#tour', 'Gallery'], ['#toys', 'Toys'], ['#crew', 'Crew'], ['#enquire', 'Seasons']]

const DECKS = [
  ['01', 'The jacuzzi deck', 'A jacuzzi set into the teak aft deck, lounges all around and the sea at eye level.'],
  ['02', 'Room to gather', 'A sundeck bar and foredeck lounge set the scene for long afternoons and unhurried evenings.'],
  ['03', 'A retreat of your own', 'The full-beam owner’s suite offers a private pause, with five staterooms throughout.'],
]
const SUITES = [
  { src: 'suite-master.webp', t: 'Owner’s suite', d: 'A full-size bed, wide hull windows and the water just outside.' },
  { src: 'suite-vip.webp', t: 'Guest suites', d: 'Calm, contemporary cabins designed for unhurried mornings and restful nights.' },
  { src: 'suite-salon.webp', t: 'The main lounge', d: 'Curved sofas under a round ceiling, glass on both sides, open to the jacuzzi deck.' },
]
const TOYS = [
  ['toy-axopar-800.webp', 'Axopar 37 XC', 'Cross Cabin chase boat'],
  ['toy-pirelli-702.webp', 'Pirelli', 'Jet tender'],
  ['toy-spark-800.webp', 'Spark', 'Personal watercraft'],
  ['toy-efoil.webp', 'eFoils', 'Silent flight above the water'],
  ['toy-seabob.webp', 'SEABOBs', 'Underwater exploration'],
  ['toy-wakeboard-639.webp', 'Wakeboards & waterskis', 'High-energy days behind the tender'],
]
const CREW = [
  ['Captain', 'Callan Murphy'], ['Chief Officer', 'Frank'], ['Chief Stewardess', 'Marisca Thiart'], ['Chief Engineer', 'Guillaume'],
  ['Bosun', 'Anthony'], ['Deckhand', 'Ettiene Spies'], ['2nd Stew', 'Emma'], ['3rd Stew', 'Luna'],
]
const ALT = Object.fromEntries(GALLERY.flatMap(g => g.items))
const ROWS = MARQUEE_ROWS.map(r => r.map(id => ({ src: thumb(id), alt: ALT[id] })))
const GALLERY_URL = `${import.meta.env.BASE_URL}gallery.html`

function Tour() {
  return (
    <section id="tour" className="tour">
      <EdgeMarquee rowImages={ROWS} background="#f4efe7" label="Photographs of CO, deck by deck" phoneCardWidth={250} phoneCardHeight={184}>
        <h2>Every deck,<br /><em>every room.</em></h2>
        <p>Sun deck, upper and main decks, the master suite, guest cabins and marble bathrooms. Drag a row to look around.</p>
        <a className="btn dark" href={GALLERY_URL}>View the full gallery<i>→</i></a>
      </EdgeMarquee>
    </section>
  )
}

const SEASONS = [['Summer', 'Mediterranean', 'May — October'], ['Winter', 'Caribbean', 'December — March']]

function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
    }), { rootMargin: '0px 0px -10% 0px' })
    document.querySelectorAll('.rv').forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [])
}

function Walkthrough() {
  const [play, setPlay] = useState(false)
  return (
    <section id="film" className="film">
      <div className="head rv">
        <span className="kicker">Step aboard</span>
        <h2>A closer look at <em>CO.</em></h2>
        <p>A walkthrough of M/Y CO, filmed by IYC Yachts.</p>
      </div>
      <div className="player rv">
        {play
          ? <iframe src="https://www.youtube-nocookie.com/embed/r5CxUlgDFS0?autoplay=1&rel=0" title="CO walkthrough by IYC" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          : <button onClick={() => setPlay(true)} aria-label="Play the walkthrough video">
              <img src="https://img.youtube.com/vi/r5CxUlgDFS0/maxresdefault.jpg" alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.src = 'https://img.youtube.com/vi/r5CxUlgDFS0/hqdefault.jpg' }} />
              <span className="play"><i /></span>
            </button>}
      </div>
      <p className="fine rv">Video by IYC Yachts. <a href="https://www.youtube.com/watch?v=r5CxUlgDFS0" target="_blank" rel="noopener">Watch on YouTube</a>. The walkthrough is not confirmation of current charter availability.</p>
    </section>
  )
}

function Enquiry() {
  const [season, setSeason] = useState('Mediterranean')
  const [state, setState] = useState({ busy: false, err: false, msg: '' })
  const submit = async e => {
    e.preventDefault()
    const form = e.currentTarget
    setState({ busy: true, err: false, msg: '' })
    try {
      const body = new FormData(form)
      body.set('message', `[Season: ${season}] ${body.get('message') || ''}`.trim())
      const r = await fetch('/enquiry.php', { method: 'POST', body, headers: { Accept: 'application/json' } })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.ok) throw new Error(j.error)
      form.reset()
      setState({ busy: false, err: false, msg: 'Thank you — your enquiry has been sent. We will be in touch shortly.' })
    } catch (x) {
      setState({ busy: false, err: true, msg: (x instanceof Error && x.message) || 'Sorry, your enquiry could not be sent. Please try again shortly.' })
    }
  }
  return (
    <section id="enquire" className="enq">
      <div className="enq-l rv">
        <span className="kicker">Seasons aboard CO</span>
        <h2>Follow the<br />best of the sea.</h2>
        <p>From Mediterranean summers to Caribbean winters, share your preferred season and we will begin shaping the right itinerary. Regions and availability are confirmed on enquiry.</p>
        <div className="seasons" role="radiogroup" aria-label="Preferred season">
          {SEASONS.map(([when, where, months]) => (
            <button type="button" role="radio" aria-checked={season === where} key={where} className={season === where ? 'on' : ''} onClick={() => setSeason(where)}>
              <span>{when}</span><strong>{where}</strong><small>{months}</small>
            </button>
          ))}
        </div>
      </div>
      <form className="form rv" onSubmit={submit}>
        <label><span>Your name</span><input name="name" autoComplete="name" placeholder="Full name" required /></label>
        <label><span>Email address</span><input name="email" type="email" autoComplete="email" placeholder="you@example.com" required /></label>
        <label><span>Mobile number</span><input name="phone" type="tel" autoComplete="tel" placeholder="+44 7700 900123" /></label>
        <label><span>Number of guests</span><input name="guests" inputMode="numeric" placeholder="Up to 10" /></label>
        <label className="wide"><span>Preferred dates</span><input name="dates" placeholder="A date or a range" /></label>
        <label className="wide"><span>A note about your plans</span><textarea name="message" rows="3" placeholder="Where you hope to go, what you enjoy, anything else we should know" /></label>
        <label className="hp" aria-hidden="true"><span>Website</span><input name="website" tabIndex={-1} autoComplete="off" /></label>
        <div className="wide send">
          <button className="btn" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send an enquiry'}<i>→</i></button>
          <small>Thoughtful beginnings, no obligation.</small>
        </div>
        {state.msg && <p className={`msg wide ${state.err ? 'err' : ''}`} role="status">{state.msg}</p>}
      </form>
    </section>
  )
}

function Toys() {
  const [on, setOn] = useState(0)
  const nn = k => String(k + 1).padStart(2, '0')
  return (
    <section id="toys" className="toys">
      <div className="toys-g">
        <div className="toys-stage rv" aria-hidden="true">
          <div className="toys-frame">
            {TOYS.map(([src], k) => <img key={src} className={k === on ? 'on' : ''} src={img(src)} alt="" loading="lazy" decoding="async" />)}
          </div>
          <div className="toys-cap"><span>{nn(on)} / {nn(TOYS.length - 1)}</span><span>{TOYS[on][2]}</span></div>
        </div>
        <div className="toys-r">
          <div className="toys-h rv"><span className="kicker">Your private playground</span><h2>More ways to<br />meet the water.</h2><p>From a capable chase boat to effortless underwater exploration, every day can move at a different pace.</p></div>
          <ul className="toys-list rv">
            {TOYS.map(([src, t, d], k) => (
              <li key={t} className={`toy${k === on ? ' on' : ''}`} onMouseEnter={() => setOn(k)}>
                <button type="button" onFocus={() => setOn(k)} onClick={() => setOn(k)}>
                  <span className="tm"><img src={img(src)} alt={t} loading="lazy" decoding="async" /></span>
                  <span className="n">{nn(k)}</span><span className="t">{t}</span><span className="d">{d}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="fine rv">Representative product imagery. Final onboard inventory, models and availability are confirmed with each charter enquiry.</p>
        </div>
      </div>
    </section>
  )
}

export default function App() {
  const bar = useRef(null)
  const [menu, setMenu] = useState(false)
  useReveal()
  useParallax()
  // Arriving from another page with a #section link (e.g. the gallery's Enquire button): the browser tries to
  // jump before React has rendered the page, so jump again once it exists, and once more after images settle.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1))
    if (!id) return
    const go = () => { const el = document.getElementById(id); if (el) (window.__lenis ? window.__lenis.scrollTo(el, { immediate: true, force: true }) : el.scrollIntoView()) }
    const r = requestAnimationFrame(go), t = setTimeout(go, 700)
    return () => { cancelAnimationFrame(r); clearTimeout(t) }
  }, [])
  // header: light over the film, solid once the page below scrolls under it
  useEffect(() => {
    const hero = document.querySelector('.hero')
    const io = new IntersectionObserver(([e]) => bar.current.classList.toggle('solid', !e.isIntersecting), { rootMargin: '-72px 0px 0px 0px' })
    io.observe(hero)
    return () => io.disconnect()
  }, [])
  useEffect(() => { document.body.style.overflow = menu ? 'hidden' : '' }, [menu])
  // While the visitor is still in the film, fetch and decode the section photos in the background, so reaching
  // them doesn't hitch the scroll (a lazy image is otherwise fetched + decoded right as it scrolls in).
  useEffect(() => {
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200))
    const t = setTimeout(() => idle(() => document.querySelectorAll('section:not(.hero) img').forEach((im) => {
      im.fetchPriority = 'low'; im.loading = 'eager'; im.decode?.().catch(() => {})
    })), 6000)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      <header ref={bar} className={`bar ${menu ? 'open' : ''}`}>
        <a className="brand" href="#home" aria-label="M/Y CO home"><span className="mono">CO</span><span>M/Y CO</span></a>
        <nav className="links">{NAV.map(([h, t]) => <a key={h} href={h} onClick={() => setMenu(false)}>{t}</a>)}</nav>
        <a className="pill" href="#enquire">Enquire</a>
        <button className="burger" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-label="Menu"><i /><i /></button>
      </header>

      <Hero />

      <ParallaxHeader />


      <section className="intro-band" id="experience">
        <div className="ib rv">
          <span className="kicker">The experience</span>
          <h2>The sea, at<br /><em>your own pace.</em></h2>
        </div>
        <p className="rv" style={{ '--d': '120ms' }}>CO brings the outside in. Open terraces meet the water; quiet corners invite a slower morning; generous spaces turn a passing view into the whole day. Designed around the feeling of being close to the sea, every deck offers a new way to settle in.</p>
      </section>


      <section id="decks" className="decks">
        <figure className="decks-ph rv" data-px>
          <img src={img('yacht-aerial.webp')} alt="CO from above: sundeck, upper deck lounge and the aft jacuzzi" loading="lazy" decoding="async" />
          <figcaption>Oasis 40M · from above</figcaption>
        </figure>
        <div className="decks-l">
          <div className="rv"><span className="kicker">On deck</span><h2>Made for<br />open water.</h2></div>
          <ol>{DECKS.map(([n, t, d], k) => <li key={n} className="rv" style={{ '--d': `${k * 90}ms` }}><span>{n}</span><div><h3>{t}</h3><p>{d}</p></div></li>)}</ol>
        </div>
      </section>

      <section id="suites" className="suites">
        <div className="head rv"><h2>Suites shaped<br />by light.</h2><p>Five serene staterooms pair soft materials, generous proportions and a constant connection to the sea.</p></div>
        <div className="sgrid">
          {SUITES.map((s, k) => (
            <figure key={s.t} className={`sc sc-${k} rv`} style={{ '--d': `${k * 100}ms` }}>
              <div className="ph" data-px><img src={img(s.src)} alt={s.t} loading="lazy" decoding="async" /></div>
              <figcaption><h3>{s.t}</h3><p>{s.d}</p></figcaption>
            </figure>
          ))}
        </div>
        <p className="fine rv">Photography of the yacht herself.</p>
      </section>

      <Tour />

      <Toys />

      <ZoomParallax />

      <Walkthrough />

      <section id="crew" className="crew">
        <div className="crew-l rv">
          <span className="kicker">The people behind the voyage</span>
          <h2>Good company<br />makes the journey.</h2>
          <p>Meet the crew who will welcome you aboard CO.</p>
        </div>
        <ul className="cgrid">
          {CREW.map(([role, name], k) => (
            <li key={name} className="rv" style={{ '--d': `${k * 50}ms` }}>
              <span className="ini" aria-hidden="true">{name.split(' ').map(w => w[0]).join('')}</span>
              <small>{role}</small><b>{name}</b>
            </li>
          ))}
        </ul>
        <p className="fine rv">Official biographies and portraits can be added when approved.</p>
      </section>

      <Enquiry />

      <footer className="foot">
        <a className="brand big" href="#home"><span className="mono">CO</span></a>
        <nav>{NAV.map(([h, t]) => <a key={h} href={h}>{t}</a>)}</nav>
        <small>Specifications and yacht imagery via <a href="https://iyc.com/yachts/confessa" target="_blank" rel="noopener">IYC’s listing</a>. Images © their respective rights holders. The opening film is a digital rendering made from photographs of CO.</small>
      </footer>
    </>
  )
}
