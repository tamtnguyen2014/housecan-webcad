<script setup>
import { reactive, onMounted, onUnmounted } from 'vue'
import { useScene } from '../composables/3D/useScene'
import { useModelLoader } from '../composables/3D/useModelLoader'
import * as THREE from 'three'
import { TransformControls } from 'three/addons/controls/TransformControls.js'

const state = reactive({
  mounted: false,
  width: null,
  height: null,
  file: [],
  showThree: false,
  isLoading: false,
  error: null,
  selectedObject: null,
  transformMode: 'translate', // 'translate', 'rotate', 'scale'
})

const { initScene, animate, resize } = useScene()
const { initLoader, loadModel, clearModels } = useModelLoader()
const PI90 = Math.PI / 2
let scene = null
let camera = null
let renderer = null
let controls = null
let roomGroup3D = null
let raycaster = null
let mouse = null
let transformControls = null
let clickableObjects = []

const initThree = () => {
  const container = document.getElementById('canvas-container')
  const {
    scene: newScene,
    camera: newCamera,
    renderer: newRenderer,
    controls: newControls,
  } = initScene(container)

  scene = newScene
  camera = newCamera
  renderer = newRenderer
  controls = newControls
  controls.maxPolarAngle = PI90 - 0.05

  // Initialize raycaster và mouse
  raycaster = new THREE.Raycaster()
  mouse = new THREE.Vector2()

  // Room group
  roomGroup3D = new THREE.Group()
  scene.add(roomGroup3D)

  // Initialize transform controls
  initTransformControls()

  // Add click event listener
  container.addEventListener('click', onMouseClick, false)
  container.addEventListener('mousemove', onMouseMove, false)
}

const initTransformControls = () => {
  // Transform controls cho việc di chuyển object
  transformControls = new TransformControls(camera, renderer.domElement)
  transformControls.setMode(state.transformMode)
  transformControls.setSpace('world')

  // Disable orbit controls khi đang transform
  transformControls.addEventListener('dragging-changed', (event) => {
    controls.enabled = !event.value
  })

  // Listen for transform changes
  transformControls.addEventListener('change', onTransformChange)

  scene.add(transformControls)
}

const onMouseMove = (event) => {
  const rect = renderer.domElement.getBoundingClientRect()
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

  // Highlight objects on hover
  raycaster.setFromCamera(mouse, camera)
  const intersects = raycaster.intersectObjects(clickableObjects, false)

  // Reset all materials
  clickableObjects.forEach((obj) => {
    if (obj.userData.originalMaterial) {
      obj.material = obj.userData.originalMaterial
    }
  })

  // // Highlight hovered object
  // if (intersects.length > 0 && intersects[0].object !== state.selectedObject) {
  //   const hoveredObject = intersects[0].object
  //   if (!hoveredObject.userData.originalMaterial) {
  //     hoveredObject.userData.originalMaterial = hoveredObject.material
  //   }
  //   hoveredObject.material = hoveredObject.material.clone()
  //   hoveredObject.material.emissive = new THREE.Color(0x444444)
  //   renderer.domElement.style.cursor = 'pointer'
  // } else {
  //   renderer.domElement.style.cursor = 'default'
  // }
}

const onMouseClick = (event) => {
  const rect = renderer.domElement.getBoundingClientRect()
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

  raycaster.setFromCamera(mouse, camera)
  const intersects = raycaster.intersectObjects(clickableObjects, false)

  if (intersects.length > 0) {
    const clickedObject = intersects[0].object
    selectObject(clickedObject)
  } else {
    deselectObject()
  }
}

const selectObject = (object) => {
  // Deselect previous object
  if (state.selectedObject) {
    deselectObject()
  }

  // Select new object
  state.selectedObject = object

  // Attach transform controls to selected object
  transformControls.attach(object)

  // Visual feedback cho selected object
  if (!object.userData.originalMaterial) {
    object.userData.originalMaterial = object.material
  }
  object.material = object.material.clone()
  object.material.emissive = new THREE.Color(0x666666)

  console.log('Selected object:', object.userData)
}

const deselectObject = () => {
  if (state.selectedObject) {
    // Restore original material
    if (state.selectedObject.userData.originalMaterial) {
      state.selectedObject.material = state.selectedObject.userData.originalMaterial
    }

    // Detach transform controls
    transformControls.detach()

    state.selectedObject = null
  }
}

const onTransformChange = () => {
  if (state.selectedObject) {
    // Update object's transform matrix
    state.selectedObject.updateMatrixWorld(true)

    // Log new transform for debugging
    const position = state.selectedObject.position
    const rotation = state.selectedObject.rotation
    const scale = state.selectedObject.scale

    console.log('Object transformed:', {
      position: { x: position.x, y: position.y, z: position.z },
      rotation: { x: rotation.x, y: rotation.y, z: rotation.z },
      scale: { x: scale.x, y: scale.y, z: scale.z },
    })

    // Có thể emit event hoặc call callback ở đây để update data
    updateObjectTransform(state.selectedObject)
  }
}

const updateObjectTransform = (object) => {
  // Update transform matrix trong data
  if (object.userData.originalData) {
    const matrix = object.matrixWorld.clone()
    object.userData.originalData.transform = matrix.toArray()

    console.log('Updated transform matrix:', object.userData.originalData.transform)
  }
}

const setTransformMode = (mode) => {
  state.transformMode = mode
  if (transformControls) {
    transformControls.setMode(mode)
  }
}

// Helper function to check if opening intersects with wall
const isOpeningIntersectingWall = (wall, opening) => {
  const wallPos = new THREE.Vector3(wall.transform[12], wall.transform[13], wall.transform[14])
  const openingPos = new THREE.Vector3(
    opening.transform[12],
    opening.transform[13],
    opening.transform[14],
  )

  // Get wall and opening directions
  const wallForward = new THREE.Vector3(wall.transform[8], wall.transform[9], wall.transform[10])
  const openingForward = new THREE.Vector3(
    opening.transform[8],
    opening.transform[9],
    opening.transform[10],
  )

  // Check if they are roughly parallel (same direction or opposite)
  const dot = Math.abs(wallForward.dot(openingForward))
  if (dot < 0.7) return false // Not parallel enough

  // Calculate distance between wall and opening
  const distance = wallPos.distanceTo(openingPos)

  // More precise bounds checking
  const wallHalfWidth = wall.dimensions[0] / 2
  const wallHalfHeight = wall.dimensions[1] / 2
  const wallHalfDepth = wall.dimensions[2] / 2

  // Check if opening is within reasonable range of wall
  const maxDistance =
    Math.max(wallHalfWidth, wallHalfDepth) +
    Math.max(opening.dimensions[0], opening.dimensions[2]) / 2

  if (distance > maxDistance) return false

  // Additional check: ensure opening is roughly at same height level as wall
  const heightDiff = Math.abs(wallPos.y - openingPos.y)
  const maxHeightDiff = (wall.dimensions[1] + opening.dimensions[1]) / 2

  return heightDiff < maxHeightDiff
}

// Calculate relative position of opening on wall
const getOpeningRelativePosition = (wall, opening) => {
  const wallPos = new THREE.Vector3(wall.transform[12], wall.transform[13], wall.transform[14])
  const openingPos = new THREE.Vector3(
    opening.transform[12],
    opening.transform[13],
    opening.transform[14],
  )

  // Get wall's local coordinate system
  const wallRight = new THREE.Vector3(wall.transform[0], wall.transform[1], wall.transform[2])
  const wallUp = new THREE.Vector3(wall.transform[4], wall.transform[5], wall.transform[6])
  const wallForward = new THREE.Vector3(wall.transform[8], wall.transform[9], wall.transform[10])

  // Vector from wall center to opening center
  const wallToOpening = openingPos.clone().sub(wallPos)

  // Project onto wall's local axes
  const localX = wallToOpening.dot(wallRight)
  const localY = wallToOpening.dot(wallUp)
  const localZ = wallToOpening.dot(wallForward)

  return {
    x: localX,
    y: localY,
    z: localZ,
  }
}

// Create wall geometry with holes using geometry subtraction approach
const createWallWithHoles = (wall, intersectingOpenings) => {
  const dimensions = wall.dimensions
  const wallWidth = dimensions[0]
  const wallHeight = dimensions[1]
  const wallDepth = Math.max(dimensions[2], 0.05)

  if (intersectingOpenings.length === 0) {
    return new THREE.BoxGeometry(wallWidth, wallHeight, wallDepth)
  }

  // Create wall segments around openings
  const segments = []

  // Process each opening to create segments
  const processedOpenings = intersectingOpenings.map((opening) => {
    const relativePos = getOpeningRelativePosition(wall, opening)
    return {
      ...opening,
      relativeX: relativePos.x,
      relativeY: relativePos.y,
      relativeZ: relativePos.z,
    }
  })

  // Sort openings by X position
  const sortedOpenings = processedOpenings.sort((a, b) => a.relativeX - b.relativeX)

  console.log('Processing openings for wall:', sortedOpenings)

  // Create segments between openings horizontally
  let lastXPosition = -wallWidth / 2

  sortedOpenings.forEach((opening, idx) => {
    const openingWidth = opening.dimensions[0]
    const openingHeight = opening.dimensions[1]

    const openingCenterX = opening.relativeX
    const openingCenterY = opening.relativeY

    const openingStartX = openingCenterX - openingWidth / 2
    const openingEndX = openingCenterX + openingWidth / 2
    const openingBottomY = openingCenterY - openingHeight / 2
    const openingTopY = openingCenterY + openingHeight / 2

    // Left segment (before opening)
    if (openingStartX > lastXPosition + 0.01) {
      // Small tolerance
      const segmentWidth = openingStartX - lastXPosition
      const segmentCenterX = lastXPosition + segmentWidth / 2

      segments.push({
        width: segmentWidth,
        height: wallHeight,
        depth: wallDepth,
        x: segmentCenterX,
        y: 0,
        z: 0,
        type: 'left',
      })
    }

    // Top segment (above opening)
    const wallTop = wallHeight / 2
    if (openingTopY < wallTop - 0.01) {
      // There's space above
      const topSegmentHeight = wallTop - openingTopY
      const topSegmentCenterY = openingTopY + topSegmentHeight / 2

      segments.push({
        width: openingWidth,
        height: topSegmentHeight,
        depth: wallDepth,
        x: openingCenterX,
        y: topSegmentCenterY,
        z: 0,
        type: 'top',
      })
    }

    // Bottom segment (below opening)
    const wallBottom = -wallHeight / 2
    if (openingBottomY > wallBottom + 0.01) {
      // There's space below
      const bottomSegmentHeight = openingBottomY - wallBottom
      const bottomSegmentCenterY = wallBottom + bottomSegmentHeight / 2

      segments.push({
        width: openingWidth,
        height: bottomSegmentHeight,
        depth: wallDepth,
        x: openingCenterX,
        y: bottomSegmentCenterY,
        z: 0,
        type: 'bottom',
      })
    }

    lastXPosition = openingEndX
  })

  // Right segment (after last opening)
  const wallRight = wallWidth / 2
  if (lastXPosition < wallRight - 0.01) {
    const segmentWidth = wallRight - lastXPosition
    const segmentCenterX = lastXPosition + segmentWidth / 2

    segments.push({
      width: segmentWidth,
      height: wallHeight,
      depth: wallDepth,
      x: segmentCenterX,
      y: 0,
      z: 0,
      type: 'right',
    })
  }

  console.log('Created segments:', segments)

  // If no segments created, return original geometry
  if (segments.length === 0) {
    console.log('No segments created, returning original geometry')
    return new THREE.BoxGeometry(wallWidth, wallHeight, wallDepth)
  }

  // Create and merge segment geometries
  const geometries = segments.map((segment, idx) => {
    const geo = new THREE.BoxGeometry(segment.width, segment.height, segment.depth)
    geo.translate(segment.x, segment.y, segment.z)
    console.log(`Segment ${idx} (${segment.type}):`, {
      size: [segment.width, segment.height, segment.depth],
      position: [segment.x, segment.y, segment.z],
    })
    return geo
  })

  // Merge all geometries into one
  const mergedGeometry = mergeGeometries(geometries)
  return mergedGeometry || new THREE.BoxGeometry(wallWidth, wallHeight, wallDepth)
}

// Helper function to merge multiple geometries
const mergeGeometries = (geometries) => {
  if (geometries.length === 0) return null
  if (geometries.length === 1) return geometries[0]

  const mergedGeometry = new THREE.BufferGeometry()
  const positions = []
  const normals = []
  const uvs = []
  const indices = []
  let indexOffset = 0

  geometries.forEach((geo) => {
    const pos = geo.attributes.position.array
    const norm = geo.attributes.normal.array
    const uv = geo.attributes.uv.array
    const idx = geo.index ? geo.index.array : null

    positions.push(...pos)
    normals.push(...norm)
    uvs.push(...uv)

    if (idx) {
      for (let i = 0; i < idx.length; i++) {
        indices.push(idx[i] + indexOffset)
      }
    } else {
      // Generate indices if not present
      for (let i = 0; i < pos.length / 3; i++) {
        indices.push(indexOffset + i)
      }
    }

    indexOffset += pos.length / 3
  })

  mergedGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  mergedGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  mergedGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  mergedGeometry.setIndex(indices)

  return mergedGeometry
}

const drawWall3DWithHoles = (wall, index, allOpenings) => {
  if (!wall.transform || !wall.dimensions) return

  const t = wall.transform

  // Find intersecting openings
  const intersectingOpenings = allOpenings.filter((opening) =>
    isOpeningIntersectingWall(wall, opening),
  )

  console.log(`Wall ${index} has ${intersectingOpenings.length} intersecting openings`)

  // Create geometry with holes
  const geometry = createWallWithHoles(wall, intersectingOpenings)

  const material = new THREE.MeshLambertMaterial({
    color: 0x3498db,
    transparent: true,
    opacity: 0.7,
  })

  const posX = t[12]
  const posY = t[13]
  const posZ = t[14]

  const forwardVector = [t[8], t[9], t[10]]
  const rotationY = Math.atan2(forwardVector[0], forwardVector[2])

  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(posX, posY, posZ)
  mesh.rotation.y = rotationY
  mesh.castShadow = true
  mesh.receiveShadow = true

  // Add metadata for interaction
  mesh.userData = {
    type: 'wall',
    index: index,
    originalData: wall,
    hasHoles: intersectingOpenings.length > 0,
  }

  roomGroup3D.add(mesh)
  clickableObjects.push(mesh)
}

onMounted(() => {
  initThree()
  animate()
  initLoader()
  scene.visible = false
})

onUnmounted(() => {
  clearModels()
  const container = document.getElementById('canvas-container')
  if (container) {
    container.removeEventListener('click', onMouseClick)
    container.removeEventListener('mousemove', onMouseMove)
  }
  if (renderer) {
    renderer.dispose()
  }
})

const load3D = async (data) => {
  // Clear previous clickable objects
  clickableObjects = []

  if (data.rooms) {
    data.rooms.forEach((room) => {
      // Collect all openings (doors, windows, openings) first
      const openings = []
      // if (room.doors) openings.push(...room.doors.map((d) => ({ ...d, type: 'door' })))
      // if (room.windows) openings.push(...room.windows.map((w) => ({ ...w, type: 'window' })))
      if (room.openings) openings.push(...room.openings.map((o) => ({ ...o, type: 'opening' })))

      // Draw walls with holes for openings
      if (room.walls) {
        room.walls.forEach((wall, index) => {
          drawWall3DWithHoles(wall, index, openings)
        })
      }

      // Draw doors, windows, openings
      if (room.doors) {
        room.doors.forEach((door, index) => {
          drawDoor3D(door, index)
        })
      }
      if (room.windows) {
        room.windows.forEach((window, index) => {
          drawWindow3D(window, index)
        })
      }
      if (room.openings) {
        room.openings.forEach((opening, index) => {
          drawOpening3D(opening, index)
        })
      }
      if (room.objects) {
        room.objects.forEach((obj, index) => {
          drawObject3D(obj, index)
        })
      }
    })
    if (data.floors) {
      data.floors.forEach((floor, index) => {
        const matrix = new THREE.Matrix4().fromArray(floor.transform)
        const position = new THREE.Vector3()
        position.setFromMatrixPosition(matrix)
        const rotation = new THREE.Euler().setFromRotationMatrix(matrix)
        roomGroup3D.position.set(-position.x, -position.y, -position.z)
        roomGroup3D.rotation.y = -rotation.z
      })
    }
  }
}

const drawDoor3D = (door, index) => {
  if (!door.transform || !door.dimensions) return

  const t = door.transform
  const dimensions = door.dimensions

  const posX = t[12]
  const posY = t[13]
  const posZ = t[14]

  const forwardVector = [t[8], t[9], t[10]]
  const rotationY = Math.atan2(forwardVector[0], forwardVector[2])

  const width = dimensions[0]
  const height = dimensions[1]
  const depth = dimensions[2]

  const geometry = new THREE.BoxGeometry(width, height, Math.max(depth, 0.05))
  const material = new THREE.MeshLambertMaterial({
    color: 0xe67e22,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(posX, posY, posZ)
  mesh.rotation.y = rotationY
  mesh.castShadow = true

  // Add metadata for interaction
  mesh.userData = {
    type: 'door',
    index: index,
    originalData: door,
  }

  roomGroup3D.add(mesh)
  clickableObjects.push(mesh)
}

const drawWindow3D = (window, index) => {
  if (!window.transform || !window.dimensions) return

  const t = window.transform
  const dimensions = window.dimensions

  const posX = t[12]
  const posY = t[13]
  const posZ = t[14]

  const forwardVector = [t[8], t[9], t[10]]
  const rotationY = Math.atan2(forwardVector[0], forwardVector[2])

  const width = dimensions[0]
  const height = dimensions[1]
  const depth = dimensions[2]

  const geometry = new THREE.BoxGeometry(width, height, Math.max(depth, 0.02))
  const material = new THREE.MeshLambertMaterial({
    color: 0x74b9ff,
    transparent: true,
    opacity: 0.6,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(posX, posY, posZ)
  mesh.rotation.y = rotationY
  mesh.castShadow = true

  // Add metadata for interaction
  mesh.userData = {
    type: 'window',
    index: index,
    originalData: window,
  }

  roomGroup3D.add(mesh)
  clickableObjects.push(mesh)
}

const drawOpening3D = (opening, index) => {
  if (!opening.transform || !opening.dimensions) return

  const t = opening.transform
  const dimensions = opening.dimensions

  const posX = t[12]
  const posY = t[13]
  const posZ = t[14]

  const forwardVector = [t[8], t[9], t[10]]
  const rotationY = Math.atan2(forwardVector[0], forwardVector[2])

  const width = dimensions[0]
  const height = dimensions[1]
  const depth = dimensions[2]

  // Create wireframe for opening
  const geometry = new THREE.BoxGeometry(width, height, Math.max(depth, 0.02))
  const material = new THREE.MeshBasicMaterial({
    color: 0xa29bfe,
    wireframe: true,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(posX, posY, posZ)
  mesh.rotation.y = rotationY

  // Add metadata for interaction
  mesh.userData = {
    type: 'opening',
    index: index,
    originalData: opening,
  }

  roomGroup3D.add(mesh)
  clickableObjects.push(mesh)
}

const drawObject3D = (obj, index) => {
  if (!obj.transform || !obj.dimensions) return

  const t = obj.transform
  const dimensions = obj.dimensions

  const posX = t[12]
  const posY = t[13]
  const posZ = t[14]

  const forwardVector = [t[8], t[9], t[10]]
  const rotationY = Math.atan2(forwardVector[0], forwardVector[2])

  const width = dimensions[0]
  const height = dimensions[1]
  const depth = dimensions[2]

  const objectTypes = {
    table: { color: 0xe17055 },
    chair: { color: 0xfdcb6e },
    sofa: { color: 0x6c5ce7 },
    bed: { color: 0xfd79a8 },
    cabinet: { color: 0x00b894 },
    storage: { color: 0x00b894 },
  }

  const objType = obj.category ? Object.keys(obj.category)[0] : 'unknown'
  const objInfo = objectTypes[objType] || { color: 0x95a5a6 }

  const geometry = new THREE.BoxGeometry(width, height, depth)
  const material = new THREE.MeshLambertMaterial({
    color: objInfo.color,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(posX, posY, posZ)
  mesh.rotation.y = rotationY
  mesh.castShadow = true
  mesh.receiveShadow = true

  // Add metadata for interaction
  mesh.userData = {
    type: 'object',
    category: objType,
    index: index,
    originalData: obj,
  }

  roomGroup3D.add(mesh)
  clickableObjects.push(mesh)
}

const handleChooseFile = (uploadFile) => {
  state.file = [uploadFile]
  state.showThree = true
  loadFile()
}

const loadFile = async () => {
  if (!state.file[0]?.raw) return

  state.isLoading = true
  state.error = null

  try {
    const file = state.file[0].raw

    if (file.type === 'application/json') {
      const reader = new FileReader()

      reader.onload = async (e) => {
        try {
          const data = JSON.parse(e.target.result)
          console.log('Loaded JSON data:', data)
          load3D(data)

          scene.visible = true
        } catch (error) {
          console.error('Error parsing JSON:', error)
          state.error = 'Invalid JSON file format'
        }
      }

      reader.onerror = () => {
        state.error = 'Error reading file'
      }

      reader.readAsText(file)
    } else {
      state.error = 'Please upload a JSON file'
    }
  } catch (error) {
    console.error('Failed to load file:', error)
    state.error = 'Failed to load file'
  } finally {
    state.isLoading = false
  }
}

// Expose methods for external use
defineExpose({
  setTransformMode,
  deselectObject,
  state,
})
</script>

<template>
  <div class="flex flex-col h-full">
    <el-header class="header border-b border-[#ebebeb]">
      <div class="flex items-center justify-between h-full">
        <h1 class="text-xl font-bold">3D</h1>

        <!-- Transform controls -->
        <div v-if="state.showThree" class="flex items-center gap-2">
          <el-button-group>
            <el-button
              :type="state.transformMode === 'translate' ? 'primary' : 'default'"
              @click="setTransformMode('translate')"
              size="small"
            >
              Move
            </el-button>
            <el-button
              :type="state.transformMode === 'rotate' ? 'primary' : 'default'"
              @click="setTransformMode('rotate')"
              size="small"
            >
              Rotate
            </el-button>
            <el-button
              :type="state.transformMode === 'scale' ? 'primary' : 'default'"
              @click="setTransformMode('scale')"
              size="small"
            >
              Scale
            </el-button>
          </el-button-group>

          <el-button v-if="state.selectedObject" @click="deselectObject" size="small" type="info">
            Deselect
          </el-button>
        </div>
      </div>
    </el-header>

    <div class="flex items-center justify-center h-full">
      <div class="relative w-full h-full">
        <div
          v-if="!state.showThree"
          class="absolute top-0 left-0 right-0 flex items-center justify-center w-full h-full mx-auto bg-white rounded-b-3xl w"
        >
          <div class="relative flex flex-col w-full overflow-hidden preview-disable max-w-[50rem]">
            <el-upload
              ref="uploadRef"
              v-model:file-list="state.file"
              action="#"
              drag
              :class="`custom-upload-file ${state.file && state.file.length >= 1 ? 'hidden' : ''}`"
              :multiple="true"
              :auto-upload="false"
              :limit="1"
              class="w-full"
              :on-change="handleChooseFile"
              :show-file-list="false"
            >
              <div class="relative overflow-hidden text-center">
                <svg-icon name="upload" class="text-[35px] text-[#dddfe7]" />
                <p class="text-[12px] leading-[20px] text-[#303133]">
                  Drag & drop files here or click to upload
                </p>
              </div>
            </el-upload>
          </div>
        </div>

        <div id="canvas-container" class="w-full h-full"></div>

        <!-- Object info panel -->
        <div
          v-if="state.selectedObject && state.showThree"
          class="absolute max-w-sm p-4 border rounded-lg shadow-lg top-4 right-4 bg-white/90 backdrop-blur-sm"
        >
          <h3 class="mb-2 font-semibold text-gray-800">Selected Object</h3>
          <div class="space-y-1 text-sm">
            <p><span class="font-medium">Type:</span> {{ state.selectedObject.userData.type }}</p>
            <p v-if="state.selectedObject.userData.category">
              <span class="font-medium">Category:</span>
              {{ state.selectedObject.userData.category }}
            </p>
            <p v-if="state.selectedObject.userData.hasHoles">
              <span class="font-medium">Has Holes:</span>
              <span class="text-green-600">Yes</span>
            </p>
            <p><span class="font-medium">Position:</span></p>
            <div class="ml-2 text-xs text-gray-600">
              <p>X: {{ state.selectedObject.position.x.toFixed(3) }}</p>
              <p>Y: {{ state.selectedObject.position.y.toFixed(3) }}</p>
              <p>Z: {{ state.selectedObject.position.z.toFixed(3) }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
