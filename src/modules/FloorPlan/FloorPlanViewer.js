import Konva from 'konva'
import { EventManager } from './core/EventManager'
import { Stage } from './core/Stage'
import { GridHelper } from './helpers/GridHelper'
import { WallRenderer } from './rendering/WallRenderer'
import { MathUtils } from './utils/MathUtils'
import { DoorRenderer } from './rendering/DoorRenderer'
import { WindowRenderer } from './rendering/WindowRenderer'
import { OpeningRenderer } from './rendering/OpeningRenderer'
import { FurnitureRenderer } from './rendering/FurnitureRenderer'
import { AIDetectRenderer } from './rendering/AIDetectRenderer'
import { TransformerManager } from './controls/TransformerManager'
import { DimensionHelper } from './helpers/DimensionHelper'
import { ViewerConfig } from './constants/ViewerConfig'
import { EventBus } from './core/EventBus'
import { RoomRenderer } from './rendering/RoomRenderer';
import * as THREE from 'three'
import { IdentifyOuterWallsHelper } from './helpers/IdentifyOuterWallsHelper'

const METERS_TO_PIXELS = 100;

export class FloorPlanViewer {
  constructor(container) {
    this.eventBus = EventBus.getInstance()
    this.container = container
    this.stage = null
    this.data = null
    this.dataAIDetect = null
    this.doorRenderer = null;
    this.gridHelper = null
    this.floorPlanGroup = null
    this.groups = {}
    this.wallRenderer = null
    this.roomRenderer = null; 
    this.aiDetectRenderer = null;
    this.dimensionHelper = null
    this.transformerManager = null
    this.globalRotation = null
    this.currentScale = 1;
    this.scale = METERS_TO_PIXELS;
    // layers
    this.mainLayer = null

    // Khởi tạo
    this.init()
  }

  init() {
    const stage = new Stage(this.container, {
      width: this.container.clientWidth,
      height: this.container.clientHeight,
      draggable: true,
    })
    this.stage = stage.getStage()
    this.gridHelper = new GridHelper(this.stage)
    this.eventManager = new EventManager(this.stage)
    this.mainLayer = new Konva.Layer({ name: 'mainLayer' }) 
    this.stage.add(this.mainLayer)
    this.floorPlanGroup = new Konva.Group({
      name: 'floorPlanGroup',
      scaleX: this.scale,
      scaleY: -this.scale, // Applies both the flip and the scale
    });
    this.aiDetectGroup = new Konva.Group({ name: 'aiDetectGroup' })
    
    // Create sub-groups
    this.groups.rooms = new Konva.Group({ name: 'roomsGroup', listening: true });
    this.groups.walls = new Konva.Group({ name: 'wallsGroup' })
    this.groups.doors = new Konva.Group({ name: 'doorsGroup' })
    this.groups.windows = new Konva.Group({ name: 'windowsGroup' })
    this.groups.openings = new Konva.Group({ name: 'openingsGroup' })
    this.groups.furniture = new Konva.Group({ name: 'furnitureGroup' })
    this.groups.dimension = new Konva.Group({ name: 'dimensionGroup' })
    this.groups.AIDetect = new Konva.Group({ name: 'AIDetectGroup' })

    // Add all sub-groups to the main floor plan group
    this.floorPlanGroup.add(this.groups.rooms)
    this.floorPlanGroup.add(this.groups.walls)
    this.floorPlanGroup.add(this.groups.doors)
    this.floorPlanGroup.add(this.groups.windows)
    this.floorPlanGroup.add(this.groups.openings)
    this.floorPlanGroup.add(this.groups.furniture)
    this.aiDetectGroup.add(this.groups.AIDetect)

    // Dimension group được thêm vào mainLayer (không bị scaleY = -1)
    this.mainLayer.add(this.groups.dimension)
    this.mainLayer.add(this.floorPlanGroup)
    this.mainLayer.add(this.aiDetectGroup)

    // Khởi tạo DimensionHelper với floorPlanGroup reference
    this.dimensionHelper = new DimensionHelper(this.stage, this.groups.dimension)
    this.dimensionHelper.setScale(this.scale);
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup
    this.stage.on('wheel', (e) => {
        e.evt.preventDefault();
        const oldScale = this.stage.scaleX();
        const pointer = this.stage.getPointerPosition();

        const mousePointTo = {
            x: (pointer.x - this.stage.x()) / oldScale,
            y: (pointer.y - this.stage.y()) / oldScale,
        };

        const newScale = e.evt.deltaY > 0 ? oldScale * 1.05 : oldScale / 1.05;
        this.currentScale = newScale; // Update current scale
        this.stage.scale({ x: newScale, y: newScale });

        const newPos = {
            x: pointer.x - mousePointTo.x * newScale,
            y: pointer.y - mousePointTo.y * newScale,
        };
        this.stage.position(newPos);
        this.stage.batchDraw();

        // Update dimension scale immediately after zoom
        if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
            this.dimensionHelper.updateDimensionScale(newScale);
        }
    });

    // Store initial scale for reference
    this.stage.on('transformend', () => {
        this.currentScale = this.stage.scaleX();
        if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
            this.dimensionHelper.updateDimensionScale(this.currentScale);
        }
    });
  }

  loadData(flattenedData) {
    this.data = flattenedData
  }

  loadDataAIDetect(data) {
    this.dataAIDetect = data
  }

    updateData(newData) {
    // Clear all existing shapes from their groups
    Object.values(this.groups).forEach(group => group.destroyChildren());

    // Reset renderers if they were initialized
    this.wallRenderer = null;
    this.doorRenderer = null;
    this.windowRenderer = null;
    this.openingRenderer = null;
    this.furnitureRenderer = null;
    this.roomRenderer = null; // Reset room renderer
    this.aiDetectRenderer = null;

    // Load the new data
    this.loadData(newData);
    // Re-render everything
    this.render(true); // Pass true to indicate it's an update, skip initial fitToScreen if desired
    console.log("FloorPlanViewer: Data updated and re-rendered.");
  }


  render(isUpdate = false) {
    if (!this.data) {
        console.warn("No data loaded for rendering.");
        return;
    }

    // `handleAlignment` expects `jsonData.floors`, but we now have flattened `this.data`.
    // The global rotation should ideally come from the OOP FloorPlan `floors` array
    // and be passed here, or FloorPlanViewer itself gets FloorPlan OOP directly.
    // For now, if your initial `3F.json` has `floors` array at root, this works for initial load.
    // If not, you might need to adjust how globalRotation is determined.
    this.handleAlignmentFromFloors(this.data); // Adjust to take the raw JSON or process `this.data` differently

    // =========================== START: Room Renderer =========================
    // This should be rendered first as it's the background of the rooms
    this.roomRenderer = new RoomRenderer(this.data.rooms, this.groups.rooms, this.eventBus, this.scale);
    this.roomRenderer.drawRooms();
    // =========================== END: Room Renderer ===========================

    // =========================== START: Wall Renderer =========================
    // `this.data` now contains pre-parsed walls directly, similar to `parsedData.walls`
    // this.wallRenderer = new WallRenderer(this.data.walls, this.groups.walls, this.stage)
    // this.wallRenderer.setShowNodes(true)
    // this.data.walls.forEach((wall, index) => {
    //     // Here, wall.transform is already an array from OOP model to Konva format
    //     this.wallRenderer.addWall(wall, index)
    // })
    // this.wallRenderer.drawWallNetwork()
    // =========================== END: Wall Renderer ===========================

    // =========================== START: Door Renderer =========================
    // this.doorRenderer = new DoorRenderer(this.data.doors, this.groups.doors)
    // this.data.doors.forEach((door, index) => {
    //     this.doorRenderer.addDoor(door, index)
    // })
    // this.doorRenderer.drawDoors()
    // // =========================== END: Door Renderer ===========================

    // // =========================== START: Window Renderer =========================
    // this.windowRenderer = new WindowRenderer(this.data.windows, this.groups.windows)
    // this.data.windows.forEach((window, index) => {
    //     this.windowRenderer.addWindow(window, index)
    // })
    // this.windowRenderer.drawWindows()
    // // =========================== END: Window Renderer ===========================

    // // =========================== START: Opening Renderer =========================
    // this.openingRenderer = new OpeningRenderer(this.data.openings, this.groups.openings)
    // this.data.openings.forEach((opening, index) => {
    //   this.openingRenderer.addOpening(opening, index)
    // })
    // this.openingRenderer.drawOpenings()
    // // =========================== END: Opening Renderer ===========================

    // // =========================== START: Furniture Renderer =========================
    // this.furnitureRenderer = new FurnitureRenderer(this.data.objects, this.groups.furniture)
    // this.furnitureRenderer.drawFurniture(this.data.objects)
    // // =========================== END: Furniture Renderer ===========================

    // // =========================== START: AIDetect Renderer =========================
    // if (this.dataAIDetect) {
    //     // The AIDetectRenderer currently expects raw JSON, not flattened.
    //     // You might need to adjust this depending on how AIDetectRenderer uses its data.
    //     this.aiDetectRenderer = new AIDetectRenderer(this.dataAIDetect, this.groups.AIDetect)
    //     if (this.globalRotation) {
    //         this.groups.AIDetect.rotation(-this.globalRotation)
    //     }
    // }
    // =========================== END: AIDetect Renderer ===========================

    if (!isUpdate) { // Only fit to screen on initial load
      this.fitToScreen()
    } else {
      // If it's an update, just redraw without changing zoom/pan
      this.stage.batchDraw();
    }


    // =========================== ADD Transform Event =========================
    // Transformer manager needs to be able to select new objects too
    this.transformerManager = new TransformerManager(this.stage, this.mainLayer)
    // =========================== ADD Transform Event =========================
    this.identifyOuterWallsHelper = new IdentifyOuterWallsHelper(this.stage)
    // Setup dimension helper after all elements are rendered
    this.setupDimensionHelper()

    this.eventBus.on('node-move', (data) => {
      this.dimensionHelper.updateDimensions()
    })
    this.eventBus.on('element-dragged', (elementId, delta) => {
        // Listen to room drag events from RoomRenderer or direct Konva events
        // and notify 2D.vue to update the OOP model
        console.log(`Element ${elementId} dragged by (${delta.x}, ${delta.y})`);
    });
  }

  /**
   * Setup DimensionHelper với các group được tạo
   */
  setupDimensionHelper() {
    this.dimensionHelper.wallGroup = this.groups.walls
    this.dimensionHelper.furnitureGroup = this.groups.furniture
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup
    this.dimensionHelper.roomGroup = this.groups.rooms; // <--- NEW: Add room group to helper

    if (this.wallRenderer) {
      this.dimensionHelper.setWallRenderer(this.wallRenderer)
      this.wallRenderer.setWallSelectCallback((wallId) => {
        this.createWallDimensions(wallId)
      })
    }
    this.setupDimensionUpdateListeners()
  }

  /**
   * Setup các event listeners để tự động cập nhật dimension
   */
  setupDimensionUpdateListeners() {
    this.stage.on('transformend', () => {
      if (this.dimensionHelper.getVisibility()) {
        setTimeout(() => {
          this.dimensionHelper.updateDimensions()
        }, 100)
      }
    })

    this.stage.on('dragend', () => {
      if (this.dimensionHelper.getVisibility()) {
        setTimeout(() => {
          this.dimensionHelper.updateDimensions()
        }, 100)
      }
    })

    if (this.wallRenderer) {
      this.stage.on('wallsUpdated', () => {
        if (this.dimensionHelper.getVisibility()) {
          setTimeout(() => {
            this.dimensionHelper.updateDimensions()
          }, 100)
        }
      })
    }
  }

  // <--- MODIFIED: handleAlignment to work with a raw JSON or pre-processed data
  handleAlignmentFromFloors(data) {
    // This expects the *original* jsonData structure with a top-level 'floors' array.
    // If your 3F.json only has floors *inside* rooms, this will need adjustment
    // to find the 'main' floor or the average rotation.
    if (data?.floors && data.floors[0]) {
      const floor = data.floors[0]
      // Use original transform array for rotation calculation
      const rotation = MathUtils.getRotationFromMatrix(floor.transform)
      this.globalRotation = rotation
      // this.floorPlanGroup.rotation(-rotation) // Apply initial rotation if desired
    } else {
        // Fallback: if no top-level floors, maybe derive rotation from other elements
        this.globalRotation = 0; // Default to no rotation
    }
  }

    fitToScreen() {
    if (!this.floorPlanGroup) return

    // Use a slight delay to ensure all elements have been rendered and bounding box is accurate
    setTimeout(() => {
        const bbox = this.floorPlanGroup.getClientRect();
        if (bbox.width === 0 || bbox.height === 0) {
            console.warn("FloorPlanViewer: Bounding box has zero width or height, cannot fit to screen.");
            return;
        }

        const containerWidth = this.stage.width();
        const containerHeight = this.stage.height();

        // Add padding to ensure dimensions or labels aren't cut off
        const padding = 100; 
        const scaleX = containerWidth / (bbox.width + padding);
        const scaleY = containerHeight / (bbox.height + padding);
        const scale = Math.min(scaleX, scaleY, 1.8); // Cap max zoom to 1.8x

        this.stage.scale({ x: scale, y: scale });
        this.currentScale = scale; // Update the current scale property

        // Center the content
        const centerX = (containerWidth - bbox.width * scale) / 2 - bbox.x * scale;
        const centerY = (containerHeight - bbox.height * scale) / 2 - bbox.y * scale;

        this.stage.position({ x: centerX, y: centerY });
        this.stage.batchDraw();
        this.gridHelper.drawGrid();

        // Update dimension scale after fit to screen
        if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
            this.dimensionHelper.updateDimensionScale(scale);
        }
    }, 50); // 50ms delay
  }
  // newMatrix should be refactored. The OOP model handles Matrix4 conversions.
  // If Konva still needs matrix arrays for internal drawing, ensure the OOP model
  // converts to arrays when needed (as done in `getFlattenedActiveElementsForViewer`).
  newMatrix(matrixArray) {
    // The OOP model already uses THREE.Matrix4. When converting back for Konva,
    // we should use the .toArray() method on the THREE.Matrix4 instance.
    // This `newMatrix` function in FloorPlanViewer might be obsolete or need to convert
    // Konva's matrix representation to THREE.Matrix4 for internal use.
    // For now, given the OOP model, this function is mostly redundant if `transform` is managed as THREE.Matrix4.
    const originalMatrix = new THREE.Matrix4().fromArray(matrixArray);
    const rotationMatrix = new THREE.Matrix4();
    if (this.globalRotation !== null) {
        const angleInRadians = THREE.MathUtils.degToRad(this.globalRotation);
        // Assuming rotation around Z axis for 2D floor plans.
        // If it's Y-axis as in the original code, clarify 2D vs 3D context.
        rotationMatrix.makeRotationZ(angleInRadians);
    }

    const newMatrix = new THREE.Matrix4();
    newMatrix.multiplyMatrices(rotationMatrix, originalMatrix);
    return newMatrix.toArray(); // Return as array for Konva
  }
  drawWallChangeStatus() {
    this.wallRenderer.setCreateWallChangeStatus()
  }

  /**
   * Toggle dimension display
   */
  toggleDimensions() {
    if (this.dimensionHelper) {
      this.dimensionHelper.toggle()
    }
  }

  /**
   * Show dimensions
   */
  showDimensions() {
    if (this.dimensionHelper) {
      this.dimensionHelper.show()
    }
  }

  /**
   * Hide dimensions
   */
  hideDimensions() {
    if (this.dimensionHelper) {
      this.dimensionHelper.hide()
    }
  }

  /**
   * Get dimension helper instance
   */
  getDimensionHelper() {
    return this.dimensionHelper
  }

  /**
   * Update dimension colors
   */
  setDimensionColors(lineColor, textColor) {
    if (this.dimensionHelper) {
      this.dimensionHelper.setColors(lineColor, textColor)
    }
  }

  /**
   * Update dimension font size
   */
  setDimensionFontSize(fontSize) {
    if (this.dimensionHelper) {
      this.dimensionHelper.setFontSize(fontSize)
    }
  }

  /**
   * Update dimension offset distance
   */
  setDimensionOffset(distance) {
    if (this.dimensionHelper) {
      this.dimensionHelper.setOffsetDistance(distance)
    }
  }

  /**
   * Update global dimension offset distance
   */
  setGlobalDimensionOffset(distance) {
    if (this.dimensionHelper) {
      this.dimensionHelper.setGlobalOffsetDistance(distance)
    }
  }

  /**
   * Refresh dimensions (useful after data changes)
   */
  refreshDimensions() {
    if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
      this.dimensionHelper.updateDimensions()
    }
  }

  /**
   * Tạo dimension lines cho wall được chọn
   * @param {string} wallId - ID của wall được chọn
   */
  createWallDimensions(wallId) {
    if (this.dimensionHelper) {
      this.dimensionHelper.createSelectedWallDimensions(wallId)
    }
  }

  /**
   * Xóa wall dimensions
   */
  clearWallDimensions() {
    if (this.dimensionHelper) {
      this.dimensionHelper.clearSelectedWallDimensions()
    }
  }

  /**
   * Destroy viewer và cleanup
   */
  destroy() {
    if (this.dimensionHelper) {
      this.dimensionHelper.hideDimensions()
    }
    if (this.stage) {
      this.stage.destroy()
    }
  }
}
