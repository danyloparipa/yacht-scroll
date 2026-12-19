import { useEffect, useRef, useState } from 'react'

// Interactive 3D model of CO. The model is built in Blender from her general arrangement drawing (Benetti BO119,
// 1:75) by source/v3/co_yacht.py and exported to model/co.glb: lofted hull, glazing laid on the skin, overhanging
// upper-deck roof, dark-grey hardtop with the black arch, two radar domes and mast, teak decks, no awnings.
// three.js and the model load only when the section comes near the viewport.

const MODEL = `${import.meta.env.BASE_URL}model/co.glb`

export default function Yacht3D() {
  const wrap = useRef(null), host = useRef(null)
  const [state, setState] = useState('idle')
  useEffect(() => {
    let dispose = () => {}, started = false
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || started) return
      started = true; setState('loading')
      Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js'), import('three/examples/jsm/environments/RoomEnvironment.js'), import('three/examples/jsm/loaders/GLTFLoader.js')]).then(([THREE, { OrbitControls }, { RoomEnvironment }, { GLTFLoader }]) => {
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
        let radar = null
        new GLTFLoader().load(MODEL, (gltf) => {
          const yacht = gltf.scene; yacht.position.x = -20.4  // centre her 40.8 m on the orbit target
          yacht.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
          radar = yacht.getObjectByName('RADAR'); scene.add(yacht); setState(s => (s === 'touched' ? s : 'ready'))
        }, undefined, () => setState('error'))
        const ctl = new OrbitControls(cam, renderer.domElement)
        Object.assign(ctl, { enableDamping: true, dampingFactor: 0.06, autoRotate: true, autoRotateSpeed: 0.6, enablePan: false, minDistance: 28, maxDistance: 110, maxPolarAngle: Math.PI * 0.49, minPolarAngle: 0.15 })
        ctl.target.set(0, 4.5, 0); renderer.domElement.style.touchAction = 'pan-y'
        ctl.addEventListener('start', () => { ctl.autoRotate = false; setState('touched') })
        const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 58 : 32; cam.updateProjectionMatrix() } // portrait screens need a wider lens to fit her 40 m
        size(); const ro = new ResizeObserver(size); ro.observe(el)
        let raf, visible = true
        const vis = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop() }); vis.observe(el)
        const loop = () => { cancelAnimationFrame(raf); if (!visible) return; if (radar) radar.rotation.y += 0.02; ctl.update(); renderer.render(scene, cam); raf = requestAnimationFrame(loop) }
        loop()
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
