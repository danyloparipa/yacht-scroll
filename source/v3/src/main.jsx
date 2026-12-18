import { createRoot } from 'react-dom/client'
import Lenis from 'lenis'
import App from './App.jsx'
import './styles.css'

const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false })
window.__lenis = lenis
const raf = t => { lenis.raf(t); requestAnimationFrame(raf) }
requestAnimationFrame(raf)

createRoot(document.getElementById('root')).render(<App />)
