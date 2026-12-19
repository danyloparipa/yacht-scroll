import { useEffect, useRef, useState } from 'react'

// Interactive 3D model of CO, built in code from her general arrangement drawing (Benetti BO119, 1:75):
// hull lines, deck heights and superstructure footprints in metres. Styled after her photographs:
// white hull, dark tinted glass, dark-grey hardtop with two black radar domes, teak decks, no awnings.
// Blender axes are kept in the tables (x: stern 0 -> bow 40.8, y: beam, z: up from the waterline) and
// mapped to three.js as (x, z, -y). three.js loads only when the section comes near the viewport.

const HB = [[0, 3.95], [2, 4.15], [4, 4.2], [26, 4.2], [28, 4.12], [30, 4.05], [32, 3.8], [34, 3.4], [35, 3.25], [36, 2.9], [38, 2.2], [39, 1.75], [40, 1.0], [40.5, 0.45], [40.8, 0.06]]
const KEEL = [[0, -0.45], [4, -1.0], [10, -1.7], [14, -2.0], [30, -2.0], [35, -1.65], [37.5, -1.0], [39.0, -0.2], [39.8, 0.6], [40.8, 3.0]]
const TOP = [[0, 1.0], [8.55, 1.0], [8.6, 4.0], [34, 4.0], [37, 4.25], [40.8, 4.65]]
const T = [0.0, 0.03, 0.08, 0.16, 0.28, 0.45, 0.62, 0.8, 0.92, 1.0]
const W = [0.0, 0.30, 0.58, 0.80, 0.93, 0.99, 1.0, 1.0, 0.995, 0.985]

const interp = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0) }
  return pts[pts.length - 1][1]
}

function build(THREE) {
  const g = new THREE.Group()
  const M = {
    hull: new THREE.MeshPhysicalMaterial({ color: 0xf2f3f4, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b1118, roughness: 0.06, metalness: 0.3, clearcoat: 1 }),
    teak: new THREE.MeshStandardMaterial({ color: 0x8c6243, roughness: 0.75 }),
    top: new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.45 }),
    black: new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.35 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.25, metalness: 1 }),
    water: new THREE.MeshPhysicalMaterial({ color: 0x46b6c8, roughness: 0.05, transmission: 0.2 }),
    cush: new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.9 }),
    rail: new THREE.MeshPhysicalMaterial({ color: 0x9fb4bd, roughness: 0.05, transparent: true, opacity: 0.35 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.3 }),
  }
  const add = (geo, m, shadow = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o }

  // ---- hull loft: one ring of points per station, mirrored across the centreline
  const xs = [...new Set([0, 0.25, ...Array.from({ length: 16 }, (_, i) => (i + 1) * 0.5), 8.55, 8.6, ...Array.from({ length: 63 }, (_, i) => 8.6 + (i + 1) * 0.5), 40.6, 40.8].filter(x => x <= 40.8).map(x => +x.toFixed(3)))].sort((a, b) => a - b)
  const rings = xs.map(x => {
    const zt = interp(TOP, x); let zk = interp(KEEL, x); if (zk > zt - 0.3) zk = zt - 0.3
    const half = T.map((t, k) => { const z = zk + t * (zt - zk), rake = x > 33 ? (1 - t) * 1.3 : 0; return [x, Math.max(0.03, interp(HB, Math.min(40.8, x + rake))) * W[k], z] })
    return [...half.slice(1).reverse().map(([x, y, z]) => [x, -y, z]), half[0], ...half.slice(1)]
  })
  const P = (p) => [p[0], p[2], -p[1]]
  const side = [], deck = [], deckStep = []
  const quad = (arr, a, b, c, d) => arr.push(...P(a), ...P(b), ...P(c), ...P(a), ...P(c), ...P(d))
  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r], b = rings[r + 1], n = a.length
    for (let i = 0; i < n - 1; i++) quad(side, a[i], a[i + 1], b[i + 1], b[i])
    const flat = Math.abs(a[n - 1][2] - b[n - 1][2]) < 1
    quad(flat ? deck : deckStep, a[n - 1], a[0], b[0], b[n - 1])
  }
  const tri = (arr, m) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); geo.computeVertexNormals(); return add(geo, m) }
  // side normals: average per position so the hull shades smoothly
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(side, 3))
  const merged = mergeSmooth(THREE, sg); add(merged, M.hull)
  tri(deck, M.teak); tri(deckStep, M.hull)
  // transom
  const tr = rings[0], tArr = []; for (let i = 1; i < tr.length - 1; i++) tArr.push(...P(tr[0]), ...P(tr[i]), ...P(tr[i + 1])); tri(tArr, M.hull)

  // ---- helpers for extruded deck shapes (outline in plan, extruded between two heights)
  const prism = (pts, z0, z1, m, bevel = 0) => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
    const geo = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 16 })
    geo.rotateX(-Math.PI / 2); geo.translate(0, z0, 0)
    return add(geo, m)
  }
  const outline = (x0, x1, inset, step = 0.4) => {
    const n = Math.max(2, Math.floor((x1 - x0) / step) + 1), xs2 = Array.from({ length: n }, (_, i) => x0 + (x1 - x0) * i / (n - 1))
    return [...xs2.map(x => [x, -(interp(HB, x) - inset)]), ...xs2.slice().reverse().map(x => [x, interp(HB, x) - inset])]
  }
  const rounded = (x0, x1, hw, rf = 0, ra = 0, n = 12) => {
    const pts = [[x0 + ra * hw, -hw]]
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; pts.push([x1 - rf * hw + rf * hw * Math.cos(a), hw * Math.sin(a)]) }
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + Math.PI * i / n; pts.push([x0 + ra * hw + ra * hw * Math.cos(a), hw * Math.sin(a)]) }
    return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-4)
  }
  const box = (x0, y0, z0, x1, y1, z1, m) => prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, m)
  const cyl = (r, h, x, z, y, m, seg = 24) => { const o = add(new THREE.CylinderGeometry(r, r, h, seg), m); o.position.set(x, z, -y); return o }

  // beach terrace: pool and sunpad
  prism(rounded(0.8, 3.6, 1.45, 0.3, 0.3), 1.0, 1.12, M.hull)
  prism(rounded(0.95, 3.45, 1.3, 0.3, 0.3), 1.0, 1.125, M.water)
  box(4.4, -1.6, 1.0, 6.6, 1.6, 1.35, M.cush)
  // main deck: aft salon glass, overhang, glazing bands, lower windows, waterline stripe
  box(8.52, -3.6, 1.05, 8.6, 3.6, 3.85, M.glass)
  prism(outline(7.2, 8.7, 0.05), 3.72, 4.0, M.hull)
  prism(outline(11.4, 19.4, -0.025), 2.55, 3.75, M.glass)
  prism(outline(19.0, 35.2, -0.025), 2.95, 3.88, M.glass)
  prism(outline(15.7, 19.5, -0.02), 0.78, 1.38, M.glass)
  prism(outline(21.4, 25.6, -0.02), 0.78, 1.38, M.glass)
  prism(outline(0.05, 39.5, -0.012, 0.3), 0.02, 0.16, M.blue)
  for (const x of [27.4, 27.9, 29.3, 29.8, 31.2, 32.8, 33.3]) for (const s of [-1, 1]) { const o = cyl(0.17, 0.08, x, 1.25, s * (interp(HB, x) + 0.01), M.glass, 20); o.rotation.x = Math.PI / 2 }
  // upper deck house, sun deck, railings
  prism(rounded(12.3, 30.4, 3.75, 0.9, 0, 14), 4.0, 6.55, M.hull, 0.05)
  prism(rounded(12.6, 30.2, 3.78, 0.9, 0, 14), 4.75, 6.25, M.glass)
  prism(rounded(10.9, 31.0, 3.85, 0.8, 0.35, 14), 6.5, 6.85, M.hull, 0.04)
  prism(rounded(11.2, 29.8, 3.55, 0.7, 0.3, 14), 6.85, 6.88, M.teak)
  for (const s of [-1, 1]) { box(11.6, s * 3.62 - 0.02, 6.85, 28.0, s * 3.62 + 0.02, 7.85, M.rail); box(7.4, s * 4.08 - 0.02, 4.0, 12.3, s * 4.08 + 0.02, 5.0, M.rail) }
  box(11.5, -3.6, 6.85, 11.56, 3.6, 7.85, M.rail); box(7.3, -4.05, 4.0, 7.36, 4.05, 5.0, M.rail)
  // sun deck lounge
  box(22.5, -2.2, 6.88, 26.5, 2.2, 7.3, M.cush)
  box(14.0, -2.6, 6.88, 15.2, 2.6, 7.4, M.cush)
  // dark-grey hardtop on swept struts, as in her photographs
  prism(rounded(12.0, 26.6, 3.25, 0.6, 0.25, 12), 9.0, 9.25, M.top, 0.05)
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape([[19.0, 6.85], [21.2, 6.85], [18.6, 9.0], [16.9, 9.0]].map(([x, z]) => new THREE.Vector2(x, z)))
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.28, bevelEnabled: false }); geo.translate(0, 0, -s * 2.95 - 0.14)
    add(geo, M.top)
    cyl(0.07, 2.15, 12.6, 7.93, s * 2.9, M.steel, 12)
  }
  // black mast arch with two radar domes and the open-array radar
  box(16.0, -1.6, 9.25, 16.8, 1.6, 9.55, M.black)
  for (const s of [-1, 1]) {
    cyl(0.18, 0.6, 16.4, 9.85, s * 1.25, M.black, 16)
    const d = add(new THREE.SphereGeometry(0.62, 32, 20), M.black); d.position.set(16.4, 10.55, -s * 1.25)
    const b = add(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 32), M.black); b.position.set(16.4, 10.25, -s * 1.25)
  }
  cyl(0.12, 4.2, 16.4, 11.6, 0, M.black, 12)
  box(16.2, -1.3, 12.6, 16.6, 1.3, 12.72, M.black)
  const radar = add(new THREE.BoxGeometry(2.2, 0.12, 0.16), M.black); radar.position.set(16.5, 12.06, 0); radar.name = 'radar' // spins about its own centre
  // foredeck: jacuzzi, sunpad and sofas, bow rail
  prism(rounded(33.3, 36.1, 1.05, 0.9, 0.9), 4.1, 4.55, M.hull, 0.03)
  prism(rounded(33.5, 35.9, 0.88, 0.9, 0.9), 4.1, 4.5, M.water)
  box(31.0, -1.7, 4.0, 33.0, 1.7, 4.42, M.cush)
  for (const s of [-1, 1]) box(30.9, s * 2.2 - 0.5, 4.0, 33.0, s * 2.2 + 0.5, 4.55, M.cush)
  for (const s of [-1, 1]) {
    const pts = Array.from({ length: 30 }, (_, i) => { const x = 30.8 + i * (40.4 - 30.8) / 29; return new THREE.Vector3(x, interp(TOP, x) + 0.95, -s * (interp(HB, x) - 0.15)) })
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.03, 8), M.steel, false)
  }
  g.position.x = -20.4
  return g
}

// merge coincident vertices so computeVertexNormals averages across faces (smooth hull, crisp chine at the bow rake)
function mergeSmooth(THREE, geo) {
  const pos = geo.attributes.position, map = new Map(), idx = [], verts = []
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
    let j = map.get(k); if (j === undefined) { j = verts.length / 3; map.set(k, j); verts.push(pos.getX(i), pos.getY(i), pos.getZ(i)) }
    idx.push(j)
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); out.setIndex(idx); out.computeVertexNormals()
  return out
}

export default function Yacht3D() {
  const wrap = useRef(null), host = useRef(null)
  const [state, setState] = useState('idle')
  useEffect(() => {
    let dispose = () => {}, started = false
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || started) return
      started = true; setState('loading')
      Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js'), import('three/examples/jsm/environments/RoomEnvironment.js')]).then(([THREE, { OrbitControls }, { RoomEnvironment }]) => {
        const el = host.current; if (!el) return
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0
        el.appendChild(renderer.domElement)
        const scene = new THREE.Scene()
        // sky: deep blue overhead fading to a soft haze at the horizon; the fog uses the haze so the sea melts into it
        const HAZE = 0xa9bccb, sky = document.createElement('canvas'); sky.width = 2; sky.height = 256
        const sg = sky.getContext('2d'), gr = sg.createLinearGradient(0, 0, 0, 256)
        gr.addColorStop(0, '#3f6c93'); gr.addColorStop(0.62, '#8fabc2'); gr.addColorStop(1, '#a9bccb')
        sg.fillStyle = gr; sg.fillRect(0, 0, 2, 256)
        const skyTex = new THREE.CanvasTexture(sky); skyTex.colorSpace = THREE.SRGBColorSpace
        scene.background = skyTex; scene.fog = new THREE.Fog(HAZE, 90, 280)
        const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
        const cam = new THREE.PerspectiveCamera(32, 1, 0.5, 900); cam.position.set(-36, 14, 40)
        scene.add(new THREE.HemisphereLight(0xdfeaf5, 0x0b2a3a, 0.9))
        const sun = new THREE.DirectionalLight(0xfff2e0, 2.6); sun.position.set(30, 60, 25); sun.castShadow = true
        Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004
        scene.add(sun)
        const sea = new THREE.Mesh(new THREE.CircleGeometry(420, 96), new THREE.MeshStandardMaterial({ color: 0x0c3048, roughness: 0.6, metalness: 0, envMapIntensity: 0.25 }))
        sea.rotation.x = -Math.PI / 2; sea.position.y = 0.0; sea.receiveShadow = true; scene.add(sea)
        const yacht = build(THREE); scene.add(yacht)
        const radar = yacht.getObjectByName('radar')
        const ctl = new OrbitControls(cam, renderer.domElement)
        Object.assign(ctl, { enableDamping: true, dampingFactor: 0.06, autoRotate: true, autoRotateSpeed: 0.6, enablePan: false, minDistance: 28, maxDistance: 110, maxPolarAngle: Math.PI * 0.49, minPolarAngle: 0.15 })
        ctl.target.set(0, 4.5, 0); renderer.domElement.style.touchAction = 'pan-y'
        ctl.addEventListener('start', () => { ctl.autoRotate = false; setState('touched') })
        const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 58 : 32; cam.updateProjectionMatrix() } // portrait screens need a wider lens to fit her 40 m
        size(); const ro = new ResizeObserver(size); ro.observe(el)
        let raf, visible = true
        const vis = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop() }); vis.observe(el)
        const loop = () => { cancelAnimationFrame(raf); if (!visible) return; if (radar) radar.rotation.y += 0.02; ctl.update(); renderer.render(scene, cam); raf = requestAnimationFrame(loop) }
        loop(); setState(s => (s === 'touched' ? s : 'ready'))
        dispose = () => { cancelAnimationFrame(raf); ro.disconnect(); vis.disconnect(); ctl.dispose(); renderer.dispose(); pm.dispose(); renderer.domElement.remove() }
      }).catch(() => setState('error'))
    }, { rootMargin: '400px' })
    io.observe(wrap.current)
    return () => { io.disconnect(); dispose() }
  }, [])
  return (
    <section id="model" className="m3d" ref={wrap}>
      <div className="m3d-head rv">
        <span className="kicker">In 3D</span>
        <h2>Walk around<br /><em>her.</em></h2>
        <p>Drag to turn CO around, pinch or scroll to come closer. Built from her general arrangement drawings, 40.8 metres stem to stern.</p>
      </div>
      <div className="m3d-stage" ref={host}>
        {state !== 'touched' && <span className="m3d-hint">{state === 'error' ? '3D view unavailable on this device' : state === 'ready' ? 'Drag to rotate' : 'Loading 3D model…'}</span>}
      </div>
    </section>
  )
}
