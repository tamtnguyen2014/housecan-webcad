import Konva from 'konva';
import * as THREE from 'three';
import { EventManager } from '../core/EventManager';
import { Stage } from '../core/Stage';
import { GridHelper } from './helpers/GridHelper';
import { WallRenderer } from './helpers/WallRenderer';
import { WindowRenderer } from './renderers/WindowRenderer';
import { OpeningRenderer } from './renderers/OpeningRenderer';
import { FurnitureRenderer } from './renderers/FurnitureRenderer';
import { DimensionHelper } from './helpers/DimensionHelper';
import { ViewerConfig } from '../constants/ViewerConfig';
import { EventBus } from '../core/EventBus';
import { RoomRenderer } from './renderers/RoomRenderer';
import { RoomData, Point, RawOpening } from '../types';
import { FittingType, StairType, EquipmentType } from '../types';
import {
  DrawMode,
  CreatedRoomPayload,
  createDragRoomConfig,
  createPointRoomConfig,
} from './helpers/RoomDrawHelper';
import { Opening } from '../domain/models/RoomElements';
// Helpers for placeable unified flow
import {
  PlaceableDrawingHelper,
  PlaceableConfig,
} from './drawing/PlaceableDrawingHelper';
import { DragDrawingHelper } from './drawing/DragDrawingHelper';
import { PointDrawingHelper } from './drawing/PointDrawingHelper';
import {
  createGroup,
  createBimConfig,
  createPillarConfig,
  createDoorConfig,
  createStairConfig,
  createWallConfig,
} from './drawing/DrawingHelper';
import { FloorPlan } from '../domain/models/FloorPlan';
import { MathUtils } from '../utils/MathUtils';
import { StairDrawHelper } from './helpers/StairDrawHelper';
import { RoomDrawHelper } from './helpers/RoomDrawHelper';
import { Category, FacilityItem, RoomItem } from '../../Services';
import * as TypeUtils from '../../Optiframe/Utils/TypeUtils';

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
  openings?: RawOpening[];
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
  private dragHelper: DragDrawingHelper | null;
  private pointHelper: PointDrawingHelper | null;
  private placeableHelper: PlaceableDrawingHelper | null;
  private windowRenderer: WindowRenderer | null;
  private currentRoomDrawMode: DrawMode = DrawMode.NONE;
  private selectedRoomType: any = null;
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
  private stairHelper: StairDrawHelper | null = null;
  private roomDrawHelper: RoomDrawHelper | null = null;
  private doorHelper: any = null; // PlaceableDrawingHelper for doors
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
    this.dragHelper = null;
    this.pointHelper = null;
    this.placeableHelper = null;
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
        if (this.currentRoomDrawMode === DrawMode.NONE) {
          // console.log('Empty stage area clicked, clearing selection.')
          this.roomRenderer?.clearSelection();
        } else {
          // console.log('Empty stage area clicked, but currently drawing room - not clearing selection.')
        }
        // Always clear selection on empty stage click
        this.openingRenderer?.clearSelection();
        this.furnitureRenderer?.clearSelection();
      }
    });
  }

  render(isUpdate: boolean = false): void {
    // console.log('[RENDER]')
    // console.log('  isUpdate:', isUpdate)

    if (!this.data) {
      console.warn('[VIEWER] No data loaded for rendering.');
      return;
    }

    // console.log('  Groups.rooms children before render:', this.groups.rooms.children.length)
    if (this.roomRenderer) {
      this.roomRenderer.destroy();
    }
    this.handleAlignmentFromFloors(this.data);
    this.roomRenderer = new RoomRenderer(
      this.data.rooms,
      this.groups.rooms,
      this.eventBus,
      this.scale,
      this.floorPlan || undefined
    );
    this.roomRenderer.drawAll();

    // Sync snap state sau khi tạo RoomRenderer mới
    // Emit event để Header component emit lại current snap state
    // Sử dụng setTimeout để đảm bảo RoomRenderer đã lắng nghe event
    setTimeout(() => {
      this.eventBus.emit('sync-snap-state');
    }, 0);

    // console.log('  Groups.rooms children after drawAll:', this.groups.rooms.children.length)

    // Render openings (doors, windows)
    // console.log('🚪 FloorPlanViewer: Checking openings data:', {
    //   hasOpenings: !!(this.data.openings),
    //   openingsLength: this.data.openings?.length || 0,
    //   openings: this.data.openings
    // })
    // console.log('🚪 FloorPlanViewer: Full openings array:', this.data.openings)

    // if (this.data.openings && this.data.openings.length > 0) {
    //   if (!this.openingRenderer) {
    //     // Chỉ tạo OpeningRenderer lần đầu
    //     this.openingRenderer = new OpeningRenderer(
    //       this.data.openings,
    //       this.groups.openings,
    //       this.eventBus,
    //       this.scale,
    //       this.floorPlan || null
    //     );
    //     this.openingRenderer.floorPlan = this.floorPlan; // Set floorPlan reference
    //     this.openingRenderer.drawAll();
    //   } else {
    //     // Đồng bộ data từ FloorPlan model trước khi render để đảm bảo door duplicate không bị mất
    //     if (this.floorPlan && this.data) {
    //       const flattenedData =
    //         this.floorPlan.getFlattenedActiveElementsForViewer();
    //       this.data.openings = flattenedData.openings;
    //       this.openingRenderer.updateData(this.data.openings);
    //     }
    //     // Nếu đã có OpeningRenderer, chỉ render door mới
    //     // console.log('🚪 FloorPlanViewer: Re-rendering all doors')
    //     this.openingRenderer.drawAll();
    //   }
    // }

    // Initialize furniture renderer for stairs
    if (!this.furnitureRenderer) {
      this.furnitureRenderer = new FurnitureRenderer(
        this.groups.furniture,
        this.eventBus,
        this.scale,
        '/Icon/Stair_1.png', // Public path: public/Icon/Stair_1.png
        // Add 09/11/2025
        this.floorPlan || undefined
        // End of Add 09/11/2025
      );
    }
    // console.log('this.data.furniture', this.data.furniture);
    // Update and render furniture (stairs, bims, pillars) from flattened data OR floorPlan model
    const furnitureToRender = this.data.furniture || [];
    // console.log('🪜 FloorPlanViewer render: furnitureToRender count:', furnitureToRender.length, 'items:', furnitureToRender.map(f => ({ type: f.type, id: f.identifier })))

    if (furnitureToRender.length > 0 || this.furnitureRenderer) {
      this.furnitureRenderer?.updateFurniture(furnitureToRender);
      this.furnitureRenderer?.drawAll();
    }

    // ===== THAY ĐỔI: Khởi tạo WallRenderer và load walls từ JSON =====
    // Debug: Kiểm tra data.walls
    // console.log('FloorPlanViewer: this.data.walls:', this.data.walls);
    // console.log('FloorPlanViewer: this.data.walls?.length:', this.data.walls?.length);

    // Khởi tạo WallRenderer nếu chưa có và có walls trong data
    if (this.data.walls && this.data.walls.length > 0) {
      // console.log('FloorPlanViewer: Có walls trong data, khởi tạo WallRenderer');

      if (!this.wallRenderer) {
        this.wallRenderer = new WallRenderer(
          this.data,
          this.groups.walls,
          this.stage
        );
        // console.log('FloorPlanViewer: WallRenderer đã được khởi tạo');
      }

      // Clear walls cũ trước khi load mới
      this.groups.walls.destroyChildren();
      this.wallRenderer.centerWalls = [];
      this.wallRenderer.centerWallsByRoom.clear();

      // Load từng wall từ data
      console.log('FloorPlanViewer: Loading walls từ data:', this.data.walls.length);
      let successCount = 0;
      let errorCount = 0;
      
      this.data.walls.forEach((wall: any, index: number) => {
        // Lấy thông tin room từ wall data
        const roomInfo =
          wall.roomId && wall.roomName
            ? { id: wall.roomId, name: wall.roomName }
            : undefined;
        
        try {
          this.wallRenderer?.addWall(wall, index, roomInfo);
          successCount++;
        } catch (error) {
          errorCount++;
          console.error(`FloorPlanViewer: Lỗi khi load wall ${index} (${wall.id}):`, error);
        }
      });
      
      console.log(`FloorPlanViewer: Đã load ${successCount} walls thành công, ${errorCount} walls lỗi`);
      
      // Kiểm tra số children trong group sau khi load xong
      if (this.wallRenderer && this.wallRenderer.group) {
        let childrenCount = 0;
        try {
          if (typeof this.wallRenderer.group.children === 'function') {
            childrenCount = this.wallRenderer.group.children().length;
          } else if (Array.isArray(this.wallRenderer.group.children)) {
            childrenCount = this.wallRenderer.group.children.length;
          } else if (this.wallRenderer.group.getChildren) {
            childrenCount = this.wallRenderer.group.getChildren().length;
          }
        } catch (e) {
          // Ignore
        }
        console.log(`FloorPlanViewer: Group walls có ${childrenCount} children sau khi load xong`);
      }

      // Lấy dữ liệu từ walls và vẽ phòng thay vì vẽ tường
      // if (this.wallRenderer) {
      //   // Gọi printCenterWallsByRoom để log dữ liệu và lấy rooms
      //   const rooms = this.wallRenderer.printCenterWallsByRoom();
      //   if (rooms && rooms.length > 0) {
      //     // Vẽ phòng từ dữ liệu polygon
      //     this.wallRenderer.drawRoomsFromWalls(rooms);
      //   }
      // }

      // Gọi batchDraw sau khi tất cả walls đã được vẽ xong
      if (this.wallRenderer && this.wallRenderer.stage) {
        this.wallRenderer.stage.batchDraw();
      } else if (this.wallRenderer && this.wallRenderer.group && this.wallRenderer.group.getLayer()) {
        this.wallRenderer.group.getLayer()?.batchDraw();
      }

      // ===== THAY ĐỔI: In ra dữ liệu sau khi load xong tất cả walls =====
      // Gọi ngay sau khi load xong và sau 1 giây để đảm bảo
      if (this.wallRenderer) {
        // Gọi ngay lập tức
        // setTimeout(() => {
        //   // console.log('FloorPlanViewer: Gọi printCenterWallsByRoom ngay sau khi load xong');
        //   this.wallRenderer?.printCenterWallsByRoom();
        // }, 100);

        // Gọi lại sau 1 giây để đảm bảo
        // setTimeout(() => {
        //   // console.log('FloorPlanViewer: Gọi printCenterWallsByRoom sau 1 giây');
        //   if (this.wallRenderer) {
        //     this.wallRenderer.printCenterWallsByRoom();
        //   }
        // }, 1000);
      }
    }

    // Enable room dragging if not currently drawing
    if (this.currentRoomDrawMode === DrawMode.NONE) {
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
    const appliedModule = this.gridHelper?.setGridUnit(unit);
    const moduleValue = appliedModule !== undefined ? appliedModule : unit;
    this.roomRenderer?.setGridModule(moduleValue);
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
    this.dragHelper = null;
    this.pointHelper = null;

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
    // Add 09/11/2025
    if (this.furnitureRenderer) {
      (this.furnitureRenderer as any).floorPlan = floorPlan;
      console.log(
        '🛋️ [FLOOR PLAN VIEWER] furnitureRenderer.floorPlan:',
        (this.furnitureRenderer as any).floorPlan
      );
    }
    // End of Add 09/11/2025
  }

  /**
   * Enable room drawing mode
   */
  public enableRoomDrawing(
    mode: DrawMode = DrawMode.DRAG,
    roomItem?: RoomItem
  ): void {
    if (!roomItem) return;
    const roomType = TypeUtils.convertItemToType(roomItem);
    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error('Cannot initialize room drawing: stage/layers not ready');
      return;
    }

    // Lazy initialize helpers
    if (!this.dragHelper) {
      this.dragHelper = new DragDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );
    }

    if (!this.pointHelper) {
      this.pointHelper = new PointDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );
    }

    // Listen for room drawn events (only once)
    if (!this.eventBus.getListenerCount('room-drawn')) {
      this.eventBus.on('room-drawn', (payload: any) => {
        this.handleRoomDrawn(payload.element);
      });
    }

    // Store room type
    this.selectedRoomType = roomType;

    // Disable the other mode first
    if (mode === DrawMode.DRAG) {
      this.pointHelper?.disable();
      this.dragHelper.enable(createDragRoomConfig(roomType));
    } else if (mode === DrawMode.POINT) {
      this.dragHelper?.disable();
      this.pointHelper.enable(createPointRoomConfig(roomType));
    }

    this.currentRoomDrawMode = mode;

    // Disable stage dragging and room dragging when drawing
    if (this.stage) {
      this.stage.draggable(false);
    }

    // Disable room dragging
    this.roomRenderer?.disableRoomDragging();
  }

  /**
   * Disable room drawing mode
   */
  public disableRoomDrawing(): void {
    this.currentRoomDrawMode = DrawMode.NONE;
    this.dragHelper?.disable();
    this.pointHelper?.disable();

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
    if (this.currentRoomDrawMode !== DrawMode.NONE) {
      this.disableRoomDrawing();
      this.enableRoomDrawing(mode);
    }
  }

  /**
   * Get current drawing mode
   */
  public getDrawMode(): DrawMode {
    return this.currentRoomDrawMode;
  }

  /**
   * Finish drawing (for point mode)
   */
  public finishDrawing(): void {
    // PointDrawingHelper uses double-click to complete, no separate finish method needed
  }

  /**
   * Enable BIM drawing mode
   * Internal method called by enableEquipmentDrawing after common setup
   */
  // private enableBimDrawing(bimType: EquipmentType): void {
  //   if (!bimType || !this.placeableHelper) return;

  //   const cfg = createBimConfig(bimType) as any;
  //   const placeableCfg: PlaceableConfig = {
  //     name: cfg.name,
  //     width: cfg.width,
  //     height: cfg.height,
  //     eventName: 'furniture-created',
  //     createDataCallback: cfg.createDataCallback,
  //     centerPreview: true,
  //   };

  //   const previewGroup = createGroup({
  //     x: 0,
  //     y: 0,
  //     width: cfg.width,
  //     height: cfg.height,
  //     scale: undefined,
  //   });

  //   this.placeableHelper.enable(placeableCfg, previewGroup);
  // }

  /**
   * Public method for backward compatibility
   * DEPRECATED: Use enableEquipmentDrawing instead
   */
  // public enableBimDrawingPublic(bimType?: EquipmentType): void {
  //   if (bimType) {
  //     this.enableEquipmentDrawing(bimType);
  //   }
  // }

  /**
   * Disable BIM drawing mode
   */
  // public disableBimDrawing(): void {
  //   // console.log('FloorPlanViewer: Disabling BIM drawing mode')

  //   // Disable placeableHelper if using unified flow
  //   if (this.placeableHelper) {
  //     this.placeableHelper.disable();
  //   }

  //   // Re-enable stage dragging
  //   if (this.stage) {
  //     this.stage.draggable(true);
  //   }

  //   // Re-enable room dragging
  //   this.roomRenderer?.enableRoomDragging();
  // }

  /**
   * Enable Pillar drawing mode
   * Internal method called by enableEquipmentDrawing after common setup
   */
  // private enablePillarDrawing(pillarType: EquipmentType): void {
  //   if (!pillarType || !this.placeableHelper) return;

  //   const cfg = createPillarConfig(pillarType) as any;
  //   const size = cfg.size || cfg.width || 50;
  //   const placeableCfg: PlaceableConfig = {
  //     name: cfg.name,
  //     width: size,
  //     height: size,
  //     eventName: 'furniture-created',
  //     createDataCallback: cfg.createDataCallback,
  //     centerPreview: true,
  //   };

  //   const previewGroup = createGroup({
  //     x: 0,
  //     y: 0,
  //     width: size,
  //     height: size,
  //     size: size,
  //     type: 'pillar',
  //     scale: undefined,
  //   });

  //   this.placeableHelper.enable(placeableCfg, previewGroup);
  // }

  // private handleDoorCreated(payload: any): void {
  //   console.log('[DOOR] FloorPlanViewer: Door created event received', payload);

  //   // Add the door to the FloorPlan model first
  //   const currentFloorPlan = this.floorPlan;
  //   if (currentFloorPlan) {
  //     currentFloorPlan.addOpening(payload.element);
  //     console.log(
  //       '[DOOR] FloorPlanViewer: Door added to FloorPlan model with id:',
  //       payload.element.id || payload.element.identifier
  //     );
  //   }

  //   // Add the door to the data.openings array for immediate rendering
  //   if (this.data) {
  //     const existingPositions = new Map<string, { x: number; y: number }>();

  //     // Store current positions of user-created doors
  //     if (this.data.openings) {
  //       this.data.openings.forEach((opening) => {
  //         if (opening.x !== undefined && opening.y !== undefined) {
  //           existingPositions.set(opening.id || opening.identifier || '', {
  //             x: opening.x,
  //             y: opening.y,
  //           });
  //         }
  //       });
  //     }

  //     this.data.openings = currentFloorPlan?.openings.map((o) => {
  //       const doorId = o.id || (o as any).identifier;

  //       // Check if this door already has a stored position
  //       const existingPos = existingPositions.get(doorId);

  //       // Check if the opening is already in RawOpening format (user-created)
  //       const isRawOpening = 'width' in o && 'thickness' in o && 'height' in o;

  //       if (isRawOpening) {
  //         // Already in correct format, preserve x/y if exists
  //         return {
  //           ...(o as any),
  //           transform: o.transform,
  //           id: doorId,
  //           // Preserve x/y coordinates if they exist
  //           x: existingPos?.x ?? (o as any).x,
  //           y: existingPos?.y ?? (o as any).y,
  //         } as RawOpening;
  //       } else {
  //         // Convert ArchitecturalElement to RawOpening format
  //         const rawDims = (o as any)._rawDimensions || { d1: 0, d2: 0, d3: 0 };

  //         return {
  //           id: doorId,
  //           identifier: (o as any).identifier || doorId,
  //           category: o.category,
  //           story: o.story,
  //           parentIdentifier: o.parentIdentifier,
  //           transform: o.transform,
  //           width: rawDims.d1 || 0,
  //           thickness: rawDims.d2 || 0,
  //           height: rawDims.d3 || 0,
  //           _rawDimensions: rawDims,
  //           dimensions: [rawDims.d1, rawDims.d2, rawDims.d3],
  //           ...(existingPos && { x: existingPos.x, y: existingPos.y }),
  //         } as RawOpening;
  //       }
  //     });

  //     // Update the openingRenderer's data and render only the new door
  //     if (this.openingRenderer && this.data.openings) {
  //       this.openingRenderer.updateData(this.data.openings);
  //       this.openingRenderer.drawSingleOpening(payload.element);

  //       console.log(
  //         '[DOOR] FloorPlanViewer: New door rendered. Total doors in renderer:',
  //         this.data.openings.length
  //       );
  //     }
  //   } else {
  //     console.warn('[DOOR] FloorPlanViewer: Cannot add door - no data loaded');
  //   }

  //   // Batch draw and ensure layer is updated
  //   if (this.mainLayer) {
  //     this.mainLayer.batchDraw();
  //   }
  //   this.stage?.batchDraw();
  // }

  /**
   * Public method for backward compatibility
   * DEPRECATED: Use enableEquipmentDrawing instead
   */
  // public enablePillarDrawingPublic(pillarType?: EquipmentType): void {
  //   if (pillarType) {
  //     this.enableEquipmentDrawing(pillarType);
  //   }
  // }

  /**
   * Disable Pillar drawing mode
   */
  // public disablePillarDrawing(): void {
  //   // console.log('FloorPlanViewer: Disabling Pillar drawing mode')

  //   // Disable placeableHelper if using unified flow
  //   if (this.placeableHelper) {
  //     this.placeableHelper.disable();
  //   }

  //   // Re-enable stage dragging
  //   if (this.stage) {
  //     this.stage.draggable(true);
  //   }

  //   // Re-enable room dragging
  //   this.roomRenderer?.enableRoomDragging();
  // }

  public enableFacilityDrawing(facilityItem: FacilityItem): void {
    if (!facilityItem) return;
    const facilityType = TypeUtils.convertItemToType(facilityItem);
    console.log('[FACILITY] FloorPlanViewer: Enable Facility drawing mode', facilityItem);
    // Common setup for all furniture drawing
    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error(
        'Cannot initialize furniture placeable drawing: stage/layers not ready'
      );
      return;
    }

    // Initialize placeableHelper if not exists
    if (!this.placeableHelper) {
      this.placeableHelper = new PlaceableDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );
    }

    // Disable other drawing modes
    this.disableRoomDrawing();
    this.placeableHelper?.disable();

    // Disable stage dragging when drawing
    this.stage.draggable(false);
    this.roomRenderer?.disableRoomDragging();
    // Route to appropriate drawing method based on key
    const id = facilityType.id;
    console.log('[FLOORPLANVIEWER] Enable Facility Drawing', id);
    switch (true) {
      // Door types: keys starting with 'door_'
      case id.toString().startsWith(Category.fitting):
        this.enableFittingDrawing(facilityType);
        break;

      // Stair types: keys starting with 'stair_'
      case id.toString().startsWith(Category.stair):
        this.enableStairDrawing(facilityType);
        break;

      // Equipment types (bim, pillar, wall)
      // case id === 1:
      //   this.enableBimDrawing(facilityType as EquipmentType);
      //   break;
      // case id === 1:
      //   this.enablePillarDrawing(facilityType as EquipmentType);
      //   break;
      // case id === 3:
      //   this.enableWallDrawing(facilityType as EquipmentType);
      //   break;

      default:
        console.error(`Unknown furniture type: ${id}`);
        return;
    }
    
  }

  public disableFacilityDrawing(): void {
    // Disable placeableHelper if using unified flow
    if (this.placeableHelper) {
      this.placeableHelper.disable();
    }

    // Re-enable stage dragging
    if (this.stage) {
      this.stage.draggable(true);
    }

    // Re-enable room dragging
    this.roomRenderer?.enableRoomDragging();
  }

  // ========== EQUIPMENT DRAWING METHODS ==========

  /**
   * Enable furniture drawing mode (Stair, Door, BIM, Pillar, Wall)
   * Unified function for all furniture types
   */
  // public enableEquipmentDrawing(furnitureType: any): void {
  //   if (!furnitureType || !furnitureType.key) return;

  //   // Common setup for all furniture drawing
  //   if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
  //     console.error(
  //       'Cannot initialize furniture placeable drawing: stage/layers not ready'
  //     );
  //     return;
  //   }

  //   // Initialize placeableHelper if not exists
  //   if (!this.placeableHelper) {
  //     this.placeableHelper = new PlaceableDrawingHelper(
  //       this.stage,
  //       this.mainLayer,
  //       this.floorPlanGroup,
  //       this.eventBus,
  //       this.scale
  //     );
  //   }

  //   // Disable other drawing modes
  //   this.disableRoomDrawing();
  //   this.placeableHelper?.disable();

  //   // Disable stage dragging when drawing
  //   this.stage.draggable(false);
  //   this.roomRenderer?.disableRoomDragging();

  //   // Route to appropriate drawing method based on key
  //   const id = furnitureType.id;
  //   console.log('[FLOORPLANVIEWER] Enable Equipment Drawing', id);
  //   switch (true) {
  //     // Door types: keys starting with 'door_'
  //     case id.toString().startsWith(Category.fitting):
  //       this.enableDoorDrawing(furnitureType);
  //       break;

  //     // Stair types: keys starting with 'stair_'
  //     case id.toString().startsWith(Category.stair):
  //       this.enableStairDrawing(furnitureType);
  //       break;

  //     // Equipment types (bim, pillar, wall)
  //     case id === 'bim':
  //       this.enableBimDrawing(furnitureType as EquipmentType);
  //       break;
  //     case id === 'pillar':
  //       this.enablePillarDrawing(furnitureType as EquipmentType);
  //       break;
  //     case id === 'wall':
  //       this.enableWallDrawing(furnitureType as EquipmentType);
  //       break;

  //     default:
  //       console.error(`Unknown furniture type: ${id}`);
  //       return;
  //   }
  // }

  /**
   * Enable Door drawing mode
   * Internal method called by enableEquipmentDrawing after common setup
   */
  // private enableDoorDrawing(doorType: any): void {
  //   if (!doorType || !this.placeableHelper) return;
  //   console.log('[DOOR] FloorPlanViewer: Enable Door drawing mode', doorType);
  //   const cfg = createDoorConfig(doorType) as any;
  //   const placeableCfg: PlaceableConfig = {
  //     name: cfg.name,
  //     width: cfg.width,
  //     height: cfg.height,
  //     eventName: 'furniture-created',
  //     createDataCallback: cfg.createDataCallback,
  //     centerPreview: true,
  //   };
  //   console.log('[DOOR] FloorPlanViewer: Enable Door drawing mode', doorType.imagePath);
  //   const previewGroup = createGroup({
  //     x: 0,
  //     y: 0,
  //     width: cfg.width * 100,
  //     height: cfg.height * 100,
  //     type: 'door',
  //     doorType: cfg.doorType,
  //     scale: undefined,      
  //     imagePath: doorType.imagePath,
  //   });

  //   this.placeableHelper.enable(placeableCfg, previewGroup);
  // }

  /**
   * Enable Stair drawing mode
   * Internal method called by enableEquipmentDrawing after common setup
   */
  // private enableStairDrawing(stairType: any): void {
  //   if (!stairType || !this.placeableHelper) return;

  //   const cfg = createStairConfig(stairType);
  //   const placeableCfg: PlaceableConfig = {
  //     name: cfg.name,
  //     width: cfg.width,
  //     height: cfg.height,
  //     eventName: 'furniture-created',
  //     createDataCallback: cfg.createDataCallback,
  //     centerPreview: true,
  //   };

  //   const previewGroup = createGroup({
  //     x: 0,
  //     y: 0,
  //     type: 'stair',
  //     imagePath: stairType.imagePath,
  //     scale: undefined,
  //     width: cfg.width,
  //     height: cfg.height,
  //     listening: false,
  //     draggable: false,
  //   });

  //   this.placeableHelper.enable(placeableCfg, previewGroup);
  // }

  /**
   * Disable equipment drawing mode
   */
  // public disableEquipmentDrawing(): void {
  //   this.placeableHelper?.disable();

  //   // Re-enable stage dragging
  //   if (this.stage) {
  //     this.stage.draggable(true);
  //   }

  //   // Re-enable room dragging
  //   this.roomRenderer?.enableRoomDragging();
  // }

  /**
   * Enable Wall drawing mode
   * Internal method called by enableEquipmentDrawing after common setup
   */
  // private enableWallDrawing(wallType: EquipmentType): void {
  //   if (!wallType || !this.placeableHelper) return;

  //   const cfg = createWallConfig(wallType) as any;
  //   const width = cfg.width || 400;
  //   const thickness = cfg.thickness || cfg.height || 10;

  //   const placeableCfg: PlaceableConfig = {
  //     name: cfg.name,
  //     width,
  //     height: thickness,
  //     eventName: 'furniture-created',
  //     createDataCallback: cfg.createDataCallback,
  //     centerPreview: true,
  //   };

  //   const previewGroup = createGroup({
  //     x: 0,
  //     y: 0,
  //     width,
  //     thickness,
  //     height: thickness,
  //     type: 'wall',
  //     scale: undefined,
  //     attachNodeHandlers: false,
  //   });

  //   this.placeableHelper.enable(placeableCfg, previewGroup);
  // }

  // ========== WALL DRAWING METHODS ==========

  /**
   * Public method for backward compatibility
   * DEPRECATED: Use enableEquipmentDrawing instead
   */
  // public enableWallDrawingPublic(wallType: EquipmentType): void {
  //   this.enableEquipmentDrawing(wallType);
  // }

  /**
   * Disable wall drawing mode
   */
  // public disableWallDrawing(): void {
  //   // console.log('FloorPlanViewer: Disabling wall drawing mode')

  //   if (this.placeableHelper) {
  //     this.placeableHelper.disable();
  //   }

  //   // Re-enable stage dragging
  //   if (this.stage) {
  //     this.stage.draggable(true);
  //   }

  //   // Re-enable room dragging
  //   this.roomRenderer?.enableRoomDragging();
  // }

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
    this.dragHelper?.disable();
    this.pointHelper?.disable();
  }

  /**
   * Undo last point (for point mode)
   */
  public undoLastPoint(): void {
    // PointDrawingHelper doesn't have undo method yet
    // Could be added if needed
  }

  /**
   * Check if currently drawing
   */
  public isDrawing(): boolean {
    return this.currentRoomDrawMode !== DrawMode.NONE;
  }

  /**
   * Get current points count
   */
  public getCurrentPointsCount(): number {
    // PointDrawingHelper doesn't expose points count yet
    return 0;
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

  private handleStairCreated(payload: any): void {
    console.log(
      '[STAIR] FloorPlanViewer: Stair created event received',
      payload
    );

    const currentFloorPlan = this.floorPlan;
    if (currentFloorPlan) {
      currentFloorPlan.addStair(payload.element || payload.stair);
    }

    if (this.data) {
      const flattenedData =
        currentFloorPlan?.getFlattenedActiveElementsForViewer();
      if (flattenedData) {
        this.loadData(flattenedData as Parameters<typeof this.loadData>[0]);
        this.render(true);
      }
    }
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

    console.log('[DELETE] Deleting element:', {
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
        console.log('[DOOR] Attempting to delete door from FloorPlan model...');
        console.log(
          '[DOOR] Current openings in FloorPlan:',
          currentFloorPlan.openings.length
        );
        success = currentFloorPlan.deleteOpening(this.selectedElementId);
        console.log('[DOOR] Delete result:', success);
        console.log(
          '[DOOR] Remaining openings in FloorPlan:',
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
              '[DOOR] Door removed from viewer data. Remaining:',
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
      console.error('[DELETE] Failed to delete element');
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
      console.log('[DOOR] Door deselected:', payload.doorId);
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
        console.log('[DOOR] Door position changed:', payload);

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
            console.log('[DOOR] Door position updated in FloorPlan model');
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

// Re-export DrawMode, CreatedRoomPayload để sử dụng trong components
export { DrawMode };
export type { CreatedRoomPayload };
