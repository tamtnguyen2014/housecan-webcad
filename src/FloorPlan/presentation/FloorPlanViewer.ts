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
import { FittingType, StairType, EquipmentType, FacilityType } from '../types';
import { convertShapeDataToJson } from '../../Optiframe/Utils/TypeUtils';
import { FloorPlanData } from '../types';
import { CompassHelper } from './helpers/CompassHelper';
import type { AreaScanData } from '../types/AreaScanData';
import {
  resolveCompassHeadingDeg,
  type ArkitWorldPoint,
} from './helpers/Common';
import {
  DrawMode,
  CreatedRoomPayload,
  createDragRoomConfig,
  createPointRoomConfig,
} from './helpers/RoomDrawHelper';
import {
  createDragStructureConfig,
  createPointStructureConfig,
} from './drawing/DrawingHelper';
import { Opening } from '../domain/models/RoomElements';
// Helpers for placeable unified flow
import {
  PlaceableDrawingHelper,
  PlaceableConfig,
} from './drawing/PlaceableDrawingHelper';
import { DragDrawingHelper } from './drawing/DragDrawingHelper';
import { PointDrawingHelper } from './drawing/PointDrawingHelper';
import { RoomColorSelectionHelper } from './drawing/RoomColorSelectionHelper';
import { createGroup, createFacilityConfig } from './drawing/DrawingHelper';
import { FloorPlan } from '../domain/models/FloorPlan';
import { MathUtils } from '../../Optiframe/Utils/MathUtils';
import { StairDrawHelper } from './helpers/StairDrawHelper';
import { RoomDrawHelper } from './helpers/RoomDrawHelper';
import {
  Category,
  FacilityItem,
  RoomItem,
  StructureItem,
} from '../../Services';
import * as TypeUtils from '../../Optiframe/Utils/TypeUtils';
import { RoomHandler } from '../../Optiframe/Handler/RoomHandler';
import { FloorContainerHandler } from '../../Optiframe/Handler/FloorContainerHandler';
import { FittingEntity } from '../../Optiframe/Entity/FittingEntity';
import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
import { RoomEntity } from '../../Optiframe/Entity/RoomEntity';
import { FloorContainerEntity } from '../../Optiframe/Entity/FloorContainerEntity';

// Add by Long
import { ShapeRenderer } from './renderers/ShapeRenderer';
import { ShapeDrawingHelper } from './drawing/ShapeDrawingHelper';
import { ShapeData, ShapeType } from '../types/ShapeData';
import { FurnitureData } from '../types/Data';
// End add

import { AreaRenderer } from './renderers/AreaRenderer';

const METERS_TO_PIXELS = 100; // 1 mét = 100 pixels

interface Groups {
  rooms: Konva.Group;
  walls: Konva.Group;
  doors: Konva.Group;
  windows: Konva.Group;
  openings: Konva.Group;
  furniture: Konva.Group;
  facility: Konva.Group; // Group chung cho door (fitting) và stair
  areaScan: Konva.Group; // Group cho area scan (ground/floor polygons)
  dimension: Konva.Group;
  AIDetect: Konva.Group;
  // Add by Long
  shapes: Konva.Group;
  // End add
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
  private dragHelper: DragDrawingHelper | null = null;
  private pointHelper: PointDrawingHelper | null = null;
  private placeableHelper: PlaceableDrawingHelper | null = null;
  private roomColorSelectionHelper: RoomColorSelectionHelper | null = null;
  private selectedRoomsOriginalColors: Map<string, string> = new Map(); // Lưu màu ban đầu của các phòng đã chọn
  private selectedRoomsForMerge: Set<string> = new Set(); // Lưu danh sách identifier của các phòng đã được chọn để merge
  private windowRenderer: WindowRenderer | null;
  private currentRoomDrawMode: DrawMode = DrawMode.NONE;
  private selectedRoomType: any = null;
  private currentStructureDrawMode: DrawMode = DrawMode.NONE;
  private selectedStructureType: any = null;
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
  private selectedElementType: 'room' | 'door' | 'stair' | 'shape' | null =
    null;
  // private selectedElementType: 'room' | 'door' | 'stair' | null = null;
  // Add by Long
  private shapeRenderer: ShapeRenderer | null = null;
  private shapeHelper: ShapeDrawingHelper | null = null;
  private shapesGroup: Konva.Group;
  // end add
  private floorContainerHandler: FloorContainerHandler;
  private areaRenderer: AreaRenderer | null = null;
  private areaScanData: AreaScanData | null = null;
  private compassHelper: CompassHelper | null = null;
  private floorCenter: { x: number; y: number } | null = null;
  // Raw room scan orientation payload (used for compass heading)
  // Keeping as any because payload structure differs across data sources (roomScanOrientations vs entries).
  private roomScanOrientationData: any = null;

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

    // Add by Long
    this.shapesGroup = new Konva.Group({ name: 'shapesGroup' });
    // end add

    // Debug: Log zoom config
    // console.log('FloorPlanViewer: Zoom config loaded:', {
    //   STEP_PERCENTAGE: ViewerConfig.ZOOM.STEP_PERCENTAGE,
    //   MIN_SCALE: ViewerConfig.ZOOM.MIN_SCALE,
    //   MAX_SCALE: ViewerConfig.ZOOM.MAX_SCALE
    // });

    this.init();

    // Setup FloorContainerHandler context sau khi init() đã tạo groups và mainLayer
    this.floorContainerHandler = FloorContainerHandler.getInstance();
    if (this.mainLayer && this.floorPlanGroup) {
      this.floorContainerHandler.setRenderingContext(
        this.eventBus,
        this.scale,
        this.floorPlanGroup,
        this.mainLayer
      );
    }

    // Setup event listener cho toggle-room-color-selection ngay trong constructor
    // để đảm bảo listener được setup sớm, trước khi user click button
    const toggleHandler = () => {
      console.log(
        '[FloorPlanViewer] Received toggle-room-color-selection event (from constructor)'
      );
      try {
        this.toggleRoomColorSelection();
      } catch (error) {
        console.error(
          '[FloorPlanViewer] Error in toggleRoomColorSelection:',
          error
        );
      }
    };
    this.eventBus.on('toggle-room-color-selection', toggleHandler);
    const listenerCount = this.eventBus.getListenerCount(
      'toggle-room-color-selection'
    );
    console.log(
      '[FloorPlanViewer] Event listener for toggle-room-color-selection registered in constructor. Listener count:',
      listenerCount
    );
    console.log('[FloorPlanViewer] EventBus instance:', this.eventBus);

    // Setup event listener cho room-ctrl-click ngay trong constructor
    // để Ctrl + click luôn hoạt động, không phụ thuộc vào room color selection mode
    this.eventBus.on('room-ctrl-click', this.handleRoomCtrlClick);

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

    // Create compass overlay layer (always on top-right of viewport)
    // CompassHelper internally creates its own Konva.Layer and keeps it pinned to viewport.
    this.compassHelper = new CompassHelper(this.stage);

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
      facility: new Konva.Group({ name: 'facilityGroup' }), // Group chung cho door (fitting) và stair
      dimension: new Konva.Group({ name: 'dimensionGroup' }),
      AIDetect: new Konva.Group({ name: 'AIDetectGroup' }),
      areaScan: new Konva.Group({ name: 'areaScanGroup', listening: false }),

      // Add by Long
      shapes: new Konva.Group({ name: 'shapesGroup' }),
      // End add
    };

    // Add all sub-groups to the main floor plan group
    this.floorPlanGroup.add(this.groups.areaScan);
    this.floorPlanGroup.add(this.groups.rooms);
    this.floorPlanGroup.add(this.groups.walls);
    this.floorPlanGroup.add(this.groups.doors);
    this.floorPlanGroup.add(this.groups.windows);
    this.floorPlanGroup.add(this.groups.openings);
    this.floorPlanGroup.add(this.groups.furniture);
    this.floorPlanGroup.add(this.groups.facility); // Group chung cho door (fitting) và stair
    this.aiDetectGroup.add(this.groups.AIDetect);
    // Add by Long
    this.floorPlanGroup.add(this.groups.shapes);
    // End add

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
    // Add by Long
    this.groups.shapes = new Konva.Group({
      name: 'shapesGroup',
      listening: true,
    });
    this.floorPlanGroup.add(this.groups.shapes);
    // End add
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

          // Keep compass pinned to top-right after resize
          this.compassHelper?.setPosition();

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
    // Add by Long
    this.data = newData;

    Object.values(this.groups).forEach((group) => {
      group.destroyChildren();
    });

    // Reset renderers if they were initialized
    this.wallRenderer = null;
    this.windowRenderer = null;
    this.openingRenderer = null;
    this.furnitureRenderer = null;
    this.roomRenderer = null;
    // Add by Long
    this.shapeRenderer = null; // Reset shape renderer
    // End add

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
        this.shapeRenderer?.clearSelection();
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

    // SỬA: Khi isUpdate = true (add furniture), không render lại rooms để giữ nguyên rotation/transform
    // Chỉ update furniture renderer
    if (isUpdate) {
      console.log(
        '[FLOORPLAN VIEWER] isUpdate = true, skipping room render to preserve rotation/transform'
      );

      // Chỉ update furniture renderer
      const furnitureToRender: FurnitureData[] = this.data.furniture || [];
      if (furnitureToRender.length > 0 || this.furnitureRenderer) {
        this.furnitureRenderer?.updateFurniture(furnitureToRender);
        this.furnitureRenderer?.drawAll();
      }

      // Update shape renderer nếu có (chỉ cần drawAll, không cần update vì shapes không thay đổi khi add furniture)
      if (this.shapeRenderer) {
        this.shapeRenderer.drawAll();
      }

      return; // Không render lại rooms
    }

    // console.log('  Groups.rooms children before render:', this.groups.rooms.children.length)
    if (this.roomRenderer) {
      this.roomRenderer.destroy();
    }
    this.handleAlignmentFromFloors(this.data);

    // Render area scan nếu có data.
    if (this.areaRenderer && this.areaScanData) {
      this.areaRenderer.setData(this.areaScanData);
      // Calculate floor center to align area scan with floor
      const floorCenter = this.calculateFloorCenter();
      this.floorCenter = floorCenter;
      // Get room scan heading to align area scan direction
      const roomScanHeading = this.getRoomScanHeading();
      this.areaRenderer.renderAreas(floorCenter, roomScanHeading);
      this.groups.areaScan.moveToBottom();
    } else if (this.areaRenderer && !this.areaScanData) {
      // Clear area scan nếu bị set null
      this.groups.areaScan.destroyChildren();
    }
    // this.roomRenderer = new RoomRenderer(
    //   this.data.rooms,
    //   this.groups.rooms,
    //   this.eventBus,
    //   this.scale,
    //   this.floorPlan || undefined
    // );
    // this.roomRenderer.drawAll();

    // Sync snap state sau khi tạo RoomRenderer mới
    // Emit event để Header component emit lại current snap state
    // Sử dụng setTimeout để đảm bảo RoomRenderer đã lắng nghe event
    setTimeout(() => {
      this.eventBus.emit('sync-snap-state');
    }, 0);

    // Setup RoomHandler context (flow mới) - chỉ setup một lần khi render
    if (this.floorPlan) {
      const roomEntities = this.floorPlan.getRoomEntities();
      if (roomEntities.length > 0) {
        const roomHandler = RoomHandler.getInstance();
        roomHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.rooms,
          this.mainLayer!
        );
        // Clear old containers (chỉ clear Konva containers, không clear entities collection)
        // Điều này đảm bảo RoomEntity giữ nguyên attributes, transform, và referenceOriginTransform
        roomHandler.clear();

        const handlerEntities = (roomHandler as any)
          .entities as EntityCollection<RoomEntity>;

        roomEntities.forEach((roomEntity) => {
          const existingEntity = handlerEntities?.getByIdentifier(
            roomEntity.identifier
          );
          if (!existingEntity) {
            roomHandler.addEntity(roomEntity);
          } else {
            if (existingEntity !== roomEntity) {
              if (roomEntity.attributes) {
                existingEntity.attributes = { ...roomEntity.attributes };
              }
              if (roomEntity.transform) {
                existingEntity.transform = roomEntity.transform.clone();
              }
            }
          }
        });

        roomHandler.renderAll();
      }

      // Render FloorContainer (context đã được setup trong constructor)
      // Entities đã được add vào floorContainerHandler trong FloorPlan.fromJson()
      // Dùng renderAll() để render tất cả entities trong handler
      this.floorContainerHandler.renderAll();
    }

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

    const furnitureToRender: FurnitureData[] = this.data.furniture || [];

    if (furnitureToRender.length > 0 || this.furnitureRenderer) {
      this.furnitureRenderer?.updateFurniture(furnitureToRender);
      this.furnitureRenderer?.drawAll();
    }
    // Add by Long
    if (!this.shapeRenderer) {
      this.shapeRenderer = new ShapeRenderer(
        this.floorPlan?.shapes || [],
        this.groups.shapes,
        this.eventBus,
        this.scale
      );
    }
    // End add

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
      console.log(
        'FloorPlanViewer: Loading walls từ data:',
        this.data.walls.length
      );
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
          console.error(
            `FloorPlanViewer: Lỗi khi load wall ${index} (${wall.id}):`,
            error
          );
        }
      });

      console.log(
        `FloorPlanViewer: Đã load ${successCount} walls thành công, ${errorCount} walls lỗi`
      );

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
        console.log(
          `FloorPlanViewer: Group walls có ${childrenCount} children sau khi load xong`
        );
      }

      // // Lấy dữ liệu từ walls và vẽ phòng thay vì vẽ tường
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
      } else if (
        this.wallRenderer &&
        this.wallRenderer.group &&
        this.wallRenderer.group.getLayer()
      ) {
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

      // Update shape data if needed
      if (this.floorPlan?.shapes) {
        this.shapeRenderer.updateData(this.floorPlan.shapes);
      }

      // Draw shapes
      this.shapeRenderer.drawAll();
    }

    // Enable room dragging if not currently drawing
    // if (this.currentRoomDrawMode === DrawMode.NONE) {
    //   this.roomRenderer.enableRoomDragging();
    // }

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

  /**
   * Calculate the center of the floor based on room entities or floor container.
   * This is used to align area scan data with the floor.
   */
  private calculateFloorCenter(): { x: number; y: number } {
    if (!this.floorPlan) {
      return { x: 0, y: 0 };
    }

    const roomEntities = this.floorPlan.getRoomEntities();
    if (roomEntities.length === 0) {
      return { x: 0, y: 0 };
    }

    // Calculate bounding box of all rooms
    let minX = Infinity,
      minY = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity;

    roomEntities.forEach((room) => {
      // Get world polygon from room
      let worldPolygon = MathUtils.applyTransform(room.polygon, room.transform);

      worldPolygon.forEach((p) => {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      });
    });

    if (minX === Infinity) {
      return { x: 0, y: 0 };
    }

    const center = {
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
    };

    return center;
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

    // Cleanup compass helper (removes its listeners + layer)
    this.compassHelper?.destroy();
    this.compassHelper = null;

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
        '[FLOOR PLAN VIEWER] furnitureRenderer.floorPlan:',
        (this.furnitureRenderer as any).floorPlan
      );
    }
    // End of Add 09/11/2025
    // Cập nhật FloorPlan cho RoomHandler (flow mới)
    const roomHandler = RoomHandler.getInstance();
    roomHandler.setFloorPlan(floorPlan);
  }

  /**
   * Get heading from room scan orientation data.
   * This is used to align area scan with room scan direction.
   * Lấy heading từ RoomEntity đầu tiên có heading (từ roomScanOrientations).
   * @returns heading in degrees or undefined if not available
   */
  private getRoomScanHeading(): number | undefined {
    // Ưu tiên 1: Lấy heading từ RoomEntity (đã được parse từ roomScanOrientations)
    if (this.floorPlan) {
      const roomEntities = this.floorPlan.getRoomEntities();
      for (const room of roomEntities) {
        if (room.heading !== null && room.heading !== undefined) {

          return room.heading;
        }
      }
    }

    // Fallback: Lấy từ raw data (nếu floorPlan chưa được khởi tạo)
    const orientations = (this.data?.floors?.[0] as any)?.roomScanOrientations;
    if (
      orientations &&
      Array.isArray(orientations) &&
      orientations.length > 0
    ) {
      const heading = orientations[0]?.orientation?.heading;
      if (typeof heading === 'number') {
        
        return heading;
      }
    }
    return undefined;
  }

  /**
   * Set area scan data (ground/floor polygons) để render bằng AreaRenderer.
   * Data này độc lập với FloorPlan.fromJson (rooms/walls).
   */
  public setAreaScanData(areaScanData: AreaScanData | null): void {
    this.areaScanData = areaScanData;
    if (!this.areaRenderer) {
      this.areaRenderer = new AreaRenderer(
        this.areaScanData,
        this.groups.areaScan
      );
    } else {
      this.areaRenderer.setData(this.areaScanData);
    }

    // Render ngay nếu đã có stage/group
    if (this.areaScanData) {
      // Calculate floor center to align area scan with floor
      const floorCenter = this.calculateFloorCenter();
      this.floorCenter = floorCenter;

      // Get room scan heading to align area scan direction
      const roomScanHeading = this.getRoomScanHeading();
      this.areaRenderer.renderAreas(floorCenter, roomScanHeading);
      this.groups.areaScan.moveToBottom();
      this.stage?.batchDraw();

      // Update compass to use heading from AreaRenderer/area scan
      this.updateCompass();
    } else {
      this.groups.areaScan.destroyChildren();
      this.stage?.batchDraw();
    }
  }
  private updateCompass(): void {
    if (!this.compassHelper) {
      return;
    }

    /**
     * IMPORTANT:
     * - ARKit `heading` là hướng Bắc (magnetic/compass) của thiết bị khi scan, KHÔNG phải hướng của AREA.
     * - Compass UI cần hiển thị “hướng của AREA so với north”, nên phải resolve bằng:
     *   areaYawDeg (từ points[0]->points[1]) và arkitNorthHeadingDeg.
     * - Không dùng camera yaw / transform matrix để đảm bảo deterministic + reload-safe.
     */

    // 1) Lấy ARKit north heading (deg). (Đang nằm trong areaScanData.orientation.heading / renderer getter)
    const arkitNorthHeadingDeg: number | null =
      this.areaRenderer?.getAreaScanHeading() ??
      (typeof this.areaScanData?.orientation?.heading === 'number'
        ? this.areaScanData?.orientation?.heading
        : null);

    // 2) Lấy points world-space của polygon (spec dùng points[0] -> points[1] làm cạnh tham chiếu).
    // Prefer largest ground, fallback room, fallback first area (deterministic theo data).
    const areas = this.areaScanData?.areas;
    let areaPoints: ArkitWorldPoint[] | null = null;
    if (areas && Array.isArray(areas) && areas.length > 0) {
      const groundAreas = areas.filter((a) => a?.areaType === 'ground');
      const pickLargestByArea = (list: typeof areas) =>
        list.reduce((best, cur) => {
          const ba = typeof best?.area === 'number' ? best.area : 0;
          const ca = typeof cur?.area === 'number' ? cur.area : 0;
          return ca > ba ? cur : best;
        }, list[0]);

      const chosen =
        (groundAreas.length > 0 ? pickLargestByArea(groundAreas) : null) ??
        areas.find((a) => a?.areaType === 'room') ??
        areas[0];

      if (
        chosen?.points &&
        Array.isArray(chosen.points) &&
        chosen.points.length >= 2
      ) {
        areaPoints = chosen.points as ArkitWorldPoint[];
      }
    }

    // 3) Resolve compass heading theo spec: normalize(areaYawDeg - arkitNorthHeadingDeg)
    let heading: number | null = null;
    if (areaPoints && arkitNorthHeadingDeg !== null) {
      heading = resolveCompassHeadingDeg(areaPoints, arkitNorthHeadingDeg);
    }
    // Fallback: nếu không có area heading thì lấy heading từ room scan (nếu có)
    if (heading === null) {
      const roomHeading = this.getRoomScanHeading();
      heading = typeof roomHeading === 'number' ? roomHeading : null;
    }

    if (heading !== null) {
      this.compassHelper.setHeading(heading);
    } 
  }

  /**
   * Enable room drawing mode
   */
  public enableRoomDrawing(
    mode: DrawMode = DrawMode.DRAG,
    roomItem?: RoomItem
  ): void {
    if (!roomItem) return;
    // Truyền roomItem trực tiếp (function sẽ tự xử lý cả roomItem và roomType)
    // const roomType = TypeUtils.convertItemToType(roomItem); // Không cần convert nữa

    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error('Cannot initialize room drawing: stage/layers not ready');
      return;
    }

    // Disable room color selection when enabling room drawing
    this.disableRoomColorSelection();
    // Emit state change để update UI button (chuyển sang màu xám - OFF)
    this.eventBus.emit('room-color-selection-state-changed', {
      enabled: false, // Disable chế độ con trỏ chuột bình thường (chuyển sang chế độ vẽ)
    });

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
        // DragDrawingHelper wraps payload in { element: ..., elementType: ... }
        // So we need to extract the actual payload from payload.element
        const actualPayload = payload.element || payload;
        this.handleRoomDrawn(actualPayload);
      });
    }

    // Store room type (có thể giữ để backward compatibility)
    const roomType = TypeUtils.convertItemToType(roomItem);
    this.selectedRoomType = roomType;

    // Disable room color selection khi bắt đầu vẽ phòng
    this.disableRoomColorSelection();
    // Restore màu phòng về ban đầu khi bắt đầu vẽ phòng
    this.restoreSelectedRoomsOriginalColors();
    // Không emit state change - để button giữ nguyên trạng thái (user phải tự toggle)

    // Disable the other mode first
    if (mode === DrawMode.DRAG) {
      this.pointHelper?.disable();
      // Truyền roomItem (function sẽ tự tạo cả roomEntity và rawRoomData)
      this.dragHelper.enable(createDragRoomConfig(roomItem));
    } else if (mode === DrawMode.POINT) {
      this.dragHelper?.disable();
      // Truyền roomItem (function sẽ tự tạo cả roomEntity và rawRoomData)
      this.pointHelper.enable(createPointRoomConfig(roomItem));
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

    // Không tự động enable selection mode khi tắt vẽ phòng
    // User phải tự toggle button để bật/tắt (giống như Snap button)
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
   * Enable facility drawing mode
   */
  public enableFacilityDrawing(facilityItem: FacilityItem): void {
    if (!facilityItem) return;
    console.log(
      '[FACILITY] FloorPlanViewer: Enable Facility drawing mode',
      facilityItem
    );

    // Lưu dữ liệu rotation của tất cả furniture trước khi thực hiện thao tác mới
    if (this.furnitureRenderer) {
      this.furnitureRenderer.saveAllRotations();
    }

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

    // Tạo config từ facilityItem (không cần convert sang facilityType nữa)
    const cfg = createFacilityConfig(facilityItem);
    const placeableCfg: PlaceableConfig = {
      category: cfg.category,
      name: cfg.name,
      width: cfg.width,
      height: cfg.height,
      eventName: 'facility-created',
      createDataCallback: cfg.createDataCallback,
      centerPreview: true,
    };

    // Tạo preview group trực tiếp từ createGroup (không tạo entity)
    // Entity chỉ tạo khi user click (có position thật)
    // Lưu ý: scale = undefined để PlaceableDrawingHelper tự xử lý position
    const previewGroup = createGroup({
      id: facilityItem.id,
      identifier: String(facilityItem.id) || '',
      category: facilityItem.category,
      x: 0,
      y: 0,
      imagePath: facilityItem.file_url || '',
      scale: undefined, // Không set scale cho preview, để PlaceableDrawingHelper tự xử lý
      width: cfg.width,
      height: cfg.height,
      listening: false,
      draggable: false,
    });
    console.log('[FACILITY] FloorPlanViewer: previewGroup', previewGroup);
    this.placeableHelper.enable(placeableCfg, previewGroup);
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

  /**
   * Enable structure (wall) drawing mode
   * Similar to enableRoomDrawing, uses drag and point modes
   */
  public enableStructureDrawing(
    mode: DrawMode = DrawMode.DRAG,
    structureItem?: StructureItem
  ): void {
    if (!structureItem) return;
    const structureType = TypeUtils.convertItemToType(structureItem);
    console.log(
      '[STRUCTURE] FloorPlanViewer: Enable Structure drawing mode',
      structureItem
    );

    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error(
        'Cannot initialize structure drawing: stage/layers not ready'
      );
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

    // Listen for structure drawn events (only once)
    if (!this.eventBus.getListenerCount('structure-drawn')) {
      this.eventBus.on('structure-drawn', (payload: any) => {
        this.handleStructureDrawn(payload.element);
      });
    }

    // Store structure type
    this.selectedStructureType = structureType;

    // Disable the other mode first
    if (mode === DrawMode.DRAG) {
      this.pointHelper?.disable();
      this.dragHelper.enable(createDragStructureConfig(structureType));
    } else if (mode === DrawMode.POINT) {
      this.dragHelper?.disable();
      this.pointHelper.enable(createPointStructureConfig(structureType));
    }

    this.currentStructureDrawMode = mode;

    // Disable stage dragging and room dragging when drawing
    if (this.stage) {
      this.stage.draggable(false);
    }

    // Disable room dragging
    this.roomRenderer?.disableRoomDragging();
  }

  /**
   * Disable structure (wall) drawing mode
   */
  public disableStructureDrawing(): void {
    this.currentStructureDrawMode = DrawMode.NONE;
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

  // Add by Long
  public getShapeRenderer(): ShapeRenderer | null {
    return this.shapeRenderer;
  }
  // End add

  /**
   * Handle room drawn event
   */
  private handleRoomDrawn(payload: CreatedRoomPayload): void {
    // Log một lần duy nhất với thông tin cần thiết
    console.log('[FLOORPLANVIEWER] handleRoomDrawn:', {
      mode: payload.mode,
      hasRoomEntity: !!payload.roomEntity,
      hasRawRoomData: !!payload.rawRoomData,
      roomEntityIdentifier: payload.roomEntity?.identifier,
      roomEntityName: payload.roomEntity?.name,
    });

    // Đảm bảo payload có roomEntity hoặc rawRoomData trước khi emit
    if (!payload.roomEntity && !payload.rawRoomData) {
      console.error(
        '[FLOORPLANVIEWER] ERROR: Payload missing both roomEntity and rawRoomData!'
      );
      return;
    }

    this.eventBus.emit('room-created', payload);
  }

  /**
   * Handle structure (wall) drawn event
   */
  private handleStructureDrawn(payload: any): void {
    console.log('[STRUCTURE] FloorPlanViewer: Handle structure drawn', payload);
    this.eventBus.emit('structure-created', payload);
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
    type: 'room' | 'door' | 'stair' | 'shape' | null;
    // type: 'room' | 'door' | 'stair' | null;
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
            (o) => o.identifier === this.selectedElementId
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

      console.log('[FLOORPLAN] Flattened data after deletion:', {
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

  // Add by Long
  // Thêm method enableShapeDrawing
  enableShapeDrawing(shapeType: ShapeType | null): void {
    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error('Cannot initialize shape drawing: stage/layers not ready');
      return;
    }

    console.log('[enableShapeDrawing] Enable shape drawing', shapeType);

    if (!shapeType) {
      console.log('[enableShapeDrawing] Disable shape drawing');
      // Disable shape drawing và restore các settings
      this.shapeHelper?.disable();

      if (this.shapeRenderer) {
        this.shapeRenderer.setShapesListening(true);
      }

      // Re-enable stage dragging
      if (this.stage) {
        this.stage.draggable(true);
      }

      // Re-enable room dragging
      this.roomRenderer?.enableRoomDragging();

      // Clear selection
      this.selectedElementType = null;

      return;
    }

    // Disable other drawing modes (chỉ khi enable shape drawing)
    this.disableRoomDrawing();
    // this.disableEquipmentDrawing();
    this.roomRenderer?.disableRoomDragging();

    // Lazy initialize shape helper
    if (!this.shapeHelper) {
      this.shapeHelper = new ShapeDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );
    }

    // Disable listening cho shapes khi đang ở chế độ vẽ
    if (this.shapeRenderer) {
      this.shapeRenderer.setShapesListening(false);
    }

    // Listen for shape drawn events
    if (!this.eventBus.getListenerCount('shape-drawn')) {
      this.eventBus.on('shape-drawn', (payload: any) => {
        this.handleShapeDrawn(payload.shapeData);
      });
    }

    // Configure and enable shape drawing
    const config = {
      type: shapeType,
      stroke: '#1976d2',
      strokeWidth: 0.05,
      fill: 'transparent',
    };

    this.shapeHelper.enable(config);
    this.selectedElementType = 'shape';

    // Disable stage dragging when drawing
    this.stage.draggable(false);
  }

  // Thêm handleShapeDrawn method
  private handleShapeDrawn(shapeData: ShapeData): void {
    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    // Add shape to floor plan data
    if (!this.floorPlan.shapes) {
      this.floorPlan.shapes = [];
    }
    this.floorPlan.shapes.push(shapeData);

    // Emit event for React component
    this.eventBus.emit('shape-created', {
      shapeData: convertShapeDataToJson(shapeData),
      floorPlan: this.floorPlan,
    });

    // Re-render với isUpdate=true để không gọi fitToScreen
    this.render(true);

    // Hoặc chỉ update shape renderer thay vì render toàn bộ
    if (this.shapeRenderer) {
      this.shapeRenderer.updateData(this.floorPlan.shapes);
      this.shapeRenderer.drawAll();
    }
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

    // Listen for room color selection toggle (đã được setup trong constructor, nhưng setup lại để đảm bảo)
    // Kiểm tra xem listener đã được setup chưa để tránh duplicate
    const listenerCount = this.eventBus.getListenerCount(
      'toggle-room-color-selection'
    );
    console.log(
      '[FloorPlanViewer] setupSelectionListeners: toggle-room-color-selection listener count:',
      listenerCount
    );
    if (listenerCount === 0) {
      this.eventBus.on('toggle-room-color-selection', () => {
        console.log(
          '[FloorPlanViewer] Received toggle-room-color-selection event (from setupSelectionListeners)'
        );
        try {
          this.toggleRoomColorSelection();
        } catch (error) {
          console.error(
            '[FloorPlanViewer] Error in toggleRoomColorSelection:',
            error
          );
        }
      });
    }

    // Không tự động enable selection mode khi mount (mặc định tắt, giống như Snap button)

    // Clear preview và restore màu phòng khi có thao tác khác (click room, drag room, vẽ phòng, etc.)
    this.eventBus.on('room-clicked', (payload?: any) => {
      console.log('[FloorPlanViewer] Room clicked event received', payload);
      // Restore màu phòng về ban đầu khi click vào bất kỳ phòng nào (kể cả phòng khác)
      console.log(
        '[FloorPlanViewer] Restoring room colors on click (any room)'
      );
      this.restoreSelectedRoomsOriginalColors();
      // Clear preview rect nếu đang trong quá trình selection
      if (
        this.roomColorSelectionHelper &&
        (this.roomColorSelectionHelper as any)._isEnabled
      ) {
        console.log(
          '[FloorPlanViewer] Room clicked - clearing selection preview'
        );
        this.roomColorSelectionHelper.clearPreviewPublic();
      }
    });

    // Cũng listen cho room-selection-changed để restore màu khi selection thay đổi
    this.eventBus.on('room-selection-changed', (selectedRoomIds: string[]) => {
      console.log('[FloorPlanViewer] Room selection changed', selectedRoomIds);
      // Khi selection thay đổi (click vào phòng khác), restore màu của các phòng đã được chọn trước đó
      console.log(
        '[FloorPlanViewer] Restoring room colors on selection change'
      );
      this.restoreSelectedRoomsOriginalColors();
    });

    // Clear preview và restore màu phòng khi drag room
    this.eventBus.on('rooms-dragged', () => {
      if (
        this.roomColorSelectionHelper &&
        (this.roomColorSelectionHelper as any)._isEnabled
      ) {
        console.log(
          '[FloorPlanViewer] Room dragged - clearing selection preview'
        );
        this.roomColorSelectionHelper.clearPreviewPublic();
      }
      // Restore màu phòng về ban đầu
      this.restoreSelectedRoomsOriginalColors();
    });
  }

  // ========== HELPER METHODS (cho RoomHandler) ==========

  /**
   * Get rooms group (Konva.Group) - dùng cho RoomHandler
   */
  getRoomsGroup(): Konva.Group {
    return this.groups.rooms;
  }

  /**
   * Get furniture group (Konva.Group) - dùng cho StairHandler, EquipmentHandler
   */
  getFurnitureGroup(): Konva.Group {
    return this.groups.furniture;
  }

  /**
   * Get facility group (Konva.Group) - dùng chung cho FittingHandler (door) và StairHandler
   */
  getFacilityGroup(): Konva.Group {
    return this.groups.facility;
  }

  /**
   * Get openings group (Konva.Group) - dùng cho FittingHandler
   */
  getOpeningsGroup(): Konva.Group {
    return this.groups.openings;
  }

  /**
   * Get RoomRenderer instance
   */
  getRoomRenderer(): RoomRenderer | null {
    return this.roomRenderer;
  }

  /**
   * Get main layer (Konva.Layer) - dùng cho RoomHandler
   */
  getMainLayer(): Konva.Layer {
    if (!this.mainLayer) {
      throw new Error('Main layer not initialized');
    }
    return this.mainLayer;
  }

  /**
   * Get current scale - dùng cho RoomHandler
   */
  getScale(): number {
    return this.scale;
  }

  /**
   * Enable/disable chế độ chọn cụm phòng
   */
  public enableRoomClusterMode(enabled: boolean): void {
    this.roomRenderer?.enableRoomClusterMode(enabled);
    // Cũng enable cho RoomHandler (flow mới)
    const roomHandler = RoomHandler.getInstance();
    roomHandler.enableRoomClusterMode(enabled);
  }

  /**
   * Clear selection của cụm phòng
   */
  public clearRoomClusterSelection(): void {
    this.roomRenderer?.clearRoomClusterSelection();
    // Cũng clear cho RoomHandler (flow mới)
    const roomHandler = RoomHandler.getInstance();
    roomHandler.clearRoomClusterSelection();
  }
  public setRoomOpacity(group: Konva.Group, opacity: number): void {
    group.opacity(opacity);
  }
  public setRoomDraggable(group: Konva.Group, isDraggable: boolean): void {
    group.draggable(isDraggable);
  }
  /**
   * Tạo merged room từ các room đã chọn trong cluster mode
   */
  public createMergedRoom(): RoomEntity | null {
    const roomHandler = RoomHandler.getInstance();
    return roomHandler.createMergedRoom();
  }

  /**
   * Enable room color selection helper (khi user bật button)
   */
  private enableRoomColorSelection(): void {
    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      return;
    }

    // Disable stage dragging khi bật selection mode (để có thể kéo tạo khung selection)
    if (this.stage) {
      this.stage.draggable(false);
    }

    // Lazy initialize helper
    if (!this.roomColorSelectionHelper) {
      this.roomColorSelectionHelper = new RoomColorSelectionHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );

      // Listen for selection complete event
      this.eventBus.on(
        'room-color-selection-complete',
        this.handleRoomColorSelectionComplete
      );

      // Listen for element clicked event (khi click vào room trong selection mode)
      this.eventBus.on('room-color-selection-element-clicked', () => {
        console.log(
          '[FloorPlanViewer] Element clicked in selection mode, restoring colors'
        );
        this.restoreSelectedRoomsOriginalColors();
      });
    }

    this.roomColorSelectionHelper.enable();
  }

  /**
   * Disable room color selection helper (khi ở chế độ vẽ phòng hoặc tắt selection mode)
   */
  private disableRoomColorSelection(): void {
    // Clear selected rooms for merge khi tắt selection mode
    this.selectedRoomsForMerge.clear();
    console.log('[FloorPlanViewer] disableRoomColorSelection called');
    if (this.roomColorSelectionHelper) {
      this.roomColorSelectionHelper.disable();
      console.log(
        '[FloorPlanViewer] After disable, helper state:',
        (this.roomColorSelectionHelper as any)._isEnabled
      );
    }

    // Enable stage dragging khi disable selection mode (để lưới có thể di chuyển)
    // Chỉ enable nếu không đang ở chế độ vẽ phòng
    if (this.currentRoomDrawMode === DrawMode.NONE && this.stage) {
      this.stage.draggable(true);
    }
  }

  // Bỏ setupDragToEnableSelection và removeDragToEnableSelection - không cần nữa vì user phải tự toggle button

  /**
   * Toggle room color selection mode (public method để gọi từ bên ngoài)
   * Chỉ đơn giản toggle ON/OFF - giống như Snap button
   */
  public toggleRoomColorSelection(): void {
    console.log('[FloorPlanViewer] toggleRoomColorSelection called');

    // Đảm bảo helper được khởi tạo
    if (!this.roomColorSelectionHelper) {
      if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
        console.warn('[FloorPlanViewer] Cannot toggle: stage/layers not ready');
        return;
      }
      console.log('[FloorPlanViewer] Initializing roomColorSelectionHelper');
      this.roomColorSelectionHelper = new RoomColorSelectionHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );
      // Listen for selection complete event
      this.eventBus.on(
        'room-color-selection-complete',
        this.handleRoomColorSelectionComplete
      );

      // Listen for element clicked event (khi click vào room trong selection mode)
      this.eventBus.on('room-color-selection-element-clicked', () => {
        console.log(
          '[FloorPlanViewer] Element clicked in selection mode, restoring colors'
        );
        this.restoreSelectedRoomsOriginalColors();
      });
    }

    // Kiểm tra trạng thái hiện tại
    const isEnabled =
      (this.roomColorSelectionHelper as any)?._isEnabled || false;
    console.log('[FloorPlanViewer] Current state:', isEnabled ? 'ON' : 'OFF');

    // Toggle: nếu đang bật thì tắt, nếu đang tắt thì bật
    if (isEnabled) {
      // Tắt
      console.log('[FloorPlanViewer] Disabling selection mode');
      this.disableRoomColorSelection();
      this.eventBus.emit('room-color-selection-state-changed', {
        enabled: false,
      });
      // Clear flag trong EventBus để RoomHandler biết selection mode đã tắt
      (this.eventBus as any)._selectionModeEnabled = false;
    } else {
      // Bật
      console.log('[FloorPlanViewer] Enabling selection mode');
      this.enableRoomColorSelection();
      this.eventBus.emit('room-color-selection-state-changed', {
        enabled: true,
      });
      // Set flag trong EventBus để RoomHandler biết selection mode đang bật
      (this.eventBus as any)._selectionModeEnabled = true;
    }
  }

  /**
   * Check if room color selection is enabled
   */
  public isRoomColorSelectionEnabled(): boolean {
    if (!this.roomColorSelectionHelper) return false;
    // Access through getter
    return (this.roomColorSelectionHelper as any)._isEnabled || false;
  }

  /**
   * Handle room color selection complete - thay đổi màu các phòng nằm trong selection box
   */
  private handleRoomColorSelectionComplete = (payload: {
    selectionBox: { x: number; y: number; width: number; height: number };
    timestamp: number;
  }) => {
    if (!this.floorPlan) {
      console.warn('[RoomColorSelection] FloorPlan not available');
      return;
    }

    const { selectionBox } = payload;
    const roomEntities = this.floorPlan.getRoomEntities();

    // Màu cyan nhạt như trong hình (light cyan)
    const newColor = '#b3e5fc'; // Light cyan

    // Tìm các phòng nằm trong selection box
    const selectedRooms: RoomEntity[] = [];

    for (const room of roomEntities) {
      // Kiểm tra xem center của room có nằm trong selection box không
      // Lấy world polygon từ room group nếu có, hoặc tính từ polygon và transform
      let worldPolygon: Point[] = [];

      if (room.group) {
        // Nếu có group, lấy polygon từ Konva shape
        // RoomRenderer sử dụng 'room-shape' (dấu gạch ngang) làm name
        const roomShape = room.group.findOne('.room-shape') as Konva.Line;
        if (roomShape) {
          const points = roomShape.points();
          // Convert flat array to Point[]
          for (let i = 0; i < points.length; i += 2) {
            const worldPos = room.group.getAbsolutePosition();
            const localPoint = { x: points[i], y: points[i + 1] };
            // Apply group transform
            const angle = (room.group.rotation() * Math.PI) / 180;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const rotatedX = localPoint.x * cos - localPoint.y * sin;
            const rotatedY = localPoint.x * sin + localPoint.y * cos;
            worldPolygon.push({
              x: worldPos.x + rotatedX * room.group.scaleX(),
              y: worldPos.y + rotatedY * room.group.scaleY(),
            });
          }
        }
      }

      // Fallback: tính từ polygon và transform
      if (worldPolygon.length === 0 && room.polygon.length > 0) {
        worldPolygon = MathUtils.applyTransform(room.polygon, room.transform);
      }

      if (worldPolygon.length === 0) continue;

      // Tính center từ world polygon
      let minX = Infinity,
        minY = Infinity;
      let maxX = -Infinity,
        maxY = -Infinity;

      worldPolygon.forEach((p: Point) => {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      });

      const worldCenter = {
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
      };

      // Check if center is inside selection box
      const isInside =
        worldCenter.x >= selectionBox.x &&
        worldCenter.x <= selectionBox.x + selectionBox.width &&
        worldCenter.y >= selectionBox.y &&
        worldCenter.y <= selectionBox.y + selectionBox.height;

      if (isInside) {
        selectedRooms.push(room);
      }
    }

    // Thay đổi màu của các phòng được chọn
    if (selectedRooms.length > 0) {
      console.log(
        `[RoomColorSelection] Changing color of ${selectedRooms.length} rooms to ${newColor}`
      );

      // Clear selection cũ và cập nhật với selection mới
      // Mỗi lần kéo chọn mới sẽ thay thế selection cũ
      this.selectedRoomsForMerge.clear();

      selectedRooms.forEach((room) => {
        // Lưu identifier vào Set để có thể merge sau
        this.selectedRoomsForMerge.add(room.identifier);

        // Lưu màu ban đầu nếu chưa có (chỉ lưu khi chưa có trong map)
        if (!this.selectedRoomsOriginalColors.has(room.identifier)) {
          // Lấy màu hiện tại (trước khi đổi sang màu cyan)
          const currentColor = room.backgroundColor || '#e0f7fa'; // Màu mặc định nếu không có
          // Chỉ lưu nếu màu hiện tại không phải là màu selection (cyan)
          if (currentColor !== '#b3e5fc') {
            this.selectedRoomsOriginalColors.set(room.identifier, currentColor);
            console.log(
              `[RoomColorSelection] Saved original color for room ${room.identifier}: ${currentColor}`
            );
          } else {
            // Nếu đã là màu cyan, sử dụng màu mặc định
            this.selectedRoomsOriginalColors.set(room.identifier, '#e0f7fa');
          }
        }

        room.backgroundColor = newColor;

        // Update visual nếu room đã được render
        if (room.group) {
          // RoomRenderer sử dụng 'room-shape' (dấu gạch ngang) làm name
          const roomShape = room.group.findOne('.room-shape') as Konva.Line;
          if (roomShape) {
            roomShape.fill(newColor);
            room.group.getLayer()?.batchDraw();
          } else {
            // Nếu không tìm thấy bằng class name, thử tìm bằng name
            const shapeByName = room.group.findOne('Line');
            if (shapeByName && shapeByName.name() === 'room-shape') {
              (shapeByName as Konva.Line).fill(newColor);
              room.group.getLayer()?.batchDraw();
            }
          }
        }
      });

      // Re-render rooms để đảm bảo màu được cập nhật
      const roomHandler = RoomHandler.getInstance();
      selectedRooms.forEach((room) => {
        roomHandler.render(room);
      });

      // Emit event để notify
      this.eventBus.emit('rooms-color-changed', {
        roomIds: selectedRooms.map((r) => r.identifier),
        color: newColor,
        timestamp: Date.now(),
      });

      console.log(
        `[RoomColorSelection] Selected rooms for merge (after selection):`,
        Array.from(this.selectedRoomsForMerge)
      );
    } else {
      // Chỉ log warning nếu selection box có kích thước hợp lệ (không phải từ Ctrl + click)
      const { selectionBox } = payload;
      if (selectionBox.width > 0 && selectionBox.height > 0) {
        console.log('[RoomColorSelection] No rooms found in selection box');
      }
      // Nếu không có phòng nào được chọn, clear selection
      this.selectedRoomsForMerge.clear();
    }
  };

  /**
   * Handle Ctrl + click để toggle room vào/ra khỏi selectedRoomsForMerge
   */
  private handleRoomCtrlClick = (payload: {
    roomId: string;
    roomData: any;
  }) => {
    if (!this.floorPlan) {
      console.warn('[RoomCtrlClick] FloorPlan not available');
      return;
    }

    const { roomId } = payload;
    const roomEntities = this.floorPlan.getRoomEntities();
    const room = roomEntities.find((r) => r.identifier === roomId);

    if (!room) {
      console.warn('[RoomCtrlClick] Room not found:', roomId);
      return;
    }

    // Màu cyan nhạt khi được chọn
    const selectedColor = '#b3e5fc'; // Light cyan

    // Toggle: nếu đã được chọn thì bỏ chọn, nếu chưa thì thêm vào
    if (this.selectedRoomsForMerge.has(roomId)) {
      // Bỏ chọn: xóa khỏi Set và restore màu ban đầu
      this.selectedRoomsForMerge.delete(roomId);

      // Restore màu ban đầu
      const originalColor =
        this.selectedRoomsOriginalColors.get(roomId) || '#e0f7fa';
      room.backgroundColor = originalColor;
      this.selectedRoomsOriginalColors.delete(roomId);

      console.log(
        `[RoomCtrlClick] Deselected room ${roomId}, restored color: ${originalColor}`
      );
    } else {
      // Thêm vào selection: thêm vào Set và đổi màu
      this.selectedRoomsForMerge.add(roomId);

      // Lưu màu ban đầu nếu chưa có
      if (!this.selectedRoomsOriginalColors.has(roomId)) {
        const currentColor = room.backgroundColor || '#e0f7fa';
        if (currentColor !== selectedColor) {
          this.selectedRoomsOriginalColors.set(roomId, currentColor);
        } else {
          this.selectedRoomsOriginalColors.set(roomId, '#e0f7fa');
        }
      }

      // Đổi màu sang cyan
      room.backgroundColor = selectedColor;

      console.log(
        `[RoomCtrlClick] Selected room ${roomId}, changed color to: ${selectedColor}`
      );
    }

    // Update visual
    if (room.group) {
      const roomShape = room.group.findOne('.room-shape') as Konva.Line;
      if (roomShape) {
        roomShape.fill(room.backgroundColor);
        room.group.getLayer()?.batchDraw();
      } else {
        const shapeByName = room.group.findOne('Line');
        if (shapeByName && shapeByName.name() === 'room-shape') {
          (shapeByName as Konva.Line).fill(room.backgroundColor);
          room.group.getLayer()?.batchDraw();
        }
      }
    }

    // Re-render room để đảm bảo màu được cập nhật
    const roomHandler = RoomHandler.getInstance();
    roomHandler.render(room);

    // Emit event để notify
    this.eventBus.emit('rooms-color-changed', {
      roomIds: Array.from(this.selectedRoomsForMerge),
      color: selectedColor,
      timestamp: Date.now(),
    });

    console.log(
      `[RoomCtrlClick] Selected rooms for merge:`,
      Array.from(this.selectedRoomsForMerge)
    );
  };

  /**
   * Lấy danh sách các phòng đã được chọn để merge
   */
  public getSelectedRoomsForMerge(): string[] {
    return Array.from(this.selectedRoomsForMerge);
  }

  /**
   * Xóa danh sách các phòng đã được chọn
   */
  public clearSelectedRoomsForMerge(): void {
    this.selectedRoomsForMerge.clear();
  }

  /**
   * Restore màu ban đầu của các phòng đã chọn
   */

  /**
   * Merge các phòng đã được chọn
   */
  public mergeSelectedRooms(): RoomEntity | null {
    const selectedRoomIds = Array.from(this.selectedRoomsForMerge);
    if (selectedRoomIds.length < 2) {
      console.warn(
        '[FloorPlanViewer] Cannot merge: need at least 2 rooms selected'
      );
      // Emit event để hiển thị thông báo
      this.eventBus.emit('room-merge-failed', {
        reason: 'not_enough_rooms',
        message: 'Cần chọn ít nhất 2 phòng để merge',
        timestamp: Date.now(),
      });
      return null;
    }

    if (selectedRoomIds.length > 2) {
      console.warn(
        '[FloorPlanViewer] Cannot merge: only 2 rooms allowed for merge'
      );
      // Emit event để hiển thị thông báo
      this.eventBus.emit('room-merge-failed', {
        reason: 'too_many_rooms',
        message: 'Chỉ được chọn 2 phòng để merge',
        timestamp: Date.now(),
      });
      return null;
    }

    console.log('[FloorPlanViewer] Merging selected rooms:', selectedRoomIds);

    // Lấy RoomHandler và set selected rooms
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler.isContextReady()) {
      console.error('[FloorPlanViewer] RoomHandler context not ready');
      return null;
    }

    // Set selected rooms trong RoomHandler để merge
    // Cần tìm cách set selected rooms trong RoomHandler
    // Có thể cần thêm method trong RoomHandler để set selected rooms từ identifiers
    const currentFloorPlan = this.floorPlan;
    if (!currentFloorPlan) {
      console.error('[FloorPlanViewer] FloorPlan not available');
      return null;
    }

    // Tạm thời bật room cluster mode để sử dụng logic merge từ cluster mode
    const wasClusterModeEnabled = roomHandler.isRoomClusterModeEnabled();
    if (!wasClusterModeEnabled) {
      roomHandler.enableRoomClusterMode(true);
    }

    // Set selected rooms trong RoomHandler từ identifiers
    roomHandler.setSelectedRoomsFromIdentifiers(selectedRoomIds);

    // Gọi createMergedRoom để merge các phòng đã chọn (sử dụng logic từ cluster mode)
    const mergedRoom = roomHandler.createMergedRoom();

    // Restore cluster mode state
    if (!wasClusterModeEnabled) {
      roomHandler.enableRoomClusterMode(false);
    }

    if (mergedRoom) {
      // Clear selection sau khi merge thành công
      // Lưu ý: mergedRoom là phòng mới, không restore màu của nó
      // Chỉ restore màu của các phòng cũ đã bị merge (nếu còn tồn tại)
      const mergedRoomId = mergedRoom.identifier;

      // Restore màu của các phòng cũ (loại trừ mergedRoom)
      this.restoreSelectedRoomsOriginalColors(mergedRoomId);

      // Clear selection
      this.clearSelectedRoomsForMerge();

      console.log(
        '[FloorPlanViewer] Rooms merged successfully, merged room ID:',
        mergedRoomId
      );
    }

    return mergedRoom;
  }

  private restoreSelectedRoomsOriginalColors(excludeRoomId?: string): void {
    if (this.selectedRoomsOriginalColors.size === 0) {
      console.log('[RoomColorSelection] No rooms to restore (map is empty)');
      return; // Không có phòng nào đã được chọn
    }

    if (!this.floorPlan) {
      console.warn('[RoomColorSelection] FloorPlan not available for restore');
      return;
    }

    const roomEntities = this.floorPlan.getRoomEntities();
    const roomsToRestore: RoomEntity[] = [];

    // Tìm các phòng cần restore (loại trừ mergedRoom nếu có)
    this.selectedRoomsOriginalColors.forEach((originalColor, roomId) => {
      // Bỏ qua mergedRoom nếu được chỉ định
      if (excludeRoomId && roomId === excludeRoomId) {
        console.log(
          `[RoomColorSelection] Skipping restore for merged room: ${roomId}`
        );
        return;
      }

      const room = roomEntities.find((r) => r.identifier === roomId);
      if (room) {
        roomsToRestore.push(room);
      }
    });

    if (roomsToRestore.length === 0) {
      this.selectedRoomsOriginalColors.clear();
      return;
    }

    console.log(
      `[RoomColorSelection] Restoring original color of ${roomsToRestore.length} rooms`
    );
    console.log(
      '[RoomColorSelection] Rooms to restore:',
      roomsToRestore.map((r) => ({
        id: r.identifier,
        currentColor: r.backgroundColor,
      }))
    );

    // Restore màu ban đầu
    roomsToRestore.forEach((room) => {
      const originalColor = this.selectedRoomsOriginalColors.get(
        room.identifier
      );
      if (originalColor) {
        console.log(
          `[RoomColorSelection] Restoring room ${room.identifier} from ${room.backgroundColor} to ${originalColor}`
        );
        room.backgroundColor = originalColor;

        // Update visual ngay lập tức
        if (room.group) {
          // RoomRenderer sử dụng 'room-shape' (dấu gạch ngang) làm name
          const roomShape = room.group.findOne('.room-shape') as Konva.Line;
          if (roomShape) {
            roomShape.fill(originalColor);
            room.group.getLayer()?.batchDraw();
            console.log(
              `[RoomColorSelection] Updated visual for room ${room.identifier} shape`
            );
          } else {
            // Thử tìm bằng name
            const shapeByName = room.group.findOne('Line');
            if (shapeByName && shapeByName.name() === 'room-shape') {
              (shapeByName as Konva.Line).fill(originalColor);
              room.group.getLayer()?.batchDraw();
              console.log(
                `[RoomColorSelection] Updated visual for room ${room.identifier} shape (by name)`
              );
            }
          }
        } else {
          console.warn(
            `[RoomColorSelection] Room ${room.identifier} has no group`
          );
        }
      }
    });

    // Re-render rooms để đảm bảo màu được cập nhật
    const roomHandler = RoomHandler.getInstance();
    roomsToRestore.forEach((room) => {
      roomHandler.render(room);
      console.log(`[RoomColorSelection] Re-rendered room ${room.identifier}`);
    });

    // Clear map sau khi restore
    this.selectedRoomsOriginalColors.clear();
    console.log('[RoomColorSelection] Restore completed, map cleared');
  }

  public getStage() {
    return this.stage;
  }
}

// Re-export DrawMode, CreatedRoomPayload để sử dụng trong components
export { DrawMode };
export type { CreatedRoomPayload };
