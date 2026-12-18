import { useEffect, useId, useRef, useState } from 'react'

/**
 * Edge Blur Marquee, after the Edge Blur Marquee Hero by Cycloto (https://cycloto.com), ported to plain JSX
 * without Tailwind for this site.
 *
 * Three endless rows of photographs drift sideways, each in its own direction. The middle stays crisp; toward
 * the edges the rows curve into a tunnel and melt: cards flare taller, smear outward, blur and split into soft
 * colour streaks. Drawn with WebGL in one pass; without WebGL a plain sliding marquee is shown instead.
 * Rows can be dragged or flicked. Only animates while on screen.
 */

const mod = (n, m) => ((n % m) + m) % m
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const rotate = (list, by) => (list.length ? list.slice(mod(by, list.length)).concat(list.slice(0, mod(by, list.length))) : list)

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (!window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return reduced
}

function useInView(ref) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') { setInView(true); return }
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return inView
}

const VERT = 'attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }'

// For every pixel: work out where it would sit on flat rows (warp), find the row and card it lands on, and read
// that card from one texture atlas. Near the edges, 12 samples with a slightly different warp per colour give
// the smear, blur and colour split.
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform vec2 uCard; uniform vec2 uGrid;
uniform vec4 uPos; uniform vec4 uCnt; uniform vec4 uOff;
uniform float uRows; uniform float uPitch; uniform float uStep; uniform float uRadius;
uniform float uBlur; uniform float uStretch; uniform float uSmear; uniform float uRainbow;
uniform float uFade; uniform float uFadeY; uniform float uTime; uniform float uWobble;
uniform float uEdge; uniform float uStart; uniform float uDepth; uniform float uCurve; uniform float uRepeat;
uniform sampler2D uTex;
float pick(vec4 v, float r) { return r < 0.5 ? v.x : (r < 1.5 ? v.y : (r < 2.5 ? v.z : v.w)); }
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 card(vec2 q) {
  vec2 c = uRes * 0.5;
  float dy = q.y - c.y;
  float rr = floor(dy / uPitch + uRows * 0.5);
  if (uRepeat < 0.5 && (rr < 0.0 || rr > uRows - 1.0)) return vec4(0.0);
  float rc = (rr - (uRows - 1.0) * 0.5) * uPitch;
  float r = rr - uRows * floor((rr + 0.5) / uRows);
  float f = (q.x - c.x) / uStep + pick(uPos, r);
  float s = floor(f + 0.5);
  vec2 l = vec2((f - s) * uStep, dy - rc);
  float a = clamp(0.5 - box(l, uCard * 0.5, uRadius), 0.0, 1.0);
  if (a <= 0.0) return vec4(0.0);
  float cnt = max(pick(uCnt, r), 1.0);
  float idx = floor(mod(s + 0.5, cnt)) + pick(uOff, r);
  float col = floor(mod(idx + 0.5, uGrid.x));
  float row = floor((idx + 0.5) / uGrid.x);
  vec2 uv = clamp(l / uCard + 0.5, 0.002, 0.998);
  vec3 rgb = texture2D(uTex, (vec2(col, row) + uv) / uGrid).rgb;
  return vec4(rgb * a, a);
}
vec2 warp(vec2 d, float k, float e) {
  float e2 = e * e;
  float ny = min(abs(d.y) / max(1.0, uRes.y * 0.5), 1.2);
  float z = 1.0 + uDepth * e2 * k;
  float sy = d.y / (z * (1.0 + uStretch * e2 * k * (0.55 + 0.45 * ny)));
  float sx = d.x * (1.0 - uSmear * e2 * k * 0.35) / z;
  sx += uWobble * e * uCard.x * 0.05 * sin(d.y * 6.0 / uCard.y + uTime * 1.3);
  sy += uWobble * e * uCard.y * 0.03 * sin(d.x * 4.0 / uCard.x - uTime * 1.1);
  return uRes * 0.5 + vec2(sx, sy);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d0 = p - uRes * 0.5;
  float xn = d0.x / uEdge;
  vec2 d = vec2(d0.x, d0.y / (1.0 + uCurve * xn * xn));
  float e = smoothstep(uStart, 1.1, abs(d.x) / uEdge);
  vec4 col;
  if (e < 0.003) {
    col = card(uRes * 0.5 + d);
  } else {
    vec3 acc = vec3(0.0); vec3 ws = vec3(0.0); float aSum = 0.0;
    float dir = d.x < 0.0 ? -1.0 : 1.0;
    for (int i = 0; i < 12; i++) {
      float t = float(i) / 11.0;
      float k = 1.0 + (t - 0.5) * uRainbow * 0.9;
      vec2 j = vec2((t - 0.5) * uBlur * e * 2.0 * dir, (fract(t * 7.13) - 0.5) * uBlur * e * 0.7);
      vec4 sm = card(warp(d + j, k, e));
      vec3 w = vec3(1.0 - smoothstep(0.0, 0.55, t), 1.0 - abs(t - 0.5) * 1.8, smoothstep(0.45, 1.0, t));
      w = mix(vec3(1.0), max(w, 0.0), clamp(uRainbow, 0.0, 1.0));
      acc += sm.rgb * w; ws += w; aSum += sm.a;
    }
    col = vec4(acc / max(ws, vec3(0.0001)), aSum / 12.0);
  }
  float fx = p.x / uRes.x;
  float fy = p.y / uRes.y;
  float fd = max(uFade, 0.0001);
  float fe = max(uFadeY, 0.0001);
  col *= smoothstep(0.0, fd, fx) * smoothstep(0.0, fd, 1.0 - fx);
  col *= smoothstep(0.0, fe, fy) * smoothstep(0.0, fe, 1.0 - fy);
  gl_FragColor = col;
}
`

const UNIFORMS = ['uRes', 'uCard', 'uGrid', 'uPos', 'uCnt', 'uOff', 'uRows', 'uPitch', 'uStep', 'uRadius', 'uBlur', 'uStretch',
  'uSmear', 'uRainbow', 'uFade', 'uFadeY', 'uTime', 'uWobble', 'uEdge', 'uStart', 'uDepth', 'uCurve', 'uRepeat', 'uTex']

function compile(gl, type, src) {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null }
  return sh
}

function freeGL(gl, p) {
  if (gl.isContextLost()) return
  gl.useProgram(null)
  if (p.prog) {
    if (p.vs) gl.detachShader(p.prog, p.vs)
    if (p.fs) gl.detachShader(p.prog, p.fs)
    gl.deleteProgram(p.prog)
  }
  if (p.vs) gl.deleteShader(p.vs)
  if (p.fs) gl.deleteShader(p.fs)
  if (p.buf) gl.deleteBuffer(p.buf)
  if (p.tex) gl.deleteTexture(p.tex)
}

function initGL(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true })
  if (!gl) return null
  const vs = compile(gl, gl.VERTEX_SHADER, VERT)
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
  const prog = vs && fs ? gl.createProgram() : null
  if (!vs || !fs || !prog) { freeGL(gl, { vs, fs, prog }); return null }
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { freeGL(gl, { vs, fs, prog }); return null }
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  const tex = gl.createTexture()
  if (!buf || !tex) { freeGL(gl, { vs, fs, prog, buf, tex }); return null }
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'aPos')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const u = {}
  UNIFORMS.forEach((n) => (u[n] = gl.getUniformLocation(prog, n)))
  const maxTex = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048)
  return { gl, prog, vs, fs, buf, tex, u, maxTex }
}

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.decoding = 'async'
  img.onload = () => resolve(img)
  img.onerror = () => resolve(null)
  img.src = src
})

// Packs every picture, cropped to the card shape, into one canvas.
async function buildAtlas(srcs, ratio, maxTex) {
  const n = Math.max(1, srcs.length)
  const cols = Math.ceil(Math.sqrt(n))
  const rows = Math.ceil(n / cols)
  let cw = Math.min(720, Math.floor(maxTex / cols))
  let ch = Math.round(cw / ratio)
  if (ch * rows > maxTex) { ch = Math.floor(maxTex / rows); cw = Math.round(ch * ratio) }
  const canvas = document.createElement('canvas')
  canvas.width = cols * cw
  canvas.height = rows * ch
  const ctx = canvas.getContext('2d')
  const imgs = await Promise.all(srcs.map(loadImage))
  if (!ctx) return null
  imgs.forEach((img, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch
    if (!img || !img.naturalWidth) { ctx.fillStyle = '#c9c2b6'; ctx.fillRect(x, y, cw, ch); return }
    const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight)
    const w = img.naturalWidth * s, h = img.naturalHeight * s
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, cw, ch); ctx.clip()
    ctx.drawImage(img, x + (cw - w) / 2, y + (ch - h) / 2, w, h)
    ctx.restore()
  })
  return { canvas, cols, rows }
}

export default function EdgeMarquee({
  rowImages, rows = 3, directions = ['ltr', 'rtl', 'ltr'], speed = 32, draggable = true,
  cardWidth = 360, cardHeight = 250, phoneCardWidth = 180, phoneCardHeight = 128, cardGap = 26, rowGap = 26, radius = 6,
  sharp = 52, curve = 90, depth = 70, blur = 18, stretch = 140, smear = 55, rainbow = 45, wobble = 16, sideFade = 4, edgeFade = 6,
  backdropWidth = 58, backdropHeight = 60, backdropSoftness = 22, backdropOpacity = 90, backdropBlur = 10,
  background = '#f4efe7', label = 'Photographs of the yacht', children, className = '', style,
}) {
  const reduceMotion = useReducedMotion()
  const hintId = 'ebm-' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const rowCount = clamp(Math.round(rows || 3), 1, 3)
  const rootRef = useRef(null)
  const canvasRef = useRef(null)
  const inView = useInView(rootRef)

  const clean = (list) => (list || []).filter((p) => p && p.src)
  const perRow = (rowImages || []).map(clean)
  const firstList = perRow.find((l) => l.length) || []
  const rowLists = []
  for (let r = 0; r < rowCount; r++) rowLists.push(perRow[r] && perRow[r].length ? perRow[r] : rotate(firstList, Math.ceil((firstList.length * r) / rowCount)))
  const counts = rowLists.map((l) => l.length)
  const offsets = []
  let total = 0
  rowLists.forEach((l) => { offsets.push(total); total += l.length })
  const allSrcs = rowLists.flatMap((l) => l.map((p) => p.src))
  const srcKey = allSrcs.join('|')

  const [size, setSize] = useState({ w: 1200, h: 760 })
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const read = () => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height }) }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const small = size.w < 810
  const gapY = small ? Math.round(rowGap * 0.6) : rowGap
  const gapX = small ? Math.round(cardGap * 0.6) : cardGap
  const cardW = Math.max(24, small ? phoneCardWidth : cardWidth)
  const cardH = Math.max(24, small ? phoneCardHeight : cardHeight)
  const pitch = cardH + gapY
  const safeRatio = Math.round(clamp(cardW / cardH, 0.2, 5) * 50) / 50
  const step = cardW + gapX
  const edgeSpan = Math.max(size.w / 2, 300)

  const posRef = useRef([0.15, 0.55, 0.35, 0])
  const velRef = useRef([0, 0, 0, 0])
  const dragRef = useRef({ active: false, rows: [], x: 0, starts: [], lastX: 0, lastT: 0, v: 0 })
  const [dragging, setDragging] = useState(false)

  const [glOk, setGlOk] = useState(null) // null = not tried, false = flat fallback
  const glRef = useRef(null)
  const atlasRef = useRef(null)
  const dirty = useRef(true)
  const kickRef = useRef(null)
  const flatRowRefs = [useRef(null), useRef(null), useRef(null)]
  const flat = glOk === false

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const state = initGL(canvas)
    glRef.current = state
    setGlOk(!!state)
    if (!state) return
    const onLost = (e) => { e.preventDefault(); glRef.current = null; setGlOk(false) }
    canvas.addEventListener('webglcontextlost', onLost)
    return () => { canvas.removeEventListener('webglcontextlost', onLost); freeGL(state.gl, state); glRef.current = null }
  }, [])

  useEffect(() => {
    const state = glRef.current
    if (!glOk || !state || !allSrcs.length) return
    let cancelled = false
    buildAtlas(allSrcs, safeRatio, state.maxTex).then((atlas) => {
      if (cancelled || !atlas || !glRef.current) return
      const gl = state.gl
      gl.bindTexture(gl.TEXTURE_2D, state.tex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas) } catch { setGlOk(false); return }
      atlasRef.current = { cols: atlas.cols, rows: atlas.rows }
      dirty.current = true
      kickRef.current?.()
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glOk, srcKey, safeRatio])

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  const params = {
    w: size.w, h: size.h, cardW, cardH, step, pitch, radius, rowCount, counts, offsets, dirs: directions,
    speed: reduceMotion ? 0 : speed, wobble: reduceMotion ? 0 : wobble, edgeSpan,
    sharp, curve, depth, blur, stretch, smear, rainbow, sideFade, edgeFade,
  }
  const paramsRef = useRef(params)
  paramsRef.current = params
  useEffect(() => { dirty.current = true; kickRef.current?.() })

  useEffect(() => {
    if (glOk === null) return
    let raf = 0, alive = true, last = 0

    const draw = (time) => {
      const pr = paramsRef.current, pos = posRef.current
      if (glOk === false) {
        for (let r = 0; r < pr.rowCount; r++) {
          const el = flatRowRefs[r].current, n = pr.counts[r] || 1
          if (!el) continue
          const c0 = Math.ceil(pr.w / (2 * n * pr.step)) + 1
          el.style.transform = `translate3d(${(pr.w / 2 - pr.cardW / 2 - (mod(pos[r], n) + c0 * n) * pr.step).toFixed(2)}px,0,0)`
        }
        return true
      }
      const state = glRef.current, atlas = atlasRef.current, canvas = canvasRef.current
      if (!state || !atlas || !canvas) return false
      const W = Math.max(1, Math.round(pr.w * dpr)), H = Math.max(1, Math.round(pr.h * dpr))
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
      const { gl, u } = state
      gl.viewport(0, 0, W, H)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(u.uRes, W, H)
      gl.uniform2f(u.uCard, pr.cardW * dpr, pr.cardH * dpr)
      gl.uniform2f(u.uGrid, atlas.cols, atlas.rows)
      gl.uniform4f(u.uPos, pos[0], pos[1], pos[2], pos[3])
      gl.uniform4f(u.uCnt, pr.counts[0] || 1, pr.counts[1] || 1, pr.counts[2] || 1, 1)
      gl.uniform4f(u.uOff, pr.offsets[0] || 0, pr.offsets[1] || 0, pr.offsets[2] || 0, 0)
      gl.uniform1f(u.uRows, pr.rowCount)
      gl.uniform1f(u.uPitch, pr.pitch * dpr)
      gl.uniform1f(u.uStep, pr.step * dpr)
      gl.uniform1f(u.uRadius, Math.min(pr.radius, pr.cardW / 2, pr.cardH / 2) * dpr)
      gl.uniform1f(u.uBlur, pr.blur * dpr)
      gl.uniform1f(u.uStretch, pr.stretch / 100)
      gl.uniform1f(u.uDepth, pr.depth / 100)
      gl.uniform1f(u.uCurve, pr.curve / 100)
      gl.uniform1f(u.uRepeat, 0)
      gl.uniform1f(u.uSmear, pr.smear / 100)
      gl.uniform1f(u.uRainbow, pr.rainbow / 100)
      gl.uniform1f(u.uFade, pr.sideFade / 100)
      gl.uniform1f(u.uFadeY, pr.edgeFade / 100)
      gl.uniform1f(u.uTime, time / 1000)
      gl.uniform1f(u.uWobble, pr.wobble / 100)
      gl.uniform1f(u.uEdge, pr.edgeSpan * dpr)
      gl.uniform1f(u.uStart, clamp(pr.sharp / 100, 0, 0.95))
      gl.uniform1i(u.uTex, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      return true
    }

    const advance = (time) => {
      const pr = paramsRef.current
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 0
      last = time
      const pos = posRef.current, vel = velRef.current, drag = dragRef.current
      const ease = 1 - Math.exp(-dt * 2.5)
      let moved = false
      for (let r = 0; r < pr.rowCount; r++) {
        if (drag.active && drag.rows.includes(r)) continue
        const target = ((pr.dirs[r] === 'rtl' ? 1 : -1) * pr.speed) / Math.max(1, pr.step)
        vel[r] += (target - vel[r]) * ease
        if (Math.abs(vel[r]) > 0.00001) { pos[r] += vel[r] * dt; moved = true }
      }
      return moved || drag.active
    }

    const loop = (time) => {
      if (!alive) return
      const moved = advance(time)
      if (moved || dirty.current || paramsRef.current.wobble > 0) if (draw(time)) dirty.current = false
      raf = requestAnimationFrame(loop)
    }
    const kick = () => {
      if (inView) return
      cancelAnimationFrame(raf)
      const once = () => { if (!alive) return; if (draw(performance.now())) dirty.current = false; else raf = requestAnimationFrame(once) }
      raf = requestAnimationFrame(once)
    }
    kickRef.current = kick
    if (inView) raf = requestAnimationFrame(loop)
    else kick()
    return () => { alive = false; kickRef.current = null; cancelAnimationFrame(raf) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glOk, inView, dpr])

  const rowAt = (clientY) => {
    const rect = rootRef.current.getBoundingClientRect()
    return clamp(Math.floor((clientY - rect.top - rect.height / 2) / pitch + rowCount / 2), 0, rowCount - 1)
  }
  const onPointerDown = (e) => {
    if (!draggable || e.button !== 0 || e.target.closest('a,button,input,textarea,select')) return
    dragRef.current = { active: true, rows: [rowAt(e.clientY)], x: e.clientX, starts: posRef.current.slice(), lastX: e.clientX, lastT: performance.now(), v: 0 }
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e) => {
    const d = dragRef.current
    if (!d.active) return
    const now = performance.now()
    d.v = d.v * 0.4 + ((e.clientX - d.lastX) / Math.max(1, now - d.lastT)) * 0.6
    d.lastX = e.clientX; d.lastT = now
    d.rows.forEach((r) => { posRef.current[r] = d.starts[r] - (e.clientX - d.x) / step })
    dirty.current = true
  }
  const onPointerUp = () => {
    const d = dragRef.current
    if (!d.active) return
    const fling = clamp((-d.v * 1000) / step, -25, 25)
    const stale = performance.now() - d.lastT > 80
    d.rows.forEach((r) => { velRef.current[r] = stale ? 0 : fling })
    d.active = false
    setDragging(false)
  }
  const onKeyDown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    for (let r = 0; r < rowCount; r++) velRef.current[r] += e.key === 'ArrowRight' ? 4 : -4
  }

  const softPct = clamp(backdropSoftness, 0, 50)
  const edge = (dir) => `linear-gradient(${dir}, transparent 0%, #000 ${softPct}%, #000 ${100 - softPct}%, transparent 100%)`
  const panelMask = `${edge('to right')}, ${edge('to bottom')}`
  const panelBox = {
    position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', pointerEvents: 'none',
    width: `${clamp(small ? Math.max(backdropWidth, 94) : backdropWidth, 5, 100)}%`, height: `${clamp(backdropHeight, 5, 100)}%`,
    WebkitMaskImage: panelMask, maskImage: panelMask, WebkitMaskComposite: 'source-in', maskComposite: 'intersect',
  }
  const fadeX = clamp(sideFade, 0, 40), fadeY = clamp(edgeFade, 0, 40)
  const flatMask = `linear-gradient(to right, transparent 0%, #000 ${fadeX}%, #000 ${100 - fadeX}%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 ${fadeY}%, #000 ${100 - fadeY}%, transparent 100%)`
  const alts = [...new Set(rowLists.flat().map((p) => p.alt).filter(Boolean))].slice(0, 30)

  return (
    <div
      ref={rootRef} role="region" aria-roledescription="image marquee" aria-label={label} aria-describedby={hintId}
      tabIndex={0} onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      className={`ebm ${className}`}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', userSelect: 'none', outline: 'none', background,
        touchAction: draggable ? 'pan-y' : 'auto', cursor: draggable ? (dragging ? 'grabbing' : 'grab') : 'default', ...style }}
    >
      <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', display: flat ? 'none' : 'block' }} />

      {flat && firstList.length > 0 && (
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', WebkitMaskImage: flatMask, maskImage: flatMask, WebkitMaskComposite: 'source-in', maskComposite: 'intersect' }}>
          {rowLists.map((list, r) => {
            const n = list.length || 1
            const c0 = Math.ceil(size.w / (2 * n * step)) + 1
            const rc = (r - (rowCount - 1) / 2) * pitch
            const tx = size.w / 2 - cardW / 2 - (mod(posRef.current[r], n) + c0 * n) * step
            const items = []
            for (let c = 0; c < c0 * 2 + 1; c++) list.forEach((p, i) => {
              const j = c * n + i
              items.push(<img key={j} src={p.src} alt="" draggable={false} style={{ position: 'absolute', top: 0, left: j * step, width: cardW, height: cardH, maxWidth: 'none', objectFit: 'cover', borderRadius: radius }} />)
            })
            return <div key={r} ref={flatRowRefs[r]} style={{ position: 'absolute', left: 0, top: size.h / 2 + rc - cardH / 2, height: cardH, width: 1, transform: `translate3d(${tx.toFixed(2)}px,0,0)` }}>{items}</div>
          })}
        </div>
      )}

      {backdropBlur > 0 && <div aria-hidden="true" style={{ ...panelBox, backdropFilter: `blur(${backdropBlur}px)`, WebkitBackdropFilter: `blur(${backdropBlur}px)` }} />}
      {backdropOpacity > 0 && <div aria-hidden="true" style={{ ...panelBox, background, opacity: clamp(backdropOpacity, 0, 100) / 100 }} />}

      {children && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: small ? 20 : 32, pointerEvents: 'none' }}>
          <div style={{ pointerEvents: 'auto', textAlign: 'center', maxWidth: 620 }}>{children}</div>
        </div>
      )}

      <p id={hintId} className="sr-only">Use the Left and Right arrow keys to push the rows of photographs.{draggable ? ' With a mouse or touch, drag a row sideways.' : ''}</p>
      {alts.length > 0 && <ul className="sr-only" aria-label="Photographs in the marquee">{alts.map((a) => <li key={a}>{a}</li>)}</ul>}
    </div>
  )
}
