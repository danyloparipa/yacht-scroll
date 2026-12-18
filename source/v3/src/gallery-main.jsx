import { createRoot } from 'react-dom/client'
import Lenis from 'lenis'
import Gallery from './Gallery.jsx'
import './styles.css'

const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false })
window.__lenis = lenis
const raf = t => { lenis.raf(t); requestAnimationFrame(raf) }
requestAnimationFrame(raf)

createRoot(document.getElementById('root')).render(<Gallery />)
