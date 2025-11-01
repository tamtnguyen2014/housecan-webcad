<script setup>
import IconVector from '@/components/icons/IconVector.vue'
import IconEquipment from '@/components/icons/IconEquipment.vue'
import IconClose from '@/components/icons/IconClose.vue'
import { reactive, onMounted, watch } from 'vue'
import { FloorPlanViewer, DrawMode } from '@/FloorPlan/presentation/FloorPlanViewer'
import { FloorPlan, Room } from '@/FloorPlan/domain/models/FloorPlan'
import { Opening } from '@/FloorPlan/domain/models/RoomElements'
import RoomContextMenu from '@/components/RoomContextMenu.vue'
import OpeningContextMenu from '@/components/OpeningContextMenu.vue'
import { Upload, ArrowDown } from '@element-plus/icons-vue'

const state = reactive({
  scanData: null,
  activeMenu: '',
  rectangleType: '',
  transformer: {
    name: null,
    height: null,
    width: null,
  },
  isDrawing: false,
  drawStartPos: null,
  showUpload: true,
  file: [],
  isAutoLoad: true,
  // Dimension states
  isDimensionVisible: false,
  dimensionSettings: {
    lineColor: '#ff6b35',
    textColor: '#1f2937',
    fontSize: 11,
    offsetDistance: 20,
    globalOffsetDistance: 60, // Thêm setting cho global offset
  },
  floorPlan: null, // The OOP FloorPlan instance
  selectedRoomId: null, // ID of the currently selected room
  roomsToMerge: [],
  contextMenu: {
    visible: false,
    top: 0,
    left: 0,
    roomId: null,
  },
  openingContextMenu: {
    visible: false,
    top: 0,
    left: 0,
    openingId: null,
  },
  isDeleteWallMode: false,
  isAddWallMode: false,
  // Wall drawing states
  isDrawingWall: false,
  // Door drawing states
  isDrawingDoor: false,
  selectedDoorType: null,
  // Stair drawing states
  isDrawingStair: false,
  selectedStairType: null,
  // BIM drawing states
  isDrawingBim: false,
  // Pillar drawing states
  isDrawingPillar: false,
  // Grid settings - Module range (mm per cell)
  gridUnit: 900, // Default 900mm per cell (minimum value)
  // Zoom settings
  currentZoom: 1.0,
  // Room drawing settings
  drawMode: 'none',
  isDrawingRoom: false,
  currentPoints: 0,
  // Snap settings
  currentSnapValue: '1',
  selectedRoomType: null,
})

let viewer = null

const handleChooseMenu = (menu) => {
  state.activeMenu = menu
}

// Flag to prevent watch from triggering during internal updates
let isInternalUpdate = false

watch(() => state.floorPlan, (newPlan) => {
  // Skip update if it's an internal update (resize, drag, etc.)
  if (isInternalUpdate) {
    // //console.log('Skipping watch update - internal operation in progress')
    isInternalUpdate = false
    return
  }

  if (viewer && newPlan) {
    const flattenedData = newPlan.getFlattenedActiveElementsForViewer();
    viewer.updateData(flattenedData);
  }
}, { deep: true });

onMounted(async () => {
  const container = document.getElementById('2d-container')
  viewer = new FloorPlanViewer(container)

  // Set FloorPlan reference
  viewer.setFloorPlan(state.floorPlan);

  // Set initial grid unit
  viewer.setGridUnit(state.gridUnit);
  state.currentZoom = viewer.getZoom();
  // //console.log('Initial grid unit set to:', state.gridUnit, 'mm/cell');

  viewer.eventBus.on('room-selection-changed', (selectedRoomIds) => {
    if (selectedRoomIds.length === 1) {
      state.selectedRoomId = selectedRoomIds[0];
      // //console.log(`Room selected: ${state.selectedRoomId}`);
    } else {
      state.selectedRoomId = null;
      // //console.log('No room selected');
    }
  });
  
  // Listen for stair created events
  viewer.eventBus.on('stair-created', handleStairCreated);
  
  // Listen for door created events
  viewer.eventBus.on('door-created', handleDoorCreated);
  
  // Listen for BIM created events
  viewer.eventBus.on('bim-created', handleBimCreated);
  
  // Listen for Pillar created events
  viewer.eventBus.on('pillar-created', handlePillarCreated);
  
  // Listen for Wall created events
  viewer.eventBus.on('wall-created', handleWallCreated);

  viewer.eventBus.on('room-selected', (roomId) => {
    state.selectedRoomId = roomId;
    // //console.log(`2D.vue: Room ${roomId} selected.`);
  });
  viewer.eventBus.on('room-deselected', (roomId) => {
    if (state.selectedRoomId === roomId) {
      state.selectedRoomId = null;
    }
    // //console.log(`2D.vue: Room ${roomId} deselected.`);
  });
  viewer.eventBus.on('room-dragged', (roomId, delta) => {
    if (state.floorPlan) {
      state.floorPlan.moveRoom(roomId, delta);
    }
  });

  // Handle rooms-dragged event (plural - emitted after drag ends)
  viewer.eventBus.on('rooms-dragged', (payload) => {
    if (state.floorPlan) {
      isInternalUpdate = true // Prevent watch from triggering
      payload.forEach((draggedRoom) => {
        // Update the room's transform in the model
        const room = state.floorPlan.getRoomById(draggedRoom.roomId);
        if (room && room.floors[0]) {
          // Get current transform and update position
          const transform = room.floors[0].transform.toArray();
          transform[12] += draggedRoom.delta.x;
          transform[14] += draggedRoom.delta.y;
          state.floorPlan.updateRoomTransform(draggedRoom.roomId, transform);
        }
      });

    }
  });

  // Handle room-resized event
  viewer.eventBus.on('room-resized', (payload) => {
    if (state.floorPlan) {
      isInternalUpdate = true // Prevent watch from triggering
      const success = state.floorPlan.updateRoomGeometry(
        payload.roomId,
        payload.newPolygon,
        payload.newCenter,
        payload.newTransform
      );
      if (success) {
        // //console.log(`Room ${payload.roomId} geometry updated after resize`);
        // DO NOT call viewer.updateData() here - the renderer has already updated visuals
        // The model is now in sync, no need to re-render
      }
    }
  });

  viewer.eventBus.on('room-context-menu', (payload) => {
    state.contextMenu.visible = true;
    state.contextMenu.top = payload.top;
    state.contextMenu.left = payload.left;
    state.contextMenu.roomId = payload.roomId;
  });
  viewer.eventBus.on('opening-context-menu', (payload) => {
    state.openingContextMenu.visible = true;
    state.openingContextMenu.top = payload.top;
    state.openingContextMenu.left = payload.left;
    state.openingContextMenu.openingId = payload.openingId;
  });
  window.addEventListener('click', (event) => {
    if (state.contextMenu.visible) {
      state.contextMenu.visible = false;
    }
    if (state.openingContextMenu.visible) {
      state.openingContextMenu.visible = false;
    }
    // Auto-cancel wall modes when clicking outside (on canvas/stage)
    // Check if click is on the canvas area
    const target = event.target;
    if (target && (target.tagName === 'CANVAS' || target.closest('#2d-container'))) {
      if (state.isDeleteWallMode) {
        // Don't auto-cancel if we're clicking on a wall (let the wall-clicked handler deal with it)
        // This will be handled by wall-clicked event
      }
      if (state.isAddWallMode) {
        // Don't auto-cancel if we're clicking on a deleted wall
        // This will be handled by wall-clicked event
      }
    }
  });
  viewer.eventBus.on('wall-clicked', (payload) => {
    if (state.isDeleteWallMode && state.floorPlan) {
      const { roomId, wallId } = payload;
      const success = state.floorPlan.removeWall(roomId, wallId);
      if (success) {
        // //console.log(`Wall ${wallId} deleted from room ${roomId}`);
        // Update viewer to reflect wall deletion
        const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
        viewer.updateData(flattenedData);
        viewer.render(true);
        state.isDeleteWallMode = false;
      }
    } else if (state.isAddWallMode && state.floorPlan) {
      const { roomId, wallId, room } = payload;
      // Check if the wall is deleted before trying to add it back
      const wall = room.walls.find(w => w.id === wallId);
      if (wall && wall.isDeleted) {
        const success = state.floorPlan.addWall(roomId, wallId);
        if (success) {
          // //console.log(`Wall ${wallId} restored in room ${roomId}`);
          // Update viewer to reflect wall restoration
          const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
          viewer.updateData(flattenedData);
          viewer.render(true);
          state.isAddWallMode = false;
        }
      } else {
        // console.warn(`Wall ${wallId} is not deleted. Cannot add it back.`);
        alert('This wall is not deleted. You can only add back deleted walls.');
      }
    }
  });
  viewer.eventBus.on('room-rotated', (payload) => {
    if (state.floorPlan && payload.roomId && payload.angle !== undefined) {
      // Gọi rotateRoom từ FloorPlan model
      state.floorPlan.rotateRoom(payload.roomId, {
        angle: payload.angle,
        center: payload.center
      });

      // Cập nhật viewer
      const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
      viewer.updateData(flattenedData);
      handleToggleRotateMode();
    }
  });
  // Listen for room-created event
  viewer.eventBus.on('room-created', handleRoomCreated)

  // Listen for zoom changes để update UI
  viewer.eventBus.on('zoom-changed', (payload) => {
    state.currentZoom = payload.scale
    // //console.log(`Zoom changed to: ${payload.percentage}%`)
  })

  if (state.isAutoLoad) {
   const jsonData = await loadScanData()
    if (jsonData) {
      state.floorPlan = FloorPlan.fromJson(jsonData);
      // //console.log("this is state floor plan: ",state.floorPlan)
      const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
      viewer.loadData(flattenedData);
    }
    viewer.render();

    // Reset zoom to 80% after render (better overview)
    setTimeout(() => {
      viewer.setZoom(0.8);
      state.currentZoom = 0.8;
      // //console.log('Zoom reset to 80% after load');
    }, 100);
  }
})

const loadScanData = async () => {
  try {
    const response = await fetch('/bim-test-20251022.json')
    state.scanData = await response.json()
    // //console.log('Loaded scan data:', state.scanData)
    return state.scanData
  } catch (error) {
    // console.error('Error loading scan data:', error)
    return null
  }
}


const handleDrawWall = () => {
  // Toggle wall drawing mode
  state.isDrawingWall = !state.isDrawingWall
  
  if (state.isDrawingWall) {
    // Disable other drawing modes
    state.isDrawingDoor = false
    state.isDrawingStair = false
    state.isDrawingBim = false
    state.isDrawingPillar = false
    state.isDrawingRoom = false
    
    // Enable wall drawing in viewer
    if (viewer) {
      viewer.enableWallDrawing()
    }
  } else {
    // Disable wall drawing
    if (viewer) {
      viewer.disableWallDrawing()
    }
  }
}

const handleChooseFile = (uploadFile) => {
  state.file = [uploadFile]
  state.showUpload = false
  const reader = new FileReader()
  reader.onload = (e) => {
      const jsonData = JSON.parse(e.target.result)
      setTimeout(async () => {
        const container = document.getElementById('2d-container')
        viewer = new FloorPlanViewer(container)

        // Set FloorPlan reference
        viewer.setFloorPlan(state.floorPlan);

        // Convert to OOP model here as well
        if (jsonData) {
          state.floorPlan = FloorPlan.fromJson(jsonData);
        const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
        viewer.loadData(flattenedData);
        viewer.render();

        // Reset zoom to 80% after render (better overview)
        setTimeout(() => {
          viewer.setZoom(0.8);
          state.currentZoom = 0.8;
          // //console.log('Zoom reset to 80% after file upload');
        }, 100);
      }
    }, 100)
  }
  reader.readAsText(state.file[0].raw)
  loadScanData()
}

// Improved dimension handling
const handleToggleDimension = () => {
  if (!viewer || !viewer.dimensionHelper) {
    return
  }

  state.isDimensionVisible = !state.isDimensionVisible
  viewer.toggleDimensions()
}



// Dimension settings handlers
const updateDimensionColors = () => {
  if (!viewer) return

  viewer.setDimensionColors(state.dimensionSettings.lineColor, state.dimensionSettings.textColor)
}

const updateDimensionFontSize = () => {
  if (!viewer) return

  viewer.setDimensionFontSize(state.dimensionSettings.fontSize)
}

const updateDimensionOffset = () => {
  if (!viewer) return

  viewer.setDimensionOffset(state.dimensionSettings.offsetDistance)
}

// Thêm handler cho global dimension offset
const updateGlobalDimensionOffset = () => {
  if (!viewer) return

  viewer.setGlobalDimensionOffset(state.dimensionSettings.globalOffsetDistance)
}

const refreshDimensions = () => {
  if (!viewer) return

  viewer.refreshDimensions()
}


// Menu data
const menus = {
  room: [
    { key: 'bedroom', name: 'Bedroom' },
    { key: 'living', name: 'Living Room' },
    { key: 'kitchen', name: 'Kitchen' },
    { key: 'bathroom', name: 'Bathroom' },
    { key: 'office', name: 'Office' },
    { key: 'storage', name: 'Storage' },
    { key: 'dining', name: 'Dining Room' },
    { key: 'western', name: 'Western Style Room' },
    { key: 'japanese', name: 'Japanese Style Room (Tatami)' },
    { key: 'entrance', name: 'Entrance Hall / Main Entrance' },
    { key: 'porch', name: 'Porch / Front Awning' },
    { key: 'garage', name: 'Garage / Car Storage' },
    { key: 'living_dining', name: 'Living & Dining Room' },
    { key: 'living_dining_kitchen', name: 'Living + Dining + Kitchen' },
    { key: 'toilet', name: 'Toilet' },
    { key: 'washroom', name: 'Washroom / Lavatory' },
    { key: 'corridor', name: 'Corridor / Hallway' },
    { key: 'balcony', name: 'Balcony' },
    { key: 'tokonoma', name: 'Decorative Alcove (Tokonoma)' },
    { key: 'engawa', name: 'External Corridor (Engawa)' },
    { key: 'loft', name: 'Loft / Open Space' },
    { key: 'earth_floor', name: 'Earth Floor / Sunken Area' },
    { key: 'other', name: 'Other' },
  ],
  equipment: [
    { key: 'table', name: 'Table' },
    { key: 'chair', name: 'Chair' },
    { key: 'sofa', name: 'Sofa' },
    { key: 'bed', name: 'Bed' },
    { key: 'cabinet', name: 'Cabinet' },
    { key: 'tv', name: 'Television' },
    { key: 'opening', name: 'Opening' },
    { key: 'stair', name: 'Stair' },
    { key: 'bim', name: 'Dầm (BIM)' },
    { key: 'pillar', name: 'Cột (Pillar)' },
  ],
  doorTypes: [
    { key: 'single', name: 'Single Door (1 cánh)', width: 50, height: 10, thickness: 4 },
    { key: 'double', name: 'Double Door (2 cánh)', width: 100, height: 10, thickness: 4 },
  ],
  stairTypes: [
    { key: '1', name: 'Cầu thang 1', imagePath: '/Icon/Stair_1.png', width: 100, height: 100 },
    { key: '2', name: 'Cầu thang 2', imagePath: '/Icon/Stair_2.png', width: 100, height: 100 },
    { key: '3', name: 'Cầu thang 3', imagePath: '/Icon/Stair_3.png', width: 100, height: 100 },
    { key: '4', name: 'Cầu thang 4', imagePath: '/Icon/Stair_4.png', width: 100, height: 100 },
    { key: '5', name: 'Cầu thang 5', imagePath: '/Icon/Stair_5.png', width: 100, height: 100 },
    { key: '6', name: 'Cầu thang 6', imagePath: '/Icon/Stair_6.png', width: 100, height: 100 },
  ],
  snapshot:[
    { key: '1/2', name: '1/2' },
    { key: '1/4', name: '1/4' },
  ],
}

const handleChooseObject = (type) => {
  state.rectangleType = type

  // Handle equipment menu navigation
  if (state.activeMenu === 'equipment') {
    if (type === 'opening') {
      state.activeMenu = 'door-types'
      return
    }
    if (type === 'stair') {
      state.activeMenu = 'stair-types'
      return
    }
    if (type === 'bim') {
      state.isDrawingBim = true
      state.activeMenu = 'bim-drawing'
      
      // Enable BIM drawing in viewer
      if (viewer) {
        viewer.enableBimDrawing({
          name: 'Dầm',
          width: 200,
          height: 40
        })
      }
      return
    }
    if (type === 'pillar') {
      state.isDrawingPillar = true
      state.activeMenu = 'pillar-drawing'
      
      // Enable Pillar drawing in viewer
      if (viewer) {
        viewer.enablePillarDrawing({
          name: 'Cột',
          size: 50
        })
      }
      return
    }
  }
  
  // Handle stair type selection
  if (state.activeMenu === 'stair-types') {
    const stairType = menus.stairTypes.find(stair => stair.key === type)
    if (stairType) {
      state.selectedStairType = stairType
      state.isDrawingStair = true
      state.activeMenu = 'stair-drawing'
      
      // Enable stair drawing in viewer
      if (viewer) {
        viewer.enableStairDrawing({
          name: stairType.name,
          imagePath: stairType.imagePath,
          width: stairType.width,
          height: stairType.height
        })
      }
    }
    return
  }

  // Handle door type selection
  if (state.activeMenu === 'door-types') {
    const doorType = menus.doorTypes.find(door => door.key === type)
    if (doorType) {
      state.selectedDoorType = doorType
      state.isDrawingDoor = true
      state.activeMenu = 'door-drawing'

      // Enable door drawing in viewer
      if (viewer) {
        viewer.enableDoorDrawing({
          name: doorType.name,
          width: doorType.width,
          height: doorType.height,
          thickness: doorType.thickness
        })
      }
    }
    return
  }
  // If we're in room drawing main menu, handle room type selection
  if (state.activeMenu === 'room-drawing-main-menu') {
    const roomType = menus.room.find(room => room.key === type)
    if (roomType) {
      const roomTypeData = {
        id: roomType.key,
        name: roomType.name,
        color: getRoomTypeColor(roomType.key),
        icon: getRoomTypeIcon(roomType.key)
      }
      state.selectedRoomType = roomTypeData
      // //console.log('Room type selected:', roomTypeData)

      // Re-enable drawing mode with the new room type and current drawing mode
      if (viewer && state.drawMode && state.selectedRoomType) {
        viewer.enableRoomDrawing(state.drawMode, state.selectedRoomType)
        state.isDrawingRoom = true
        // //console.log(`Drawing mode re-enabled with mode: ${state.drawMode}, room type: ${state.selectedRoomType.name}`)
      }
    }
  }

  if (type === 'close') {
    state.activeMenu = ''
    state.rectangleType = ''
    state.isSnapActive = false
    // //console.log('isSnapActive:', state.isSnapActive)

    // Emit snap state change event
    if (viewer && viewer.eventBus) {
      viewer.eventBus.emit('snap-state-changed', false);
    }
    disableDrawMode()
  }
}


// Snap value handler
const handleChooseSnapValue = (snapValue) => {
  state.currentSnapValue = snapValue
  state.isSnapActive = true // Thêm biến trạng thái snap
  // //console.log('isSnapActive:', state.isSnapActive)
  //console.log(`Snap value changed to: ${snapValue}`)

  // Emit snap state change event
  if (viewer && viewer.eventBus) {
    viewer.eventBus.emit('snap-state-changed', true);
    viewer.eventBus.emit('snap-value-changed', snapValue);
  }

  // In ra polygon của item được chọn và sắp xếp các điểm
  if (state.floorPlan && state.selectedRoomId) {
    state.floorPlan.print_polygon(state.selectedRoomId);
    state.floorPlan.sortPolygonPoints(state.selectedRoomId);
  } else {
    //console.log('Không có room nào được chọn hoặc floorPlan chưa được khởi tạo');
  }

  // Apply snap value to viewer if available
  if (viewer && viewer.setSnapValue) {
    viewer.setSnapValue(snapValue)
  }
}
const getRoomTypeColor = (key) => {
  const colors = {
    bedroom: '#e3f2fd',           // Light Blue - Phòng ngủ
    living: '#f3e5f5',            // Light Purple - Phòng khách
    kitchen: '#fff3e0',          // Light Orange - Bếp
    bathroom: '#e8f5e8',         // Light Green - Phòng tắm
    office: '#f1f8e9',           // Light Lime - Văn phòng
    storage: '#fafafa',          // Light Gray - Kho chứa đồ
    dining: '#fff8e1',           // Light Yellow - Phòng ăn
    western: '#fce4ec',          // Light Pink - Phòng kiểu Tây
    japanese: '#e0f2f1',         // Light Teal - Phòng kiểu Nhật
    entrance: '#e1f5fe',         // Light Cyan - Sảnh vào
    porch: '#f9fbe7',            // Light Lime Green - Hiên/Mái che
    garage: '#efebe9',           // Light Brown - Garage
    living_dining: '#e8eaf6',    // Light Indigo - Phòng khách + ăn
    living_dining_kitchen: '#e0f7fa', // Light Cyan Blue - Phòng khách + ăn + bếp
    toilet: '#f3e5f5',           // Light Purple - Nhà vệ sinh
    washroom: '#e1f5fe',         // Light Cyan - Phòng rửa mặt
    corridor: '#f5f5f5',         // Light Gray - Hành lang
    balcony: '#fff3e0',          // Light Orange - Ban công
    tokonoma: '#e8f5e8',         // Light Green - Hốc trang trí
    engawa: '#fff8e1',           // Light Yellow - Hành lang ngoài
    loft: '#f1f8e9',             // Light Lime - Gác thông tầng
    earth_floor: '#efebe9',      // Light Brown - Sàn đất
    other: '#f5f5f5'             // Light Gray - Khác
  }
  return colors[key] || '#f5f5f5'
}
const getRoomTypeIcon = (key) => {
  const icons = {
    bedroom: '🛏️',
    living: '🛋️',
    kitchen: '🍳',
    bathroom: '🚿',
    office: '💼',
    storage: '📦',
    dining: '🍽️',
    western: '🏛️',
    japanese: '🏮',
    entrance: '🚪',
    porch: '🏡',
    garage: '🚗',
    living_dining: '🛋️🍽️',
    living_dining_kitchen: '🛋️🍽️🍳',
    toilet: '🚽',
    washroom: '🚰',
    corridor: '🚶',
    balcony: '🌅',
    tokonoma: '🎌',
    engawa: '🏯',
    loft: '🏗️',
    earth_floor: '🌱',
    other: '🏠'
  }
  return icons[key] || '🏠'
}

const cancelStairDrawing = () => {
  state.isDrawingStair = false
  state.selectedStairType = null
  state.activeMenu = 'equipment'
  
  if (viewer) {
    viewer.disableStairDrawing()
  }
}

const cancelDoorDrawing = () => {
  state.isDrawingDoor = false
  state.selectedDoorType = null
  state.activeMenu = 'equipment'

  if (viewer) {
    viewer.disableDoorDrawing()
  }
}

const cancelBimDrawing = () => {
  state.isDrawingBim = false
  state.activeMenu = 'equipment'

  if (viewer) {
    viewer.disableBimDrawing()
  }
}

const cancelPillarDrawing = () => {
  state.isDrawingPillar = false
  state.activeMenu = 'equipment'

  if (viewer) {
    viewer.disablePillarDrawing()
  }
}

const handleStairCreated = (payload) => {
  // console.log('🪜 Stair created payload:', payload)
  
  // Add stair to floor plan
  const stairData = payload.element || payload.stair
  if (stairData && state.floorPlan) {
    // console.log('🪜 Before addStair, state.floorPlan.stairs.length:', state.floorPlan.stairs.length, 'stairs:', state.floorPlan.stairs)
    state.floorPlan.addStair(stairData)
    // console.log('🪜 After addStair, state.floorPlan.stairs.length:', state.floorPlan.stairs.length, 'stairs:', state.floorPlan.stairs)
    
    // Update viewer's floorPlan reference FIRST
    // viewer.setFloorPlan(state.floorPlan)
    
    // Then update flattened data and render
    const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer()
    // console.log('🪜 Flattened data furniture count:', flattenedData.furniture?.length, 'furniture:', flattenedData.furniture)
    viewer.updateData(flattenedData)
    
    // Auto focus on the newly created stair group AFTER render
    // setTimeout(() => {
    //   if (viewer && viewer.getFurnitureRenderer) {
    //     const furnitureRenderer = viewer.getFurnitureRenderer()
    //     if (furnitureRenderer) {
    //       const konvaGroup = furnitureRenderer.getGroup()
    //       const stairGroups = konvaGroup.find('.stair-group')
          
    //       if (stairGroups.length > 0) {
    //         // Get the last stair group (most recently added)
    //         const newStairGroup = stairGroups[stairGroups.length - 1]
            
    //         // Check bbox before focusing
    //         const bbox = newStairGroup.getClientRect()
            
    //         if (bbox.width > 0 && bbox.height > 0 && viewer.focusOnNode) {
    //           viewer.focusOnNode(newStairGroup)
    //         }
    //       }
    //     }
    //   }
    // }, 500)
  }
}

const handleDoorCreated = (payload) => {
  // console.log('🚪 2D.vue: handleDoorCreated - payload:', payload)

  // Create new Opening instance from door data
  const doorData = payload.door || payload.element
  // console.log('🚪 2D.vue: doorData:', doorData)
  
  if (!doorData) {
    // console.error('⚠️ 2D.vue: No door data in payload')
    return
  }

  // Tạo Opening instance từ door data
  const newOpening = new Opening(doorData)
  // console.log('🚪 2D.vue: New opening created:', newOpening)
  
  // console.log('🚪 2D.vue: openings count before:', state.floorPlan.openings.length)
  state.floorPlan.addOpening(newOpening)
  // console.log('🚪 2D.vue: openings count after:', state.floorPlan.openings.length)

  // Update flattened data and render (same as handleRoomCreated)
  const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer()
  // console.log('🚪 2D.vue: Flattened data:', flattenedData)
  viewer.updateData(flattenedData)
  viewer.render(true)
}

const handleBimCreated = (payload) => {
  // console.log('🏗️ 2D.vue: handleBimCreated - payload:', payload)

  const bimData = payload.bim || payload.element
  // console.log('🏗️ 2D.vue: bimData:', bimData)
  
  if (!bimData) {
    // console.error('⚠️ 2D.vue: No BIM data in payload')
    return
  }

  // console.log('🏗️ 2D.vue: bims count before:', state.floorPlan.bims.length)
  state.floorPlan.addBim(bimData)
  // console.log('🏗️ 2D.vue: bims count after:', state.floorPlan.bims.length)

  // Update flattened data and render
  const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer()
  // console.log('🏗️ 2D.vue: Flattened data:', flattenedData)
  viewer.updateData(flattenedData)
  viewer.render(true)
}

const handlePillarCreated = (payload) => {
  // console.log('🏛️ 2D.vue: handlePillarCreated - payload:', payload)

  const pillarData = payload.pillar || payload.element
  // console.log('🏛️ 2D.vue: pillarData:', pillarData)
  
  if (!pillarData) {
    // console.error('⚠️ 2D.vue: No Pillar data in payload')
    return
  }

  // console.log('🏛️ 2D.vue: pillars count before:', state.floorPlan.pillars.length)
  state.floorPlan.addPillar(pillarData)
  // console.log('🏛️ 2D.vue: pillars count after:', state.floorPlan.pillars.length)

  // Update flattened data and render
  const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer()
  // console.log('🏛️ 2D.vue: Flattened data:', flattenedData)
  viewer.updateData(flattenedData)
  viewer.render(true)
}

const handleWallCreated = (payload) => {
  console.log('🏗️ 2D.vue: handleWallCreated - payload:', payload)

  const wallData = payload.wall || payload.element
  console.log('🏗️ 2D.vue: wallData:', wallData)
  
  if (!wallData) {
    console.error('⚠️ 2D.vue: No Wall data in payload')
    return
  }

  // Add wall to floor plan
  state.floorPlan.addStandaloneWall(wallData)
  console.log('🏗️ 2D.vue: Walls count after adding:', state.floorPlan.walls.length)

  // Update flattened data and render
  const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer()
  console.log('🏗️ 2D.vue: Flattened data furniture:', flattenedData.furniture.filter(f => f.type === 'wall'))
  viewer.updateData(flattenedData)
  viewer.render(true)
}

const handleSelectRoomForMerge = () => {
  if (state.selectedRoomId && !state.roomsToMerge.includes(state.selectedRoomId)) {
    if (state.roomsToMerge.length < 2) {
      state.roomsToMerge.push(state.selectedRoomId);
      // //console.log(`Room ${state.selectedRoomId} added for merge. Rooms selected: ${state.roomsToMerge.length}`);
    } else {
      // If two rooms are already selected, replace the oldest one or clear
      state.roomsToMerge.shift(); // Remove the first
      state.roomsToMerge.push(state.selectedRoomId); // Add the new one
      // //console.log(`Room ${state.selectedRoomId} replaced oldest for merge. Rooms selected: ${state.roomsToMerge.length}`);
    }
    // Optionally, visually indicate rooms selected for merge in the viewer
  } else if (state.roomsToMerge.includes(state.selectedRoomId)) {
    // If room is already in selection, remove it
    state.roomsToMerge = state.roomsToMerge.filter(id => id !== state.selectedRoomId);
    // //console.log(`Room ${state.selectedRoomId} removed from merge selection.`);
  }
  // If a room is selected, ensure it's highlighted for merge
  if (viewer && state.selectedRoomId) {
      viewer.roomRenderer.selectRoom(state.selectedRoomId);
  }
}

const handlePerformMerge = () => {
  if (state.floorPlan && state.roomsToMerge.length === 2) {
    const [roomAId, roomBId] = state.roomsToMerge;
    const newRoom = state.floorPlan.mergeRooms(roomAId, roomBId);
    if (newRoom) {
      // The watch effect on state.floorPlan will re-render the viewer
      //console.log('Merge successful, viewer will update.');
      state.roomsToMerge = []; // Clear selection after merge
      state.selectedRoomId = null; // Clear individual room selection
      viewer.roomRenderer.clearSelection(); // Clear visual selection
    } else {
      console.error('Failed to merge rooms.');
    }
  } else {
    alert('Please select exactly two rooms to merge.');
  }
}

const handleClearMergeSelection = () => {
  state.roomsToMerge = [];
  viewer.roomRenderer.clearSelection();
  state.selectedRoomId = null;
  //console.log('Merge selection cleared.');
}

// Room drawing handlers
// const enableDragMode = () => {
//   //console.log('Enabling drag mode')
//   state.drawMode = 'drag'
//   state.isDrawingRoom = true
//   state.currentPoints = 0
//   if (viewer) {
//     viewer.enableRoomDrawing(DrawMode.DRAG)
//   }
// }

// const enablePointMode = () => {
//   //console.log('Enabling point mode')
//   state.drawMode = 'point'
//   state.isDrawingRoom = true
//   state.currentPoints = 0
//   if (viewer) {
//     viewer.enableRoomDrawing(DrawMode.POINT)
//   }
// }

const disableDrawMode = () => {
  //console.log('Disabling draw mode')
  state.drawMode = 'none'
  state.isDrawingRoom = false
  state.currentPoints = 0
  if (viewer) {
    viewer.disableRoomDrawing()
  }
}

const finishDrawing = () => {
  //console.log('Finishing drawing')
  if (viewer) {
    viewer.finishDrawing()
  }
}

const cancelDrawing = () => {
  //console.log('Canceling drawing')
  if (viewer) {
    viewer.cancelDrawing()
  }
  disableDrawMode()
}

const undoLastPoint = () => {
  //console.log('Undoing last point')
  if (viewer) {
    viewer.undoLastPoint()
    state.currentPoints = viewer.getCurrentPointsCount()
  }
}

const handleCreateNewRoom = () => {
  // Set default drawing mode and room type
  state.drawMode = 'drag' // Default to drag mode

  // Find default room type (Bedroom) from existing menus.room
  const defaultRoomKey = 'bedroom' // Assuming 'bedroom' is the key for Bedroom
  const defaultRoomMenu = menus.room.find(room => room.key === defaultRoomKey)

  if (defaultRoomMenu) {
    state.selectedRoomType = {
      id: defaultRoomMenu.key,
      name: defaultRoomMenu.name,
      color: getRoomTypeColor(defaultRoomMenu.key),
      icon: getRoomTypeIcon(defaultRoomMenu.key)
    }
    //console.log('Default room type selected:', state.selectedRoomType)
  } else {
    // Fallback if 'bedroom' key is not found
    state.selectedRoomType = { id: 'other', name: 'New Room', color: '#f5f5f5', icon: '🏠' }
    console.warn('Default room type "bedroom" not found, falling back to "other".')
  }

  // Activate drawing mode with defaults
  if (viewer && state.selectedRoomType) {
    viewer.enableRoomDrawing(DrawMode.DRAG, state.selectedRoomType)
    state.isDrawingRoom = true
    //console.log('Default drag mode enabled with room type:', state.selectedRoomType)
  }

  // Switch to the main room drawing menu
  state.activeMenu = 'room-drawing-main-menu' // New menu state
}


const handleDrawingModeSelected = (mode) => {
  if (viewer && state.selectedRoomType) {
    viewer.enableRoomDrawing(mode, state.selectedRoomType)
    state.drawMode = mode
    state.isDrawingRoom = true
    //console.log(`Drawing mode changed to: ${mode} with room type: ${state.selectedRoomType.name}`)
  }
}

const handleRoomCreated = (payload) => {
  // console.log('🏗️ [2D.VUE: HANDLE ROOM CREATED]')

  if (state.floorPlan && viewer) {
    try {
      const newRoom = new Room(payload.rawRoomData, 0)
      state.floorPlan.rooms.push(newRoom)

      // Update viewer
      const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer()
      viewer.updateData(flattenedData)
      viewer.render(true)

      // Reset UI state
      state.selectedRoomType = null
      state.activeMenu = 'room'
      disableDrawMode()

    } catch (error) {
      console.error('❌ Error creating room:', error)
    }
  }

  // Auto disable after completion
  disableDrawMode()
}

// Grid unit handlers
const handleGridUnitChange = (unit) => {
  //console.log('handleGridUnitChange called with unit:', unit);
  state.gridUnit = unit;
  if (viewer) {
    viewer.setGridUnit(unit);
    //console.log(`Grid unit changed to: ${unit}mm per cell`);
    //console.log(`Example: 5 cells = ${5 * unit}mm = ${(5 * unit) / 1000}m`);
  } else {
    console.warn('Viewer not initialized yet');
  }
}

// Zoom handlers
const handleZoomIn = () => {
  if (viewer) {
    viewer.zoomIn();
    state.currentZoom = viewer.getZoom();
    //console.log('Zoomed in to:', Math.round(state.currentZoom * 100) + '%');
  }
}

const handleZoomOut = () => {
  if (viewer) {
    viewer.zoomOut();
    state.currentZoom = viewer.getZoom();
    //console.log('Zoomed out to:', Math.round(state.currentZoom * 100) + '%');
  }
}

const handleZoomReset = () => {
  if (viewer) {
    viewer.zoomReset();
    state.currentZoom = 1.0;
    //console.log('Zoom reset to 100%');
  }
}

const handleZoomToFit = () => {
  if (viewer) {
    viewer.zoomToFit();
    state.currentZoom = viewer.getZoom();
    //console.log('Zoomed to fit');
  }
}
function handleContextMenuAction(action) {
  const roomId = state.contextMenu.roomId;
  //console.log('DEBUG: contextMenu.roomId =', roomId);
  //console.log('DEBUG: contextMenu object =', state.contextMenu);
  if (!roomId) {
    console.error('ERROR: roomId is undefined in handleContextMenuAction');
    return;
  }
  //console.log(`Action: ${action} on room: ${state.contextMenu.roomId}`);
  // Add logic for delete, properties, etc. here
  switch (action){
    case 'delete':
      if (state.floorPlan) {
        state.floorPlan.deleteRoom(roomId);
      }
      break;
    case 'addWall':
      state.isAddWallMode = true;
      //console.log('Add wall mode activated. Click on a deleted wall (dashed line) to restore it.');
      break;
    case 'removeWall':
      state.isDeleteWallMode = true;
      //console.log('Delete wall mode activated. Click on a wall to delete it.');
      break;

    case 'top': {
      const topSuccess = state.floorPlan.bringtofont(roomId);
      if (topSuccess) {
        //console.log('Bring to front successful');
        // Cập nhật viewer để hiển thị thay đổi zIndex
        if (viewer && state.floorPlan) {
          const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
          viewer.updateData(flattenedData);
          viewer.render(true);
          //console.log('Viewer updated with zIndex change');
        }
      }
      break;
    }
    case 'bottom': {
      const bottomSuccess = state.floorPlan.sendtoback(roomId);
      if (bottomSuccess) {
        //console.log('Send to back successful');
        // Cập nhật viewer để hiển thị thay đổi zIndex
        if (viewer && state.floorPlan) {
          const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
          viewer.updateData(flattenedData);
          viewer.render(true);
          //console.log('Viewer updated with zIndex change');
        }
      }
      break;
    }
    case 'duplicate': {
      // Lấy polygon hiện tại từ RoomRenderer nếu có
      let currentPolygon = null;
      if (viewer && viewer.roomRenderer) {
        const roomData = viewer.roomRenderer.data.find(r => r.id === roomId);
        if (roomData && roomData.polygon) {
          currentPolygon = roomData.polygon;
          //console.log('DEBUG: Found current polygon from RoomRenderer:', currentPolygon.length, 'points');
        }
      }

      const duplicatedRoom = state.floorPlan.duplicateRoom(roomId, undefined, currentPolygon);
      if (duplicatedRoom) {
        //console.log('Duplicate room successful');
        // Cập nhật viewer để hiển thị phòng mới
        if (viewer && state.floorPlan) {
          const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
          viewer.updateData(flattenedData);
          viewer.render(true); // Re-render với update flag
          //console.log('Viewer updated with duplicated room');
        }
      } else {
        console.error('Failed to duplicate room');
      }
      break;
    }
    case 'rotate':
      // Kích hoạt rotate mode cho room cụ thể
      handleRoomRotate(roomId);
      break;
  }
  state.contextMenu.visible = false;
}
function handleOpeningContextMenuAction(action) {
  const openingId = state.openingContextMenu.openingId;
  // console.log('DEBUG: contextMenu.openingId =', openingId);
  // console.log('DEBUG: contextMenu object =', state.openingContextMenu);
  if (!openingId) {
    // console.error('ERROR: openingId is undefined in handleOpeningContextMenuAction');
    return;
  }
  // console.log(`Action: ${action} on opening: ${state.openingContextMenu.openingId}`);
  switch (action){
    case 'delete':
      if (state.floorPlan) {
        const success = state.floorPlan.deleteOpening(openingId);
        if (success && viewer) {
          // Update viewer to reflect the deletion
          const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer();
          viewer.updateData(flattenedData);
          // console.log(`Opening ${openingId} deleted and viewer updated.`);
        }
      }
      break;

    case 'top': {
      // TODO: Implement bring to front for opening
      break;
    }
    case 'bottom': {
      // TODO: Implement send to back for opening
      break;
    }
    case 'duplicate': {
      // TODO: Implement duplicate for opening
      break;
    }
    case 'rotate':
      // TODO: Implement rotate for opening
      break;
  }
  state.openingContextMenu.visible = false;
}
const handleRoomRotate = (roomId) => {
  // Chọn room cụ thể
  state.selectedRoomId = roomId;

  // Kích hoạt rotate mode
  state.isRotateMode = true;

  // Vẽ rotation control cho room được chọn
  if (viewer && viewer.roomRenderer) {
    viewer.roomRenderer.setRotateMode(true);
    viewer.roomRenderer.drawRotationControl(roomId);
  }

  //console.log(`Rotate mode activated for room ${roomId}`);
};

// End of Add by Long
// Add function to cancel delete wall mode
const cancelDeleteWallMode = () => {
  state.isDeleteWallMode = false;
  //console.log('Delete wall mode deactivated');
}

// Add function to cancel add wall mode
const cancelAddWallMode = () => {
  state.isAddWallMode = false;
  //console.log('Add wall mode deactivated');
}

// Add by Long - Handle rotate room
const handleToggleRotateMode = () => {
  state.isRotateMode = !state.isRotateMode
  if (state.isRotateMode) {
    //console.log('Rotate mode activated. Select a room and drag to rotate.')
  } else {
    //console.log('Rotate mode deactivated.')
  }
}
</script>

<template>
  <div class="w-full h-full">
    <div v-if="state.isDeleteWallMode" class="fixed top-20 left-1/2 transform -translate-x-1/2 bg-red-500 text-white px-4 py-2 rounded-lg shadow-lg z-50">
      <div class="flex items-center space-x-2">
        <span>🗑️ Delete Wall Mode: Click on a wall to delete it</span>
        <button @click="cancelDeleteWallMode" class="ml-2 bg-red-600 hover:bg-red-700 px-2 py-1 rounded text-xs">
          Cancel
        </button>
      </div>
    </div>
    <el-header class="header border-b border-[#ebebeb]">
      <div class="flex justify-between items-center h-full">
        <h1 class="text-xl font-bold">2D Floor Plan Viewer</h1>

        <!-- Dimension Controls -->
        <div class="flex items-center space-x-4">
          <div class="flex items-center space-x-2">
            <label class="text-sm">Dimensions:</label>
            <el-switch
              v-model="state.isDimensionVisible"
              @change="handleToggleDimension"
              active-text="ON"
              inactive-text="OFF"
            />
          </div>

          <!-- Dimension Settings Dropdown -->
          <el-dropdown trigger="click">
            <el-button size="small" type="primary">
              Dimension Settings
              <el-icon class="el-icon--right">
                <ArrowDown />
              </el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <div class="p-4 w-72">
                  <div class="space-y-3">
                    <div>
                      <label class="block mb-1 text-xs font-medium">Line Color:</label>
                      <el-color-picker
                        v-model="state.dimensionSettings.lineColor"
                        @change="updateDimensionColors"
                        size="small"
                      />
                    </div>

                    <div>
                      <label class="block mb-1 text-xs font-medium">Text Color:</label>
                      <el-color-picker
                        v-model="state.dimensionSettings.textColor"
                        @change="updateDimensionColors"
                        size="small"
                      />
                    </div>

                    <div>
                      <label class="block mb-1 text-xs font-medium"
                        >Font Size: {{ state.dimensionSettings.fontSize }}px</label
                      >
                      <el-slider
                        v-model="state.dimensionSettings.fontSize"
                        :min="8"
                        :max="20"
                        @change="updateDimensionFontSize"
                        size="small"
                      />
                    </div>

                    <div>
                      <label class="block mb-1 text-xs font-medium"
                        >Wall Offset: {{ state.dimensionSettings.offsetDistance }}px</label
                      >
                      <el-slider
                        v-model="state.dimensionSettings.offsetDistance"
                        :min="10"
                        :max="50"
                        @change="updateDimensionOffset"
                        size="small"
                      />
                    </div>

                    <div>
                      <label class="block mb-1 text-xs font-medium"
                        >Global Offset: {{ state.dimensionSettings.globalOffsetDistance }}px</label
                      >
                      <el-slider
                        v-model="state.dimensionSettings.globalOffsetDistance"
                        :min="40"
                        :max="100"
                        @change="updateGlobalDimensionOffset"
                        size="small"
                      />
                    </div>

                    <el-button
                      size="small"
                      type="success"
                      @click="refreshDimensions"
                      class="w-full"
                    >
                      Refresh
                    </el-button>
                  </div>
                </div>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <!-- Grid Module Control -->
          <div class="grid-module-control w-48">
            <label class="block mb-1 text-xs font-medium">
              Module: {{ state.gridUnit }}mm
            </label>
            <el-slider
              v-model="state.gridUnit"
              :min="900"
              :max="1200"
              :step="5"
              @change="handleGridUnitChange"
              size="small"
              show-input
              :show-input-controls="true"
              :format-tooltip="(val) => `${val}mm`"
            />
          </div>
        </div>
      </div>
    </el-header>

    <div class="w-full h-[calc(100%-60px)] flex relative">
      <RoomContextMenu
        v-if="state.contextMenu.visible"
        :top="state.contextMenu.top"
        :left="state.contextMenu.left"
        :roomId="state.contextMenu.roomId"
        @action="handleContextMenuAction"
      />
      <OpeningContextMenu
        v-if="state.openingContextMenu.visible"
        :top="state.openingContextMenu.top"
        :left="state.openingContextMenu.left"
        :openingId="state.openingContextMenu.openingId"
        @action="handleOpeningContextMenuAction"
      />
      <!-- Upload Section -->
      <div
        v-if="state.showUpload && !state.isAutoLoad"
        class="flex absolute top-0 right-0 left-0 justify-center items-center mx-auto w-full h-full bg-white rounded-b-3xl"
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
            <div class="overflow-hidden relative text-center">
              <el-icon class="text-[35px] text-[#dddfe7]"><Upload /></el-icon>
              <p class="text-[12px] leading-[20px] text-[#303133]">
                Drag & drop files here or click to upload
              </p>
            </div>
          </el-upload>
        </div>
      </div>

      <!-- Main Interface -->
      <div v-else class="flex w-full h-full">
        <div class="border-r border-[#ebebeb] flex">
          <!-- Main Sidebar -->
          <el-aside width="70px" class="h-full sidebar border-r border-[#ebebeb]">
            <div class="flex flex-col gap-2 justify-start items-center p-2 h-full">
              <!-- Draw Wall Tool -->
              <div
                class="border border-[#ebebeb] rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-[6rem] h-[6rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                :class="{ 'bg-[#dbe5ec] border-[#053b58]': state.isDrawingWall }"
                @click="handleDrawWall()"
              >
                <IconVector
                  class="group-hover:text-[#053b58]"
                  :class="state.isDrawingWall ? 'text-[#053b58]' : 'text-[#7e8091]'"
                />
                <span class="text-[0.9rem]">Draw Wall</span>
              </div>

              <!-- Dimension Tool -->
              <div
                class="border border-[#ebebeb] rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-[6rem] h-[6rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                :class="{ 'bg-[#dbe5ec] border-[#053b58]': state.isDimensionVisible }"
                @click="handleToggleDimension()"
              >
                <IconVector
                  class="group-hover:text-[#053b58]"
                  :class="state.isDimensionVisible ? 'text-[#053b58]' : 'text-[#7e8091]'"
                />
                <span class="text-[0.9rem]">Dimension</span>
              </div>

              <!-- Room Tool -->
              <div
                class="border border-[#ebebeb] rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-[6rem] h-[6rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                :class="{ 'bg-[#dbe5ec] border-[#053b58]': state.activeMenu === 'room' }"
                @click="handleChooseMenu('room')"
              >
                <IconVector
                  class="group-hover:text-[#053b58]"
                  :class="state?.activeMenu === 'room' ? 'text-[#053b58]' : 'text-[#7e8091]'"
                />
                <span class="text-[0.9rem]">Room</span>
              </div>

              <!-- Equipment Tool -->
              <div
                class="border border-[#ebebeb] rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-[6rem] h-[6rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                :class="{ 'bg-[#dbe5ec] border-[#053b58]': state.activeMenu === 'equipment' }"
                @click="handleChooseMenu('equipment')"
              >
                <IconEquipment
                  class="group-hover:text-[#053b58]"
                  :class="state?.activeMenu === 'equipment' ? 'text-[#053b58]' : 'text-[#7e8091]'"
                />
                <span class="text-[0.9rem]">Equipment</span>
              </div>
              <!-- Snap shot Tool -->
              <div
                class="border border-[#ebebeb] rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-[6rem] h-[6rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                :class="{ 'bg-[#dbe5ec] border-[#053b58]': state.activeMenu === 'snapshot' }"
                @click="handleChooseMenu('snapshot')"
              >
                <IconEquipment
                  class="group-hover:text-[#053b58]"
                  :class="state?.activeMenu === 'snapshot' ? 'text-[#053b58]' : 'text-[#7e8091]'"
                />
                <span class="text-[0.9rem]">Snap value</span>
              </div>

              <!-- Close Tool -->
              <div
                class="border border-[#ebebeb] rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-[6rem] h-[6rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                @click="handleChooseObject('close')"
              >
                <IconClose class="group-hover:text-[#053b58] text-[#7e8091]" />
                <span class="text-[0.9rem]">Close</span>
              </div>
            </div>
          </el-aside>

          <!-- Secondary Sidebar -->
          <el-aside v-if="state.activeMenu" width="200px" class="h-full sidebar">
            <div class="">
              <!-- Room Menu -->
              <div v-if="state.activeMenu === 'room'" class="grid grid-cols-2 gap-2 p-2">
                <el-button @click="handleCreateNewRoom" size="small" type="success" class="col-span-2">
                  Create New Room
                </el-button>
                <el-button @click="handleSelectRoomForMerge" size="small" :type="state.selectedRoomId && !state.roomsToMerge.includes(state.selectedRoomId) ? 'primary' : 'info'" class="col-span-2">
                  Select Room {{ state.roomsToMerge.length > 0 ? `(${state.roomsToMerge.length})` : '' }}
                </el-button>
                <el-button @click="handlePerformMerge" size="small" type="warning" :disabled="state.roomsToMerge.length !== 2" class="col-span-2">
                  Merge Rooms
                </el-button>
                <el-button @click="handleClearMergeSelection" size="small" type="danger" :disabled="state.roomsToMerge.length === 0" class="col-span-2">
                  Clear Merge Selection
                </el-button>
                <div
                  v-for="room in menus.room"
                  :key="room.key"
                  class="border rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-full h-[5rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                  :class="{ 'bg-[#dbe5ec] border-[#053b58]': state.rectangleType === room.key }"
                  @click="handleChooseObject(room.key)"
                >
                  <span class="text-xs">{{ room.name }}</span>
                </div>
              </div>

              <!-- Room Drawing Main Menu -->
              <div v-if="state.activeMenu === 'room-drawing-main-menu'" class="grid grid-cols-1 gap-2 p-2">
                <!-- Drawing Mode Selection -->
                <div class="text-center text-sm font-semibold text-gray-700 mb-2">
                  Chế Độ Vẽ
                </div>
                <div class="grid grid-cols-2 gap-2 mb-4">
                  <el-button
                    @click="handleDrawingModeSelected('drag')"
                    size="small"
                    :type="state.drawMode === 'drag' ? 'primary' : 'default'"
                    class="w-full"
                  >
                    🖱️ Kéo Thả
                  </el-button>
                  <el-button
                    @click="handleDrawingModeSelected('point')"
                    size="small"
                    :type="state.drawMode === 'point' ? 'primary' : 'default'"
                    class="w-full"
                  >
                    📍 Chấm Điểm
                  </el-button>
                </div>

                <!-- Room Type Selection -->
                <div class="text-center text-sm font-semibold text-gray-700 mb-2">
                  Loại Phòng
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div
                    v-for="room in menus.room"
                    :key="room.key"
                    class="border rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-full h-[4rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                    :class="{ 'bg-[#dbe5ec] border-[#053b58]': state.selectedRoomType && state.selectedRoomType.id === room.key }"
                    @click="handleChooseObject(room.key)"
                  >
                    <span class="text-xs">{{ room.name }}</span>
                  </div>
                </div>

                <!-- Action Buttons -->
                <div class="mt-4 grid grid-cols-1 gap-2">
                  <el-button @click="handleChooseMenu('room')" size="small" type="warning" class="w-full">
                    ❌ Hủy Vẽ
                  </el-button>
                </div>
              </div>

              <!-- Equipment Menu -->
              <div v-if="state.activeMenu === 'equipment'" class="grid grid-cols-2 gap-2 p-2">
                <div
                  v-for="equipment in menus.equipment"
                  :key="equipment.key"
                  class="border rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-full h-[5rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                  :class="{
                    'bg-[#dbe5ec] border-[#053b58]': state.rectangleType === equipment.key,
                  }"
                  @click="handleChooseObject(equipment.key)"
                >
                  <span class="text-xs">{{ equipment.name }}</span>
                </div>
              </div>

              <!-- Snap Value Menu -->
              <div v-if="state.activeMenu === 'snapshot'" class="grid grid-cols-2 gap-2 p-2">
                <div class="col-span-2 text-center text-sm font-semibold text-gray-700 mb-2">
                  Chọn Giá Trị Snap
                </div>
                <div
                  v-for="snap in menus.snapshot"
                  :key="snap.key"
                  class="border rounded-lg p-2 flex items-center justify-center flex-col cursor-pointer w-full h-[5rem] hover:border-[#053b58] hover:bg-[#dbe5ec] group"
                  :class="{
                    'bg-[#dbe5ec] border-[#053b58]': state.currentSnapValue === snap.key,
                  }"
                  @click="handleChooseSnapValue(snap.key)"
                >
                  <span class="text-xs font-semibold">{{ snap.name }}</span>
                </div>
              </div>

              <!-- Door Types Menu -->
              <div v-if="state.activeMenu === 'door-types'" class="p-2">
                <div class="mb-2">
                  <button
                    class="w-full border rounded-lg p-2 text-sm hover:bg-[#dbe5ec] hover:border-[#053b58]"
                    @click="state.activeMenu = 'equipment'"
                  >
                    ← Back to Equipment
                  </button>
                </div>
                <div class="grid grid-cols-1 gap-2">
                  <div
                    v-for="doorType in menus.doorTypes"
                    :key="doorType.key"
                    class="border rounded-lg p-3 flex items-center justify-center flex-col cursor-pointer hover:border-[#053b58] hover:bg-[#dbe5ec]"
                    :class="{
                      'bg-[#dbe5ec] border-[#053b58]': state.selectedDoorType?.key === doorType.key,
                    }"
                    @click="handleChooseObject(doorType.key)"
                  >
                    <span class="text-sm font-semibold">{{ doorType.name }}</span>
                    <span class="text-xs text-gray-500 mt-1">{{ doorType.width }}cm x {{ doorType.height }}cm</span>
                  </div>
                </div>
              </div>

              <!-- Stair Types Menu -->
              <div v-if="state.activeMenu === 'stair-types'" class="p-2">
                <div class="mb-2">
                  <button
                    class="w-full border rounded-lg p-2 text-sm hover:bg-[#dbe5ec] hover:border-[#053b58]"
                    @click="state.activeMenu = 'equipment'"
                  >
                    ← Back to Equipment
                  </button>
                </div>
                <div class="grid grid-cols-1 gap-2">
                  <div
                    v-for="stair in menus.stairTypes"
                    :key="stair.key"
                    class="border rounded-lg p-3 hover:bg-[#dbe5ec] hover:border-[#053b58] cursor-pointer"
                    :class="{
                      'bg-[#dbe5ec] border-[#053b58]': state.selectedStairType?.key === stair.key,
                    }"
                    @click="handleChooseObject(stair.key)"
                  >
                    <span class="text-xs font-semibold">{{ stair.name }}</span>
                  </div>
                </div>
              </div>

              <!-- Stair Drawing Menu -->
              <div v-if="state.activeMenu === 'stair-drawing'" class="p-2">
                <div class="mb-2">
                  <button
                    class="w-full border rounded-lg p-2 text-sm bg-red-500 text-white hover:bg-red-600"
                    @click="cancelStairDrawing"
                  >
                    ✕ Cancel Stair Drawing
                  </button>
                </div>
                <div class="p-3 bg-green-50 rounded-lg">
                  <p class="text-sm font-semibold mb-2">Drawing: {{ state.selectedStairType?.name }}</p>
                  <p class="text-xs text-gray-600">Click and drag to draw the stair</p>
                </div>
              </div>

              <!-- Door Drawing Menu -->
              <div v-if="state.activeMenu === 'door-drawing'" class="p-2">
                <div class="mb-2">
                  <button
                    class="w-full border rounded-lg p-2 text-sm bg-red-500 text-white hover:bg-red-600"
                    @click="cancelDoorDrawing"
                  >
                    ✕ Cancel Door Drawing
                  </button>
                </div>
                <div class="p-3 bg-blue-50 rounded-lg">
                  <p class="text-sm font-semibold mb-2">Drawing: {{ state.selectedDoorType?.name }}</p>
                  <p class="text-xs text-gray-600">Click on the canvas to place the door</p>
                </div>
              </div>

              <!-- BIM Drawing Menu -->
              <div v-if="state.activeMenu === 'bim-drawing'" class="p-2">
                <div class="mb-2">
                  <button
                    class="w-full border rounded-lg p-2 text-sm bg-red-500 text-white hover:bg-red-600"
                    @click="cancelBimDrawing"
                  >
                    ✕ Cancel BIM Drawing
                  </button>
                </div>
                <div class="p-3 bg-blue-50 rounded-lg">
                  <p class="text-sm font-semibold mb-2">Drawing: Dầm (BIM)</p>
                  <p class="text-xs text-gray-600">Click on the canvas to place the beam</p>
                </div>
              </div>

              <!-- Pillar Drawing Menu -->
              <div v-if="state.activeMenu === 'pillar-drawing'" class="p-2">
                <div class="mb-2">
                  <button
                    class="w-full border rounded-lg p-2 text-sm bg-red-500 text-white hover:bg-red-600"
                    @click="cancelPillarDrawing"
                  >
                    ✕ Cancel Pillar Drawing
                  </button>
                </div>
                <div class="p-3 bg-blue-50 rounded-lg">
                  <p class="text-sm font-semibold mb-2">Drawing: Cột (Pillar)</p>
                  <p class="text-xs text-gray-600">Click on the canvas to place the pillar</p>
                </div>
              </div>
            </div>
          </el-aside>
        </div>

        <!-- Main Canvas Area -->
        <div class="w-full h-full bg-[#f1f2f3] relative">
          <div id="2d-container" class="w-full h-full"></div>

          <!-- Room Drawing Mode Notification -->
          <div v-if="state.isDrawingRoom" class="fixed top-20 left-1/2 transform -translate-x-1/2 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg z-50">
            <div class="flex items-center space-x-4">
              <span v-if="state.drawMode === 'drag'" class="text-sm font-semibold">
                🖱️ Chế Độ Kéo Thả: Click và kéo chuột để vẽ phòng hình chữ nhật
              </span>
              <span v-else-if="state.drawMode === 'point'" class="text-sm font-semibold">
                📍 Chế Độ Chấm Điểm: Click để đặt điểm (tối thiểu 3 điểm), Double-click để hoàn thành
              </span>
              <div v-if="state.drawMode === 'point'" class="flex items-center space-x-2">
                <button @click="undoLastPoint" class="px-3 py-1 bg-yellow-500 hover:bg-yellow-600 rounded text-xs font-semibold" title="Undo điểm cuối">↶ Undo</button>
                <button @click="finishDrawing" class="px-3 py-1 bg-blue-500 hover:bg-blue-600 rounded text-xs font-semibold" title="Hoàn thành vẽ">✓ Hoàn Thành</button>
              </div>
              <button @click="cancelDrawing" class="px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-xs font-semibold" title="Hủy vẽ">✕ Hủy</button>
            </div>
          </div>

          <!-- Delete Wall Mode Notification -->
          <div v-if="state.isDeleteWallMode" class="fixed top-20 left-1/2 transform -translate-x-1/2 bg-red-500 text-white px-6 py-3 rounded-lg shadow-lg z-50">
            <div class="flex items-center space-x-4">
              <span class="text-sm font-semibold">
                🗑️ Chế Độ Xóa Tường: Click vào tường để xóa
              </span>
              <button @click="cancelDeleteWallMode" class="px-3 py-1 bg-red-700 hover:bg-red-800 rounded text-xs font-semibold" title="Hủy chế độ xóa">✕ Hủy</button>
            </div>
          </div>

          <!-- Add Wall Mode Notification -->
          <div v-if="state.isAddWallMode" class="fixed top-20 left-1/2 transform -translate-x-1/2 bg-blue-500 text-white px-6 py-3 rounded-lg shadow-lg z-50">
            <div class="flex items-center space-x-4">
              <span class="text-sm font-semibold">
                ➕ Chế Độ Thêm Tường: Click vào tường đã xóa (đường đứt nét) để khôi phục
              </span>
              <button @click="cancelAddWallMode" class="px-3 py-1 bg-blue-700 hover:bg-blue-800 rounded text-xs font-semibold" title="Hủy chế độ thêm">✕ Hủy</button>
            </div>
          </div>

          <!-- Wall Drawing Mode Notification -->
          <div v-if="state.isDrawingWall" class="fixed top-20 left-1/2 transform -translate-x-1/2 bg-purple-500 text-white px-6 py-3 rounded-lg shadow-lg z-50">
            <div class="flex items-center space-x-4">
              <span class="text-sm font-semibold">
                🧱 Drawing Wall - Click to place
              </span>
              <button @click="handleDrawWall" class="px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-xs font-semibold">✕ Cancel</button>
            </div>
          </div>

          <!-- Door Drawing Mode Notification -->
          <div v-if="state.isDrawingDoor" class="fixed top-20 left-1/2 transform -translate-x-1/2 bg-blue-500 text-white px-6 py-3 rounded-lg shadow-lg z-50">
            <div class="flex items-center space-x-4">
              <span class="text-sm font-semibold">
                🚪 Drawing Door: {{ state.selectedDoorType?.name }} - Click to place
              </span>
              <button @click="cancelDoorDrawing" class="px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-xs font-semibold">✕ Cancel</button>
            </div>
          </div>
          <!-- Zoom Controls Panel -->
          <div class="absolute bottom-4 right-4 flex flex-col space-y-2 bg-white p-3 rounded-lg shadow-lg pointer-events-auto" style="z-index: 1000;">
            <!-- Zoom In Button -->
            <el-button
              size="large"
              circle
              @click="handleZoomIn"
              title="Zoom In (Phóng To)"
              class="!w-10 !h-10"
            >
              <span class="text-lg font-bold">+</span>
            </el-button>

            <!-- Zoom Level Indicator -->
            <div class="text-center py-1 px-2 bg-gray-100 rounded text-xs font-semibold">
              {{ Math.round(state.currentZoom * 100) }}%
            </div>

            <!-- Zoom Out Button -->
            <el-button
              size="large"
              circle
              @click="handleZoomOut"
              title="Zoom Out (Thu Nhỏ)"
              class="!w-10 !h-10"
            >
              <span class="text-lg font-bold">−</span>
            </el-button>

            <!-- Divider -->
            <div class="border-t border-gray-300 my-1"></div>

            <!-- Reset Zoom Button -->
            <el-button
              size="small"
              @click="handleZoomReset"
              title="Reset Zoom (100%)"
              class="!text-xs"
            >
              1:1
            </el-button>

            <!-- Fit to Screen Button -->
            <el-button
              size="small"
              @click="handleZoomToFit"
              title="Fit to Screen"
              class="!text-xs"
            >
              <span>⤢</span>
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sidebar {
  background-color: #fafafa;
}

.header {
  background-color: white;
}

/* Custom styles for dimension settings */
:deep(.el-dropdown-menu) {
  padding: 0;
}

:deep(.el-slider) {
  margin: 0;
}

:deep(.el-color-picker) {
  width: 100%;
}
</style>
