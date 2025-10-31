import Konva from 'konva';
import * as THREE from 'three';
import { EventManager } from '../core/EventManager';
import { Stage } from '../core/Stage';
import { GridHelper } from './helpers/GridHelper';
import { WallRenderer } from './renderers/WallRenderer';
import { WindowRenderer } from './renderers/WindowRenderer';
import { OpeningRenderer } from './renderers/OpeningRenderer';
import { FurnitureRenderer } from './renderers/FurnitureRenderer';
import { DimensionHelper } from './helpers/DimensionHelper';
import { ViewerConfig } from '../constants/ViewerConfig';
import { EventBus } from '../core/EventBus';
import { RoomRenderer } from './renderers/RoomRenderer';
import { RoomData, Point } from '../types';
import {
  RoomDrawHelper,
  DrawMode,
  CreatedRoomPayload,
} from './helpers/RoomDrawHelper';
import { DoorDrawHelper, CreatedDoorPayload } from './helpers/DoorDrawHelper';
import { StairHelper } from './drawing/StairHelper';
import { CreatedStairPayload } from '../types';
import { DoorHelper } from './drawing/DoorHelper';
import { FloorPlan } from '../domain/models/FloorPlan';
import { MathUtils } from '../utils/MathUtils';
import { RawOpening } from '../types/Opening';

const METERS_TO_PIXELS = 100; // 1 mét = 100 pixels

interface FloorData {
  transform: number[];
  [key: string]: unknown;
}

interface RawWall {
  id: string;
  transform: unknown;
  dimensions: number[];
  [key: string]: unknown;
}

interface RawDoor {
  transform: unknown;
  dimensions: number[];
  [key: string]: unknown;
}

interface RawWindow {
  transform: unknown;
  dimensions: number[];
  [key: string]: unknown;
}

// RawOpening is replaced by Door interface from types/Door.ts
// interface RawOpening {
//   transform: unknown;
//   dimensions: number[];
//   [key: string]: unknown;
// }

interface RawFurniture {
  transform: unknown;
  dimensions: number[];
  category?: Record<string, unknown>;
  [key: string]: unknown;
}

interface FloorPlanData {
  rooms: RoomData[];
  walls?: RawWall[];
  doors?: RawDoor[];
  windows?: RawWindow[];
  openings?: RawOpening[]; // Use Door interface instead of RawOpening
  objects?: RawFurniture[];
  furniture?: any[]; // Furniture (stairs, etc.)
  floors?: FloorData[];
  [key: string]: unknown;
}

interface Groups {
  rooms: Konva.Group;
  walls: Konva.Group;
  doors: Konva.Group;
  windows: Konva.Group;
  openings: Konva.Group;
  furniture: Konva.Group;
  dimension: Konva.Group;
  AIDetect: Konva.Group;
}

interface StageConfig {
  width: number;
  height: number;
  draggable: boolean;
}

export class FloorPlanViewer {
  private eventBus: EventBus;
  private container: HTMLElement;
  private stage: Konva.Stage | null;
  private data: FloorPlanData | null;
  private gridHelper: GridHelper | null;
  private floorPlanGroup: Konva.Group | null;
  private aiDetectGroup: Konva.Group | null;
  private groups: Groups;
  private wallRenderer: WallRenderer | null;
  private roomRenderer: RoomRenderer | null;
  private roomDrawHelper: RoomDrawHelper | null;
  private doorDrawHelper: DoorDrawHelper | null;
  private doorHelper: DoorHelper | null;
  private stairHelper: StairHelper | null;
  private windowRenderer: WindowRenderer | null;
  private openingRenderer: OpeningRenderer | null;
  private furnitureRenderer: FurnitureRenderer | null;
  private dimensionHelper: DimensionHelper | null;
  private floorPlan: FloorPlan | null = null;
  private eventManager: EventManager | null;
  private globalRotation: number | null;
  private currentScale: number;
  private scale: number;
  private mainLayer: Konva.Layer | null;
  private nodeMoveListener: (() => void) | null = null; // ← THÊM MỚI: Lưu reference của listener
  private resizeObserver: ResizeObserver | null = null; // ← THÊM MỚI: ResizeObserver
  private selectedElementId: string | null = null;
  private selectedElementType: 'room' | 'door' | 'stair' | null = null;

  constructor(container: HTMLElement) {
    this.eventBus = EventBus.getInstance();
    this.container = container;
    this.stage = null;
    this.data = null;
    this.gridHelper = null;
    this.floorPlanGroup = null;
    this.aiDetectGroup = null;
    this.groups = {} as Groups;
    this.wallRenderer = null;
    this.roomRenderer = null;
    this.roomDrawHelper = null;
    this.doorDrawHelper = null;
    this.doorHelper = null;
    this.stairHelper = null;
    this.windowRenderer = null;
    this.openingRenderer = null;
    this.furnitureRenderer = null;
    this.dimensionHelper = null;
    this.eventManager = null;
    this.globalRotation = null;
    this.currentScale = 1;
    this.scale = METERS_TO_PIXELS;
    this.mainLayer = null;

    // Debug: Log zoom config
    // console.log('FloorPlanViewer: Zoom config loaded:', {
    //   STEP_PERCENTAGE: ViewerConfig.ZOOM.STEP_PERCENTAGE,
    //   MIN_SCALE: ViewerConfig.ZOOM.MIN_SCALE,
    //   MAX_SCALE: ViewerConfig.ZOOM.MAX_SCALE
    // });

    this.init();
    this.addStageClickListener();
    this.setupResizeObserver();
  }

  private init(): void {
    const stageConfig: StageConfig = {
      width: this.container.clientWidth,
      height: this.container.clientHeight,
      draggable: true,
    };

    const stage = new Stage(this.container.id, stageConfig);
    this.stage = stage.getStage();
    this.gridHelper = new GridHelper(this.stage);
    this.eventManager = new EventManager(this.stage);
    this.mainLayer = new Konva.Layer({ name: 'mainLayer' });
    this.stage.add(this.mainLayer);

    this.floorPlanGroup = new Konva.Group({
      name: 'floorPlanGroup',
      scaleX: this.scale,
      scaleY: -this.scale,
    });

    this.aiDetectGroup = new Konva.Group({ name: 'aiDetectGroup' });

    // Create sub-groups
    this.groups = {
      rooms: new Konva.Group({ name: 'roomsGroup', listening: true }),
      walls: new Konva.Group({ name: 'wallsGroup' }),
      doors: new Konva.Group({ name: 'doorsGroup' }),
      windows: new Konva.Group({ name: 'windowsGroup' }),
      openings: new Konva.Group({ name: 'openingsGroup' }),
      furniture: new Konva.Group({ name: 'furnitureGroup' }),
      dimension: new Konva.Group({ name: 'dimensionGroup' }),
      AIDetect: new Konva.Group({ name: 'AIDetectGroup' }),
    };

    // Add all sub-groups to the main floor plan group
    this.floorPlanGroup.add(this.groups.rooms);
    this.floorPlanGroup.add(this.groups.walls);
    this.floorPlanGroup.add(this.groups.doors);
    this.floorPlanGroup.add(this.groups.windows);
    this.floorPlanGroup.add(this.groups.openings);
    this.floorPlanGroup.add(this.groups.furniture);
    this.aiDetectGroup.add(this.groups.AIDetect);

    // Dimension group được thêm vào mainLayer (không bị scaleY = -1)
    this.mainLayer.add(this.groups.dimension);
    this.mainLayer.add(this.floorPlanGroup);
    this.mainLayer.add(this.aiDetectGroup);

    // Khởi tạo DimensionHelper với floorPlanGroup reference
    this.dimensionHelper = new DimensionHelper(
      this.stage,
      this.groups.dimension
    );
    this.dimensionHelper.setScale(this.scale);
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup;

    this.setupWheelEvent();
    this.setupTransformEvent();
    this.setupSelectionListeners();
  }

  private setupWheelEvent(): void {
    this.stage?.on('wheel', (e) => {
      e.evt.preventDefault();
      const oldScale = this.stage!.scaleX();
      const pointer = this.stage!.getPointerPosition();

      if (!pointer) return;

      const mousePointTo = {
        x: (pointer.x - this.stage!.x()) / oldScale,
        y: (pointer.y - this.stage!.y()) / oldScale,
      };

      // Use ViewerConfig.ZOOM.FACTOR instead of hard-coded 1.05
      const factor = ViewerConfig.ZOOM.FACTOR;
      let newScale = e.evt.deltaY > 0 ? oldScale * factor : oldScale / factor;

      // Apply MIN/MAX scale limits
      newScale = Math.max(
        ViewerConfig.ZOOM.MIN_SCALE,
        Math.min(ViewerConfig.ZOOM.MAX_SCALE, newScale)
      );
      this.currentScale = newScale;
      this.stage!.scale({ x: newScale, y: newScale });

      const newPos = {
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      };
      this.stage!.position(newPos);
      this.stage!.batchDraw();
      this.currentScale = newScale;

      // Redraw grid after zoom
      this.gridHelper?.drawGrid();

      // Update dimension scale immediately after zoom
      if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
        this.dimensionHelper.updateDimensionScale(newScale);
      }

      // Emit zoom event để update UI
      this.eventBus.emit('zoom-changed', {
        scale: newScale,
        percentage: Math.round(newScale * 100),
      });
    });
  }

  private setupTransformEvent(): void {
    this.stage?.on('transformend', () => {
      this.currentScale = this.stage!.scaleX();
      if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
        this.dimensionHelper.updateDimensionScale(this.currentScale);
      }
    });
  }

  private setupResizeObserver(): void {
    if (!this.container) return;

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (this.stage && width > 0 && height > 0) {
          this.stage.size({ width, height });
          this.stage.batchDraw();

          // Redraw grid after resize
          this.gridHelper?.drawGrid();

          // console.log(`FloorPlanViewer: Container resized to ${width}x${height}`)
        }
      }
    });

    this.resizeObserver.observe(this.container);
  }

  loadData(flattenedData: FloorPlanData): void {
    this.data = flattenedData;
  }

  updateData(newData: FloorPlanData): void {
    // console.log('🔄 [UPDATE DATA]')
    // console.log('  Rooms count:', newData.rooms.length)
    // console.log('  Groups.rooms children before clear:', this.groups.rooms.children.length)

    // Clear all existing shapes from their groups
    Object.values(this.groups).forEach((group) => {
      // console.log(`  Clearing group: ${group.name()}, children: ${group.children.length}`)
      group.destroyChildren();
    });

    // Reset renderers if they were initialized
    this.wallRenderer = null;
    this.windowRenderer = null;
    this.openingRenderer = null;
    this.furnitureRenderer = null;
    this.roomRenderer = null;

    // Load the new data
    this.loadData(newData);
    // Re-render everything
    this.render(true);

    // console.log('  Groups.rooms children after render:', this.groups.rooms.children.length)
  }

  private addStageClickListener(): void {
    this.stage?.on('click', (e) => {
      if (e.target === this.stage) {
        // Only clear selection if not currently drawing a room
        if (!this.roomDrawHelper || !this.roomDrawHelper.isCurrentlyDrawing()) {
          // console.log('Empty stage area clicked, clearing selection.')
          this.roomRenderer?.clearSelection();
        } else {
          // console.log('Empty stage area clicked, but currently drawing room - not clearing selection.')
        }
        if (!this.doorDrawHelper) {
          this.openingRenderer?.clearSelection();
        }
      }
    });
  }

  render(isUpdate: boolean = false): void {
    // console.log('🎨 [RENDER]')
    // console.log('  isUpdate:', isUpdate)

    if (!this.data) {
      console.warn('⚠️ No data loaded for rendering.');
      return;
    }

    // console.log('  Groups.rooms children before render:', this.groups.rooms.children.length)

    this.handleAlignmentFromFloors(this.data);
    this.roomRenderer = new RoomRenderer(
      this.data.rooms,
      this.groups.rooms,
      this.eventBus,
      this.scale,
      this.floorPlan || undefined
    );
    this.roomRenderer.drawAll();

    // console.log('  Groups.rooms children after drawAll:', this.groups.rooms.children.length)

    // Render openings (doors, windows)
    // console.log('🚪 FloorPlanViewer: Checking openings data:', {
    //   hasOpenings: !!(this.data.openings),
    //   openingsLength: this.data.openings?.length || 0,
    //   openings: this.data.openings
    // })
    // console.log('🚪 FloorPlanViewer: Full openings array:', this.data.openings)

    if (this.data.openings && this.data.openings.length > 0) {
      if (!this.openingRenderer) {
        // Chỉ tạo OpeningRenderer lần đầu
        // ✅ Pass floorPlan reference to OpeningRenderer
        this.openingRenderer = new OpeningRenderer(
          this.data.openings,
          this.groups.openings,
          this.eventBus,
          this.scale,
          this.floorPlan
        );
        this.openingRenderer.drawAll();
      } else {
        // Nếu đã có OpeningRenderer, chỉ render door mới
        // console.log('🚪 FloorPlanViewer: Re-rendering all doors')
        this.openingRenderer.updateData(this.data.openings); // ← THIS IS MISSING!
        this.openingRenderer.drawAll();
      }
    } else if (this.openingRenderer) {
      // ✅ Handle empty case: clear all visual doors
      this.openingRenderer.updateData([]);
      this.openingRenderer.drawAll(); // This will call destroyChildren() with empty array
    }

    // Initialize furniture renderer for stairs
    if (!this.furnitureRenderer) {
      this.furnitureRenderer = new FurnitureRenderer(
        this.groups.furniture,
        this.eventBus,
        this.scale,
        '/Icon/Stair_1.png' // Public path: public/Icon/Stair_1.png
      );
    }

    // Update and render furniture (stairs) from flattened data OR floorPlan model
    const furnitureToRender =
      this.data.furniture || this.floorPlan?.stairs || [];

    if (furnitureToRender.length > 0) {
      this.furnitureRenderer.updateStairs(furnitureToRender);
      this.furnitureRenderer.drawStairs();
    }

    // Enable room dragging if not currently drawing
    if (!this.roomDrawHelper || !this.roomDrawHelper.isCurrentlyDrawing()) {
      this.roomRenderer.enableRoomDragging();
    }

    if (!isUpdate) {
      this.fitToScreen();
    } else {
      this.stage?.batchDraw();
    }

    this.setupDimensionHelper();

    // Xóa listener cũ nếu tồn tại để tránh memory leak
    if (this.nodeMoveListener) {
      this.eventBus.off('node-move', this.nodeMoveListener);
    }

    // Tạo listener mới và lưu reference
    this.nodeMoveListener = () => {
      this.dimensionHelper?.updateDimensions();
    };

    this.eventBus.on('node-move', this.nodeMoveListener);
  }

  private setupDimensionHelper(): void {
    if (!this.dimensionHelper) return;

    this.dimensionHelper.wallGroup = this.groups.walls;
    this.dimensionHelper.furnitureGroup = this.groups.furniture;
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup!;
    this.dimensionHelper.roomGroup = this.groups.rooms;

    // if (this.wallRenderer) {
    //   this.dimensionHelper.setWallRenderer(this.wallRenderer)
    //   this.wallRenderer.setWallSelectCallback((wallId: string) => {
    //     this.createWallDimensions(wallId)
    //   })
    // }
    this.setupDimensionUpdateListeners();
  }

  private setupDimensionUpdateListeners(): void {
    this.stage?.on('transformend', () => {
      if (this.dimensionHelper?.getVisibility()) {
        setTimeout(() => {
          this.dimensionHelper?.updateDimensions();
        }, 100);
      }
    });

    this.stage?.on('dragend', () => {
      if (this.dimensionHelper?.getVisibility()) {
        setTimeout(() => {
          this.dimensionHelper?.updateDimensions();
        }, 100);
      }
    });

    if (this.wallRenderer) {
      this.stage?.on('wallsUpdated', () => {
        if (this.dimensionHelper?.getVisibility()) {
          setTimeout(() => {
            this.dimensionHelper?.updateDimensions();
          }, 100);
        }
      });
    }
  }

  private handleAlignmentFromFloors(data: FloorPlanData): void {
    if (data?.floors && data.floors[0]) {
      const floor = data.floors[0];
      const rotation = MathUtils.getRotationFromMatrix(floor.transform);
      this.globalRotation = rotation;
    } else {
      this.globalRotation = 0;
    }
  }

  fitToScreen(): void {
    if (!this.floorPlanGroup || !this.stage) return;

    setTimeout(() => {
      const bbox = this.floorPlanGroup!.getClientRect();
      if (bbox.width === 0 || bbox.height === 0) {
        // console.warn('FloorPlanViewer: Bounding box has zero width or height, cannot fit to screen.')
        return;
      }

      const containerWidth = this.stage!.width();
      const containerHeight = this.stage!.height();

      const padding = 100;
      const scaleX = containerWidth / (bbox.width + padding);
      const scaleY = containerHeight / (bbox.height + padding);
      const scale = Math.min(scaleX, scaleY, 1.8);

      this.stage!.scale({ x: scale, y: scale });
      this.currentScale = scale;

      const centerX =
        (containerWidth - bbox.width * scale) / 2 - bbox.x * scale;
      const centerY =
        (containerHeight - bbox.height * scale) / 2 - bbox.y * scale;

      this.stage!.position({ x: centerX, y: centerY });
      this.stage!.batchDraw();
      this.gridHelper?.drawGrid();

      if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
        this.dimensionHelper.updateDimensionScale(scale);
      }
    }, 50);
  }

  newMatrix(matrixArray: number[]): number[] {
    const originalMatrix = new THREE.Matrix4().fromArray(matrixArray);
    const rotationMatrix = new THREE.Matrix4();

    if (this.globalRotation !== null) {
      const angleInRadians = THREE.MathUtils.degToRad(this.globalRotation);
      rotationMatrix.makeRotationZ(angleInRadians);
    }

    const newMatrix = new THREE.Matrix4();
    newMatrix.multiplyMatrices(rotationMatrix, originalMatrix);
    return newMatrix.toArray();
  }

  drawWallChangeStatus(): void {
    //this.wallRenderer?.setCreateWallChangeStatus()
  }

  // Dimension methods
  toggleDimensions(): void {
    this.dimensionHelper?.toggle();
  }

  showDimensions(): void {
    this.dimensionHelper?.show();
  }

  hideDimensions(): void {
    this.dimensionHelper?.hide();
  }

  getDimensionHelper(): DimensionHelper | null {
    return this.dimensionHelper;
  }

  setDimensionColors(lineColor: string, textColor: string): void {
    this.dimensionHelper?.setColors(lineColor, textColor);
  }

  setDimensionFontSize(fontSize: number): void {
    this.dimensionHelper?.setFontSize(fontSize);
  }

  setDimensionOffset(distance: number): void {
    this.dimensionHelper?.setOffsetDistance(distance);
  }

  setGlobalDimensionOffset(distance: number): void {
    this.dimensionHelper?.setGlobalOffsetDistance(distance);
  }

  refreshDimensions(): void {
    if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
      this.dimensionHelper.updateDimensions();
    }
  }

  createWallDimensions(wallId: string): void {
    this.dimensionHelper?.createSelectedWallDimensions(wallId);
  }

  clearWallDimensions(): void {
    this.dimensionHelper?.clearSelectedWallDimensions();
  }

  /**
   * Cập nhật đơn vị đo của lưới (mm per cell)
   */
  setGridUnit(unit: number): void {
    this.gridHelper?.setGridUnit(unit);
  }

  /**
   * Lấy đơn vị đo hiện tại (mm per cell)
   */
  getGridUnit(): number {
    return this.gridHelper?.getGridUnit() || ViewerConfig.GRID.DEFAULT_MODULE;
  }

  /**
   * Zoom methods với step cố định
   */
  zoomIn(): void {
    if (!this.stage) return;
    const currentScale = this.stage.scaleX();
    const stepPercentage = ViewerConfig.ZOOM.STEP_PERCENTAGE;
    const currentPercentage = Math.round(currentScale * 100);
    const newPercentage = Math.min(
      ViewerConfig.ZOOM.MAX_SCALE * 100,
      currentPercentage + stepPercentage
    );
    const newScale = newPercentage / 100;

    // console.log(`Zoom In: ${currentPercentage}% → ${newPercentage}%`)
    // console.log(`STEP_PERCENTAGE: ${stepPercentage}, Calculation: ${currentPercentage} + ${stepPercentage} = ${newPercentage}`)

    this.setZoom(newScale);
  }

  zoomOut(): void {
    if (!this.stage) return;
    const currentScale = this.stage.scaleX();
    const stepPercentage = ViewerConfig.ZOOM.STEP_PERCENTAGE;
    const currentPercentage = Math.round(currentScale * 100);
    const newPercentage = Math.max(
      ViewerConfig.ZOOM.MIN_SCALE * 100,
      currentPercentage - stepPercentage
    );
    const newScale = newPercentage / 100;

    // console.log(`Zoom Out: ${currentPercentage}% → ${newPercentage}%`)
    // console.log(`STEP_PERCENTAGE: ${stepPercentage}, Calculation: ${currentPercentage} - ${stepPercentage} = ${newPercentage}`)

    this.setZoom(newScale);
  }

  zoomReset(): void {
    this.setZoom(1.0);
  }

  zoomToFit(): void {
    this.fitToScreen();
  }

  /**
   * Focus on a specific node
   */
  focusOnNode(node: Konva.Node): void {
    if (!this.stage || !node) return;

    setTimeout(() => {
      const bbox = node.getClientRect();
      if (bbox.width === 0 || bbox.height === 0) {
        console.warn('Node bbox has zero width or height, cannot focus');
        return;
      }

      const containerWidth = this.stage!.width();
      const containerHeight = this.stage!.height();

      // Calculate scale to fit the node with some padding
      const padding = 50;
      const scaleX = containerWidth / (bbox.width + padding * 2);
      const scaleY = containerHeight / (bbox.height + padding * 2);
      const scale = Math.min(scaleX, scaleY, 2.0); // Max zoom 2x

      this.stage!.scale({ x: scale, y: scale });
      this.currentScale = scale;

      // Center the node in viewport
      const centerX =
        (containerWidth - bbox.width * scale) / 2 - bbox.x * scale;
      const centerY =
        (containerHeight - bbox.height * scale) / 2 - bbox.y * scale;

      this.stage!.position({ x: centerX, y: centerY });
      this.stage!.batchDraw();
      this.gridHelper?.drawGrid();

      if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
        this.dimensionHelper.updateDimensionScale(scale);
      }
    }, 50);
  }

  setZoom(scale: number): void {
    if (!this.stage) return;
    const center = {
      x: this.stage.width() / 2,
      y: this.stage.height() / 2,
    };
    const oldScale = this.stage.scaleX();
    const mousePointTo = {
      x: (center.x - this.stage.x()) / oldScale,
      y: (center.y - this.stage.y()) / oldScale,
    };
    this.stage.scale({ x: scale, y: scale });
    const newPos = {
      x: center.x - mousePointTo.x * scale,
      y: center.y - mousePointTo.y * scale,
    };
    this.stage.position(newPos);
    this.stage.batchDraw();
    this.currentScale = scale;

    // Redraw grid after zoom
    this.gridHelper?.drawGrid();

    // Update dimensions if visible
    if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
      this.dimensionHelper.updateDimensionScale(scale);
    }

    // Emit zoom event để update UI
    this.eventBus.emit('zoom-changed', {
      scale,
      percentage: Math.round(scale * 100),
    });
  }

  getZoom(): number {
    return this.stage?.scaleX() || 1.0;
  }

  destroy(): void {
    // Xóa node-move listener để tránh memory leak
    if (this.nodeMoveListener) {
      this.eventBus.off('node-move', this.nodeMoveListener);
      this.nodeMoveListener = null;
    }

    // Cleanup ResizeObserver
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    this.dimensionHelper?.hideDimensions();
    this.stage?.destroy();

    // Cleanup các renderers
    this.roomRenderer = null;
    this.wallRenderer = null;
    this.windowRenderer = null;
    this.openingRenderer = null;
    this.furnitureRenderer = null;
    this.dimensionHelper = null;
    this.roomDrawHelper = null;
    this.doorHelper = null;
    this.stairHelper = null;

    // console.log('FloorPlanViewer destroyed and listeners cleaned up')
  }

  // ========== ROOM DRAWING METHODS ==========

  /**
   * Set FloorPlan model reference
   */
  public setFloorPlan(floorPlan: FloorPlan): void {
    this.floorPlan = floorPlan;
    // Cập nhật FloorPlan cho RoomRenderer nếu đã được tạo
    if (this.roomRenderer) {
      (this.roomRenderer as any).floorPlan = floorPlan;
    }
    // ✅ Cập nhật FloorPlan cho OpeningRenderer nếu đã được tạo
    if (this.openingRenderer) {
      this.openingRenderer.floorPlan = floorPlan;
    }
  }

  /**
   * Enable room drawing mode
   */
  public enableRoomDrawing(
    mode: DrawMode = DrawMode.DRAG,
    roomType?: any
  ): void {
    // console.log('FloorPlanViewer: Enabling room drawing mode:', mode)

    // Lazy initialize RoomDrawHelper
    if (!this.roomDrawHelper) {
      if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
        console.error(
          'Cannot initialize RoomDrawHelper: stage/layers not ready'
        );
        return;
      }

      this.roomDrawHelper = new RoomDrawHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );

      // Listen for room drawn events
      this.eventBus.on('room-drawn', (payload: CreatedRoomPayload) => {
        this.handleRoomDrawn(payload);
      });

      // console.log('RoomDrawHelper initialized')
    }

    // Set room type if provided
    if (roomType) {
      this.roomDrawHelper.setRoomType(roomType);
    }

    // Disable stage dragging and room dragging when drawing
    if (this.stage) {
      this.stage.draggable(false);
    }

    // Disable room dragging
    this.roomRenderer?.disableRoomDragging();

    this.roomDrawHelper.enable(mode);
  }

  /**
   * Disable room drawing mode
   */
  public disableRoomDrawing(): void {
    // console.log('FloorPlanViewer: Disabling room drawing mode')
    this.roomDrawHelper?.disable();

    // Re-enable stage dragging and room dragging
    if (this.stage) {
      this.stage.draggable(true);
    }

    // Re-enable room dragging
    this.roomRenderer?.enableRoomDragging();
  }

  /**
   * Set drawing mode
   */
  public setDrawMode(mode: DrawMode): void {
    if (this.roomDrawHelper) {
      this.roomDrawHelper.disable();
      this.roomDrawHelper.enable(mode);
    }
  }

  /**
   * Get current drawing mode
   */
  public getDrawMode(): DrawMode {
    return this.roomDrawHelper?.getCurrentMode() || DrawMode.NONE;
  }

  /**
   * Finish drawing (for point mode)
   */
  public finishDrawing(): void {
    this.roomDrawHelper?.finishDrawing();
  }

  // ========== DOOR DRAWING METHODS ==========

  /**
   * Enable door drawing mode
   */
  public enableDoorDrawing(doorType?: any): void {
    // console.log('FloorPlanViewer: Enabling door drawing mode with type:', doorType)

    // Lazy initialize DoorHelper
    if (!this.doorHelper) {
      if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
        console.error('Cannot initialize DoorHelper: stage/layers not ready');
        return;
      }

      this.doorHelper = new DoorHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );

      // Listen for door created events
      this.eventBus.on('door-created', (payload: CreatedDoorPayload) => {
        this.handleDoorCreated(payload);
      });

      console.log('DoorHelper initialized');
    }

    // Disable room drawing if active
    if (this.roomDrawHelper) {
      this.roomDrawHelper.disable();
    }

    // Disable stage dragging when drawing
    if (this.stage) {
      this.stage.draggable(false);
    }

    // Disable room dragging
    this.roomRenderer?.disableRoomDragging();

    // Enable door drawing with door type
    if (doorType) {
      this.doorHelper.enable(doorType);
    }

    // console.log('Door drawing mode enabled')
  }

  /**
   * Disable door drawing mode
   */
  public disableDoorDrawing(): void {
    // console.log('FloorPlanViewer: Disabling door drawing mode')

    if (this.doorHelper) {
      this.doorHelper.disable();
    }

    // Re-enable stage dragging
    if (this.stage) {
      this.stage.draggable(true);
    }

    // Re-enable room dragging
    this.roomRenderer?.enableRoomDragging();
  }

  /**
   * Handle door created event
   */
  private handleDoorCreated(payload: any): void {
    console.log('🚪 FloorPlanViewer: Door created event received', payload);

    // Ensure the door has an id property (use identifier as fallback)
    if (!payload.element.id && payload.element.identifier) {
      payload.element.id = payload.element.identifier;
    }

    // Add the door to the FloorPlan model first
    const currentFloorPlan = this.floorPlan;
    if (currentFloorPlan) {
      currentFloorPlan.addOpening(payload.element);
      console.log(
        '🚪 FloorPlanViewer: Door added to FloorPlan model with id:',
        payload.element.id || payload.element.identifier
      );
    }

    // Add the door to the data.openings array for immediate rendering
    if (this.data) {
      const existingPositions = new Map<string, { x: number; y: number }>();

      // Store current positions of user-created doors
      if (this.data.openings) {
        this.data.openings.forEach((opening) => {
          if (opening.x !== undefined && opening.y !== undefined) {
            existingPositions.set(opening.id || opening.identifier || '', {
              x: opening.x,
              y: opening.y,
            });
          }
        });
      }

      this.data.openings = currentFloorPlan?.openings.map((o) => {
        const doorId = o.id || (o as any).identifier;

        // Check if this door already has a stored position
        const existingPos = existingPositions.get(doorId);

        // Check if the opening is already in RawOpening format (user-created)
        const isRawOpening = 'width' in o && 'thickness' in o && 'height' in o;

        if (isRawOpening) {
          // Already in correct format, preserve x/y if exists
          return {
            ...(o as any),
            transform: o.transform,
            id: doorId,
            // ✅ Preserve x/y coordinates if they exist
            x: existingPos?.x ?? (o as any).x,
            y: existingPos?.y ?? (o as any).y,
          } as RawOpening;
        } else {
          // Convert ArchitecturalElement to RawOpening format
          const rawDims = (o as any)._rawDimensions || { d1: 0, d2: 0, d3: 0 };

          return {
            id: doorId,
            identifier: (o as any).identifier || doorId,
            category: o.category,
            story: o.story,
            parentIdentifier: o.parentIdentifier,
            transform: o.transform,
            width: rawDims.d1 || 0,
            thickness: rawDims.d2 || 0,
            height: rawDims.d3 || 0,
            _rawDimensions: rawDims,
            dimensions: [rawDims.d1, rawDims.d2, rawDims.d3],
            ...(existingPos && { x: existingPos.x, y: existingPos.y }),
          } as RawOpening;
        }
      });

      // Update the openingRenderer's data and render only the new door
      if (this.openingRenderer && this.data.openings) {
        this.openingRenderer.updateData(this.data.openings);
        this.openingRenderer.drawSingleOpening(payload.element);

        console.log(
          '🚪 FloorPlanViewer: New door rendered. Total doors in renderer:',
          this.data.openings.length
        );
      }
    } else {
      console.warn('🚪 FloorPlanViewer: Cannot add door - no data loaded');
    }

    // Batch draw and ensure layer is updated
    if (this.mainLayer) {
      this.mainLayer.batchDraw();
    }
    this.stage?.batchDraw();
  }

  public enableStairDrawing(stairType?: any): void {
    // console.log('FloorPlanViewer: Enabling stair drawing mode with type:', stairType)

    // Lazy initialize StairHelper
    if (!this.stairHelper) {
      if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
        console.error('Cannot initialize StairHelper: stage/layers not ready');
        return;
      }

      this.stairHelper = new StairHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );

      // Listen for stair created events
      this.eventBus.on('stair-created', (payload: any) => {
        this.handleStairCreated(payload);
      });
    }

    // Disable room drawing if active
    if (this.roomDrawHelper) {
      this.roomDrawHelper.disable();
    }

    // Disable door drawing if active
    if (this.doorHelper) {
      this.doorHelper.disable();
    }

    // Disable stage dragging when drawing
    if (this.stage) {
      this.stage.draggable(false);
    }

    // Disable room dragging
    this.roomRenderer?.disableRoomDragging();

    // Enable stair drawing
    this.stairHelper.enable(stairType);
  }

  /**
   * Disable stair drawing mode
   */
  public disableStairDrawing(): void {
    // console.log('FloorPlanViewer: Disabling stair drawing mode')

    if (this.stairHelper) {
      this.stairHelper.disable();
    }

    // Re-enable stage dragging
    if (this.stage) {
      this.stage.draggable(true);
    }

    // Re-enable room dragging
    this.roomRenderer?.enableRoomDragging();
  }

  /**
   * Handle stair created event
   */
  private handleStairCreated(payload: any): void {
    console.log('🪜 FloorPlanViewer: Stair created event received', payload);

    const currentFloorPlan = this.floorPlan;
    if (!currentFloorPlan) {
      console.warn('No floor plan available');
      return;
    }

    // Extract the stair data from payload
    // PlaceableDrawingHelper emits: { element, elementType }
    const stairData = payload.element || payload.stair || payload;

    if (!stairData) {
      console.error('No stair data in payload:', payload);
      return;
    }

    // Add stair to floor plan model
    currentFloorPlan.addStair(stairData);

    // Re-render to show the new stair
    const flattenedData =
      currentFloorPlan.getFlattenedActiveElementsForViewer();
    this.loadData(flattenedData as Parameters<typeof this.loadData>[0]);
    this.render(true);
  }

  /**
   * Get furniture renderer instance
   */
  public getFurnitureRenderer(): FurnitureRenderer | null {
    return this.furnitureRenderer;
  }

  /**
   * Cancel current drawing
   */
  public cancelDrawing(): void {
    this.roomDrawHelper?.cancelDrawing();
  }

  /**
   * Undo last point (for point mode)
   */
  public undoLastPoint(): void {
    this.roomDrawHelper?.undoLastPoint();
  }

  /**
   * Check if currently drawing
   */
  public isDrawing(): boolean {
    return this.roomDrawHelper?.isCurrentlyDrawing() || false;
  }

  /**
   * Get current points count
   */
  public getCurrentPointsCount(): number {
    return this.roomDrawHelper?.getPointsCount() || 0;
  }

  /**
   * Get room draw helper instance
   */
  public getRoomDrawHelper(): RoomDrawHelper | null {
    return this.roomDrawHelper;
  }

  /**
   * Handle room drawn event
   */
  private handleRoomDrawn(payload: CreatedRoomPayload): void {
    // console.log('🏠 [FLOORPLANVIEWER: HANDLE ROOM DRAWN]')
    // console.log('  Stage:', this.stage)
    // console.log('  FloorPlanGroup:', this.floorPlanGroup)
    // console.log('  Groups.rooms children:', this.groups.rooms.children.length)

    this.eventBus.emit('room-created', payload);
  }

  /**
   * Get currently selected element info
   */
  public getSelectedElement(): {
    id: string | null;
    type: 'room' | 'door' | 'stair' | null;
  } {
    return {
      id: this.selectedElementId,
      type: this.selectedElementType,
    };
  }

  /**
   * Delete selected element (room, door, or stair)
   */
  public deleteSelectedElement(): boolean {
    if (!this.selectedElementId || !this.selectedElementType) {
      console.warn('No element selected for deletion');
      return false;
    }

    console.log('🗑️ Deleting element:', {
      id: this.selectedElementId,
      type: this.selectedElementType,
    });

    const currentFloorPlan = this.floorPlan;
    if (!currentFloorPlan) {
      console.warn('No floor plan available');
      return false;
    }

    let success = false;

    switch (this.selectedElementType) {
      case 'room':
        success = currentFloorPlan.deleteRoom(this.selectedElementId);
        break;
      case 'door':
        console.log('🚪 Attempting to delete door from FloorPlan model...');
        console.log(
          '🚪 Current openings in FloorPlan:',
          currentFloorPlan.openings.length
        );
        success = currentFloorPlan.deleteOpening(this.selectedElementId);
        console.log('🚪 Delete result:', success);
        console.log(
          '🚪 Remaining openings in FloorPlan:',
          currentFloorPlan.openings.length
        );
        if (success && this.data?.openings) {
          const doorIndex = this.data.openings.findIndex(
            (o) =>
              o.id === this.selectedElementId ||
              o.identifier === this.selectedElementId
          );
          if (doorIndex > -1) {
            this.data.openings.splice(doorIndex, 1);
            console.log(
              '🚪 Door removed from viewer data. Remaining:',
              this.data.openings.length
            );
          }
        }
        break;
      case 'stair':
        success = currentFloorPlan.deleteStair(this.selectedElementId);
        break;
    }

    if (success) {
      // Clear selection
      this.selectedElementId = null;
      this.selectedElementType = null;

      // Re-render
      const flattenedData =
        currentFloorPlan.getFlattenedActiveElementsForViewer();

      console.log('🔄 Flattened data after deletion:', {
        openingsCount: flattenedData.openings?.length,
        doorsCount: flattenedData.doors?.length,
      });

      this.loadData(flattenedData as Parameters<typeof this.loadData>[0]);
      this.render(true);

      // Emit selection changed event
      this.eventBus.emit('selection-changed', {
        elementId: null,
        elementType: null,
      });
    } else {
      console.error('❌ Failed to delete element');
    }

    return success;
  }

  /**
   * Setup event listeners for element selection
   */
  private setupSelectionListeners(): void {
    this.eventBus.on('room-selection-changed', (selectedRoomIds: string[]) => {
      if (selectedRoomIds.length > 0) {
        this.selectedElementId = selectedRoomIds[0];
        this.selectedElementType = 'room';
        this.eventBus.emit('selection-changed', {
          elementId: selectedRoomIds[0],
          elementType: 'room',
        });
      } else {
        this.selectedElementId = null;
        this.selectedElementType = null;
        this.eventBus.emit('selection-changed', {
          elementId: null,
          elementType: null,
        });
      }
    });

    // Listen for stair selection
    this.eventBus.on('stair-selected', (stairId: string) => {
      this.selectedElementId = stairId;
      this.selectedElementType = 'stair';
      this.eventBus.emit('selection-changed', {
        elementId: stairId,
        elementType: 'stair',
      });
    });

    // Listen for door selection
    this.eventBus.on('door-selected', (payload: any) => {
      this.selectedElementId = payload.doorId;
      this.selectedElementType = 'door';
      this.eventBus.emit('selection-changed', {
        elementId: payload.doorId,
        elementType: 'door',
      });
    });

    // Listen for door deselection
    this.eventBus.on('door-deselected', (payload: any) => {
      console.log('🚪 Door deselected:', payload.doorId);
      this.selectedElementId = null;
      this.selectedElementType = null;
      this.eventBus.emit('selection-changed', {
        elementId: null,
        elementType: null,
      });
    });
    this.eventBus.on(
      'door-position-changed',
      (payload: { doorId: string; x: number; y: number }) => {
        console.log('🚪 Door position changed:', payload);

        // Update the door position in FloorPlan model if needed
        if (this.floorPlan) {
          const opening = this.floorPlan.openings.find(
            (o) =>
              o.id === payload.doorId ||
              (o as any).identifier === payload.doorId
          );

          if (opening) {
            // Store the position in the opening's data
            (opening as any).x = payload.x;
            (opening as any).y = payload.y;
            console.log('🚪 Door position updated in FloorPlan model');
          }
        }

        // The position is already updated in this.data.openings by OpeningRenderer
        // So we don't need to do anything else here
      }
    );
    // Listen for stage click (deselect)
    if (this.stage) {
      this.stage.on('click', (e) => {
        // Only deselect if clicking on empty space (stage itself)
        if (e.target === this.stage) {
          this.selectedElementId = null;
          this.selectedElementType = null;
          this.eventBus.emit('selection-changed', {
            elementId: null,
            elementType: null,
          });
        }
      });
    }
  }
}

// Re-export DrawMode, CreatedRoomPayload và CreatedDoorPayload để sử dụng trong components
export { DrawMode };
export type { CreatedRoomPayload, CreatedDoorPayload };
