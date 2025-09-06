import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export function useScene() {
  let scene = null
  let camera = null
  let renderer = null
  let controls = null
  let gridHelper = null

  const initScene = (container) => {
    const width = container.offsetWidth
    const height = container.offsetHeight

    // Initialize scene
    scene = new THREE.Scene()
    scene.background = new THREE.Color(0x222627)

    // Initialize camera
    camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000)
    camera.position.set(0.1, 10, 10)
    scene.add(camera)

    // Add lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 3)
    scene.add(ambientLight)

    // Add grid helper
    gridHelper = new THREE.GridHelper(100, 100)
    scene.add(gridHelper)

    // Initialize renderer
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.setClearColor(0xffffff)
    renderer.setSize(width, height)
    container.appendChild(renderer.domElement)

    // Initialize controls
    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.25
    controls.enableZoom = true

    return {
      scene,
      camera,
      renderer,
      controls,
    }
  }

  const animate = () => {
    if (renderer && scene && camera) {
      controls.update()
      renderer.render(scene, camera)
      requestAnimationFrame(animate)
    }
  }

  const resize = (width, height) => {
    if (camera && renderer) {
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    }
  }

  return {
    initScene,
    animate,
    resize,
  }
}
