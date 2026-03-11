import Konva from 'konva';
import * as THREE from 'three';
import { EventManager } from '../core/EventManager';
import { Stage } from '../core/Stage';
import { GridHelper } from './helpers/GridHelper';
import { DimensionHelper } from './helpers/DimensionHelper';
import { ViewerConfig } from '../constants/ViewerConfig';
import { EventBus } from '../core/EventBus';
import { Point } from '../types';
import { convertShapeDataToJson } from '../../Optiframe/Utils/TypeUtils';
import { NewFormatItem } from '../types/Data';
import { FittingItem } from '../../Services';
import { FloorPlanData } from '../types';
import { RoomAngleInfo } from '../types';
import { RestoreEntityCommand } from '../../Manager/Command/RestoreEntityCommand';
import { EditMode } from '../types';
import {
  DrawMode,
  CreatedRoomPayload,
  createDragRoomConfig,
  createPointRoomConfig,
} from './helpers/RoomDrawHelper';
import {
  createPlaceablePillarConfig,
  createPointWallConfig,
} from '../../Optiframe/Utils/CreateConfig';
// Helpers for placeable unified flow
import { PlaceableDrawingHelper } from './drawing/PlaceableDrawingHelper';
import { DragDrawingHelper } from './drawing/DragDrawingHelper';
import { PointDrawingHelper } from './drawing/PointDrawingHelper';
import { RoomColorSelectionHelper } from './drawing/RoomColorSelectionHelper';
import { WallEditTool } from './helpers/WallEditHelper';
import {
  createGroup,
  drawDimensions, // Add this
} from '../../Optiframe/Utils/DrawingUtils';
import { createFacilityConfig } from '../../Optiframe/Utils/CreateConfig';
import { FloorPlan } from '../domain/models/FloorPlan';
import {
  MathUtils,
  Point2D,
  Point3D,
  VertexInfo,
} from '../../Optiframe/Utils/MathUtils';
import { StairDrawHelper } from './helpers/StairDrawHelper';
import { RoomDrawHelper } from './helpers/RoomDrawHelper';
import {
  Category,
  FacilityItem,
  RoomItem,
  StructureItem,
  StructureKey,
} from '../../Services';
import * as TypeUtils from '../../Optiframe/Utils/TypeUtils';
import { RoomHandler } from '../../Optiframe/Handler/RoomHandler';
import { FloorContainerHandler } from '../../Optiframe/Handler/FloorContainerHandler';
import {
  FittingHandler,
  StairHandler,
  EquipmentHandler,
  ElectricalHandler,
  VentilationEquipmentHandler,
  ObjectHandler,
  WallHandler,
  PillarHandler,
  DimensionHandler,
  StructureHandler,
  EntityHandler,
} from '../../Optiframe/Handler';
import {
  FittingEntity,
  WindowEntity,
  StairEntity,
  EquipmentEntity,
  ElectricalEntity,
  VentilationEquipmentEntity,
  ObjectEntity,
  WallEntity,
  PillarEntity,
  StructureEntity,
} from '../../Optiframe/Entity';
import { IEntity } from '../../Optiframe/Interfaces';
import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
import { RoomEntity } from '../../Optiframe/Entity/RoomEntity';
import { FloorContainerEntity } from '../../Optiframe/Entity/FloorContainerEntity';

// Add by Long
import { ShapeDrawingHelper } from './drawing/ShapeDrawingHelper';
import { ShapeData, ShapeType } from '../../Optiframe/Types/ShapeTypes';
import { ShapeHandler } from '../../Optiframe/Handler/ShapeHandler';
// End add
import { ImageDrawingHelper } from '../../Manager/drawing/ImageDrawingHelper';
import { DraftHandler } from '../../Optiframe/Handler/DraftHandler';
import { IDraft } from '../../Optiframe/Properties';
import { RemoveEntityCommand } from '../../Manager/Command/RemoveEntityCommand';
import { DeleteEntityCommand } from '../../Manager/Command/DeleteEntityCommand';
import { CreateEntityCommand } from '../../Manager/Command/CreateEntityCommand';
import { Invoker } from '../../Manager/Command/Invoker';
import { createSign } from 'node:crypto';
import { DrawMethod } from '../../Services/DataTypes';

const METERS_TO_PIXELS = 100; // 1 mét = 100 pixels

interface Groups {
  rooms: Konva.Group;
  walls: Konva.Group;
  doors: Konva.Group;
  windows: Konva.Group;
  openings: Konva.Group;
  furniture: Konva.Group;
  facility: Konva.Group; // Group chung cho door (fitting) và stair
  dimension: Konva.Group;
  AIDetect: Konva.Group;
  // Add by Long
  shapes: Konva.Group;
  drafts: Konva.Group;
  // End add
  roof: Konva.Group;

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
  private dragHelper: DragDrawingHelper | null = null;
  private pointHelper: PointDrawingHelper | null = null;
  private placeableHelper: PlaceableDrawingHelper | null = null;
  private roomColorSelectionHelper: RoomColorSelectionHelper | null = null;
  private selectedRoomsOriginalColors: Map<string, string> = new Map(); // Lưu màu ban đầu của các phòng đã chọn
  private selectedRoomsForMerge: Set<string> = new Set(); // Lưu danh sách identifier của các phòng đã được chọn để merge
  private currentRoomDrawMode: DrawMode = DrawMode.NONE;
  private _isSplitMode: boolean = false;

  public setSplitMode(isSplit: boolean) {
    this._isSplitMode = isSplit;
  }

  public isSplitMode() {
    return this._isSplitMode;
  }
  private selectedRoomType: any = null;
  private currentStructureDrawMode: DrawMode = DrawMode.NONE;
  private selectedStructureType: any = null;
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
  private shapeHelper: ShapeDrawingHelper | null = null;
  private imageDrawHelper: ImageDrawingHelper | null = null;
  // end add
  private lockedObjects: Map<string, Category> = new Map();
  // Overlap highlight state — persists until a new room is drawn
  private _overlapHighlightRoomId: string | null = null;
  private _overlapHighlightData: Array<{ roomId: string; roomName: string; overlapAreaM2: number; intersectionPolygon: Point2D[] }> | null = null;
  private wallTool: WallEditTool | null = null;

  constructor(container: HTMLElement) {
    this.eventBus = EventBus.getInstance();
    this.container = container;
    this.stage = null;
    this.data = null;
    this.gridHelper = null;
    this.floorPlanGroup = null;
    this.aiDetectGroup = null;
    this.groups = {} as Groups;
    this.dragHelper = null;
    this.pointHelper = null;
    this.placeableHelper = null;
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

    // Set GridHelper cho RoomHandler để snap node
    const roomHandler = RoomHandler.getInstance();
    roomHandler.setGridHelper(this.gridHelper);

    // Set GridHelper cho các Facility Handlers để snap facilities
    const stairHandler = StairHandler.getInstance();
    stairHandler.setGridHelper(this.gridHelper);

    const fittingHandler = FittingHandler.getInstance();
    fittingHandler.setGridHelper(this.gridHelper);

    const equipmentHandler = EquipmentHandler.getInstance();
    equipmentHandler.setGridHelper(this.gridHelper);

    const electricalHandler = ElectricalHandler.getInstance();
    electricalHandler.setGridHelper(this.gridHelper);

    const ventilationEquipmentHandler =
      VentilationEquipmentHandler.getInstance();
    ventilationEquipmentHandler.setGridHelper(this.gridHelper);

    // Set GridHelper cho Structure Handlers để snap structures
    const wallHandler = WallHandler.getInstance();
    wallHandler.setGridHelper(this.gridHelper);

    const pillarHandler = PillarHandler.getInstance();
    pillarHandler.setGridHelper(this.gridHelper);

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
      facility: new Konva.Group({ name: 'facilityGroup' }), // Group chung cho door (fitting) và stair
      dimension: new Konva.Group({ name: 'dimensionGroup' }),
      AIDetect: new Konva.Group({ name: 'AIDetectGroup' }),
      // Add by Long
      shapes: new Konva.Group({ name: 'shapesGroup' }),
      drafts: new Konva.Group({ name: 'draftsGroup' }),
      // End add
      roof: new Konva.Group({ name: 'roofGroup' }),
    };

    // Add all sub-groups to the main floor plan group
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
    this.floorPlanGroup.add(this.groups.drafts);
    // End add
    this.floorPlanGroup.add(this.groups.roof);

    // Move dimensionGroup inside floorPlanGroup to sync coordinates/pan/zoom
    this.floorPlanGroup.add(this.groups.dimension);

    this.mainLayer.add(this.floorPlanGroup);
    this.mainLayer.add(this.aiDetectGroup);

    // Khởi tạo DimensionHelper với floorPlanGroup reference
    this.dimensionHelper = new DimensionHelper(
      this.stage,
      this.groups.dimension
    );
    this.dimensionHelper.setScale(this.scale);
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup;

    // INITIALIZE HELPERS
    if (this.stage && this.mainLayer) {
      this.imageDrawHelper = new ImageDrawingHelper(
        this.stage,
        this.mainLayer,
        // Draw on drafts group or a temp group?
        // User wants "Above Grid". Grid is on separate layer? No, GridHelper uses stage.
        // If we hide Rooms/Walls, Drafts group is fine.
        this.groups.drafts, // Reusing existing group for drawing markers
        this.eventBus,
        this.scale
      );
    }

    // DRAFT CALIBRATION EVENTS
    this.eventBus.on('start-draft-calibration', (config: { url: string }) => {
      if (this.imageDrawHelper) {
        this.imageDrawHelper.enable({ imageUrl: config.url });
      }
    });

    this.eventBus.on('draft-calibration-start', () => {
      // Hide FloorPlan content to show "White Grid"
      // Hide all content in FloorPlan content to show "White Grid", except Drafts
      if (this.floorPlanGroup) {
        this.floorPlanGroup.getChildren().forEach((child) => {
          if (child.name() !== 'draftsGroup') {
            child.visible(false);
          }
        });
      }
      this.floorPlanGroup!.visible(true);

      // DISABLE OTHER INTERACTIONS
      // Prevent stage panning or other tools from intercepting clicks
      if (this.dragHelper) this.dragHelper.disable();
      if (this.stage) this.stage.draggable(false);

      this.stage?.batchDraw();
    });

    this.eventBus.on('draft-calibration-end', () => {
      // Restore Visibility
      // Restore Visibility
      if (this.floorPlanGroup) {
        this.floorPlanGroup.getChildren().forEach((child) => {
          child.visible(true);
        });
      }

      // RESTORE INTERACTIONS
      if (this.stage) this.stage.draggable(true);

      this.stage?.batchDraw();
    });

    this.eventBus.on('finalize-draft', (payload: { length: number }) => {
      if (this.imageDrawHelper) {
        this.imageDrawHelper.finalize(payload.length);
      }
    });

    this.eventBus.on('draft-drawn', (payload: any) => {
      this.handleDraftDrawn(payload.draftData);
    });

    this.setupWheelEvent();
    this.setupPinchZoomEvent();
    this.setupTransformEvent();
    this.setupRoomImpactListeners();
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

  private setupPinchZoomEvent(): void {
    let lastCenter: Point | null = null;
    let lastDist = 0;

    this.stage?.on('touchmove', (e) => {
      // e.evt is native TouchEvent
      const touchEvent = e.evt as TouchEvent;

      // Ensure we are dealing with a touch event and we have at least 2 touches
      if (!touchEvent.touches || touchEvent.touches.length < 2) return;

      e.evt.preventDefault();

      const touch1 = touchEvent.touches[0];
      const touch2 = touchEvent.touches[1];

      if (this.stage?.isDragging()) {
        this.stage.stopDrag();
      }

      // Calculate container offset
      const rect = this.stage!.container().getBoundingClientRect();
      const p1 = {
        x: touch1.clientX - rect.left,
        y: touch1.clientY - rect.top,
      };
      const p2 = {
        x: touch2.clientX - rect.left,
        y: touch2.clientY - rect.top,
      };

      if (!lastCenter) {
        lastCenter = {
          x: (p1.x + p2.x) / 2,
          y: (p1.y + p2.y) / 2,
        };
        return;
      }

      const newCenter = {
        x: (p1.x + p2.x) / 2,
        y: (p1.y + p2.y) / 2,
      };

      const dist = Math.sqrt(
        Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2)
      );

      if (!lastDist) {
        lastDist = dist;
      }

      // Calculate point to zoom into
      const pointTo = {
        x: (newCenter.x - this.stage!.x()) / this.stage!.scaleX(),
        y: (newCenter.y - this.stage!.y()) / this.stage!.scaleX(),
      };

      // Calculate new scale based on pinch distance ratio
      const scale = this.stage!.scaleX() * (dist / lastDist);

      // Apply MIN/MAX scale limits
      const newScale = Math.max(
        ViewerConfig.ZOOM.MIN_SCALE,
        Math.min(ViewerConfig.ZOOM.MAX_SCALE, scale)
      );

      this.currentScale = newScale;
      this.stage!.scale({ x: newScale, y: newScale });

      // Calculate new position of the stage
      const dx = newCenter.x - lastCenter.x;
      const dy = newCenter.y - lastCenter.y;

      const newPos = {
        x: newCenter.x - pointTo.x * newScale + dx,
        y: newCenter.y - pointTo.y * newScale + dy,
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

      lastDist = dist;
      lastCenter = newCenter;
    });

    this.stage?.on('touchend', () => {
      lastDist = 0;
      lastCenter = null;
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
    // Add by Long
    this.data = newData;

    Object.values(this.groups).forEach((group) => {
      group.destroyChildren();
    });

    // Load the new data
    this.loadData(newData);
    // Re-render everything
    this.render(true);

    // console.log('  Groups.rooms children after render:', this.groups.rooms.children.length)
  }

  private addStageClickListener(): void {
    this.stage?.on('click', (e) => {
      // Nếu click vào Stage (background) hoặc các thành phần không chặn click
      // Emit event để clear selection hiện tại
      this.eventBus.emit('clear-all-other-selections', {
        handlerId: 'FloorPlanViewer',
        excludeHandler: '', // Clear all
      });

      this.eventBus.emit('entity-deselected', {
        entityId: null,
      });

      if (e.target === this.stage) {
        // Stage click handler - shape selection is now handled by ShapeHandler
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
    this.handleAlignmentFromFloors(this.data);

    setTimeout(() => {
      this.eventBus.emit('sync-snap-state');
    }, 0);

    // Setup RoomHandler context - chỉ setup một lần khi render
    if (this.floorPlan) {
      const roomEntities = this.floorPlan.getRoomEntities();
      console.log(
        '[FloorPlanViewer.render] Room entities count:',
        roomEntities.length
      );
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

      // Setup FittingHandler
      const fittingHandler = FittingHandler.getInstance();
      if (this.mainLayer && this.groups.facility) {
        fittingHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.facility,
          this.mainLayer
        );

        fittingHandler.clear();
        const fittingEntities = this.floorPlan.getEntitiesByCategory(
          Category.FITTING
        );
        fittingEntities.forEach((entity) => {
          fittingHandler.addEntity(entity as FittingEntity);
        });

        const windowEntities = this.floorPlan.getEntitiesByCategory(
          Category.WINDOW
        );
        windowEntities.forEach((entity) => {
          fittingHandler.addEntity(entity as WindowEntity);
        });

        fittingHandler.renderAll();
      }

      const stairHandler = StairHandler.getInstance();
      if (this.mainLayer && this.groups.facility) {
        stairHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.facility,
          this.mainLayer
        );

        stairHandler.clear();
        const stairEntities = this.floorPlan.getEntitiesByCategory(
          Category.STAIR
        );
        stairEntities.forEach((entity) => {
          stairHandler.addEntity(entity as StairEntity);
        });

        stairHandler.renderAll();
      }

      // Setup EquipmentHandler
      const equipmentHandler = EquipmentHandler.getInstance();
      if (this.mainLayer && this.groups.furniture) {
        equipmentHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );

        equipmentHandler.clear();
        const equipmentEntities = this.floorPlan.getEntitiesByCategory(
          Category.EQUIPMENT
        );
        equipmentEntities.forEach((entity) => {
          equipmentHandler.addEntity(entity as EquipmentEntity);
        });

        equipmentHandler.renderAll();
      }

      // Setup ElectricalHandler
      const electricalHandler = ElectricalHandler.getInstance();
      if (this.mainLayer && this.groups.furniture) {
        electricalHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );

        electricalHandler.clear();
        const electricalEntities = this.floorPlan.getEntitiesByCategory(
          Category.ELECTRICAL
        );
        electricalEntities.forEach((entity) => {
          electricalHandler.addEntity(entity as ElectricalEntity);
        });

        electricalHandler.renderAll();
      }

      // Setup VentilationEquipmentHandler
      const ventilationEquipmentHandler =
        VentilationEquipmentHandler.getInstance();
      if (this.mainLayer && this.groups.furniture) {
        ventilationEquipmentHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );

        ventilationEquipmentHandler.clear();
        const ventilationEquipmentEntities =
          this.floorPlan.getEntitiesByCategory(Category.VENTILATION_EQUIPMENT);
        ventilationEquipmentEntities.forEach((entity) => {
          ventilationEquipmentHandler.addEntity(
            entity as VentilationEquipmentEntity
          );
        });

        ventilationEquipmentHandler.renderAll();
      }

      // Setup ObjectHandler
      const objectHandler = ObjectHandler.getInstance();
      if (this.mainLayer && this.groups.furniture) {
        objectHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );

        objectHandler.clear();
        const objectEntities = this.floorPlan.getEntitiesByCategory(
          Category.OBJECT
        );
        console.log(
          '[FloorPlanViewer.render] Object entities found:',
          objectEntities.length
        );
        objectEntities.forEach((entity) => {
          objectHandler.addEntity(entity as ObjectEntity);
        });

        objectHandler.renderAll();
      }

      // Setup WallHandler for standalone walls
      const wallHandler = WallHandler.getInstance();
      if (this.mainLayer && this.groups.walls) {
        wallHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.walls,
          this.mainLayer
        );

        wallHandler.clear();
        const wallEntities = this.floorPlan.getEntitiesByCategory(
          Category.WALL
        );
        wallEntities.forEach((entity) => {
          wallHandler.addEntity(entity as WallEntity);
        });

        wallHandler.renderAll();
      }

      // Setup PillarHandler for standalone pillars
      const pillarHandler = PillarHandler.getInstance();
      if (this.mainLayer && this.groups.furniture) {
        pillarHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );

        pillarHandler.clear();
        const pillarEntities = this.floorPlan.getEntitiesByCategory(
          Category.PILLAR
        );
        pillarEntities.forEach((entity) => {
          pillarHandler.addEntity(entity as PillarEntity);
        });

        pillarHandler.renderAll();
      }

      const shapeHandler = ShapeHandler.getInstance();
      if (this.mainLayer && this.groups.shapes) {
        shapeHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.shapes,
          this.mainLayer
        );
        // shapeHandler.clear();
        // const shapeEntities = this.floorPlan.getEntitiesByCategory(
        //   Category.SHAPE
        // );
        // shapeEntities.forEach((entity) => {
        //   shapeHandler.addEntity(entity as ShapeEntity);
        // });
        shapeHandler.renderAll();
      }

      const draftHandler = DraftHandler.getInstance();
      if (this.mainLayer && this.groups.drafts) {
        draftHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.drafts,
          this.mainLayer
        );
        draftHandler.setSelectionEnabled(false);
        draftHandler.renderAll();
      }

      // Setup FloorContainerHandler context (nếu chưa setup)
      const floorContainerHandler = FloorContainerHandler.getInstance();
      if (
        this.mainLayer &&
        this.floorPlanGroup &&
        !floorContainerHandler.isContextReady()
      ) {
        floorContainerHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.floorPlanGroup,
          this.mainLayer
        );
      }
      floorContainerHandler.renderAll();
    }
    console.log('main Layer is:', this.mainLayer);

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
    if (this.gridHelper) {
      const newUnit = this.gridHelper.setGridUnit(unit);
      console.log('[FloorPlanViewer] Grid unit changed to:', newUnit, 'mm');
    }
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

    const roomHandler = RoomHandler.getInstance();
    // Set floorPlan for all handlers to ensure correct RemovedEntities tracking
    RoomHandler.getInstance().setFloorPlan(this.floorPlan);
    WallHandler.getInstance().setFloorPlan(this.floorPlan);
    FittingHandler.getInstance().setFloorPlan(this.floorPlan);
    StairHandler.getInstance().setFloorPlan(this.floorPlan);
    EquipmentHandler.getInstance().setFloorPlan(this.floorPlan);
    ElectricalHandler.getInstance().setFloorPlan(this.floorPlan);
    VentilationEquipmentHandler.getInstance().setFloorPlan(this.floorPlan);
    ObjectHandler.getInstance().setFloorPlan(this.floorPlan);
    ShapeHandler.getInstance().setFloorPlan(this.floorPlan);
    PillarHandler.getInstance().setFloorPlan(this.floorPlan);
  }

  /**
   * Quyết định và tạo FloorContainer (sitemap) nếu cần
   * @param shouldCreate - Flag để quyết định có tạo FloorContainer không (mặc định: false)
   *
   * Sử dụng:
   * - Tầng 1: viewer.createFloorContainerIfNeeded(true) - có sitemap
   * - Tầng 2, 3: viewer.createFloorContainerIfNeeded(false) - không có sitemap
   */
  public createFloorContainer(shouldCreate: boolean = false): void {
    if (!shouldCreate || !this.floorPlan) {
      return;
    }

    // Kiểm tra xem đã có FloorContainer chưa
    const existingFloorContainer = this.floorPlan.entities.getByCategory(
      Category.FLOOR_CONTAINER
    ) as FloorContainerEntity[];

    if (existingFloorContainer && existingFloorContainer.length > 0) {
      console.log('[FloorPlanViewer] FloorContainer already exists');
      return;
    }

    // Tạo FloorContainer mới
    const floorContainerHandler = FloorContainerHandler.getInstance();
    const floorContainer = floorContainerHandler.createEntity();

    // Add floorContainer vào plan.entities
    this.floorPlan.entities.add(floorContainer);

    // Chỉ add room entities có isScanData = true vào floorContainer (sitemap chỉ hiển thị scan data rooms)
    const scanDataRooms = this.floorPlan.getRoomEntities(true);
    scanDataRooms.forEach((roomEntity) => {
      floorContainer.entities.add(roomEntity);
    });

    // Calculate bounding box và render nếu có scan data rooms
    if (scanDataRooms.length > 0) {
      const success = floorContainer.calculateBoundingBox(true);
      if (success && floorContainerHandler.isContextReady()) {
        floorContainerHandler.render(floorContainer);
      }
    }

    console.log(
      '[FloorPlanViewer] FloorContainer (sitemap) created and initialized'
    );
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
        this.scale,
        this.gridHelper || undefined
      );
    }

    if (!this.pointHelper) {
      this.pointHelper = new PointDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale,
        this.gridHelper || undefined
      );
    }

    // Listen for room drawn events (only once)
    if (!this.eventBus.getListenerCount('room-drawn')) {
      this.eventBus.on('room-drawn', (payload: any) => {
        console.log('[FloorPlanViewer] room-drawn event received:', {
          hasElement: !!payload.element,
          hasRoomEntity: !!payload.element?.roomEntity,
          payloadKeys: Object.keys(payload),
        });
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

    if (mode === DrawMode.DRAG) {
      this.pointHelper?.disable();
      this.dragHelper.enable(createDragRoomConfig(roomItem));
    } else if (mode === DrawMode.POINT) {
      this.dragHelper?.disable();
      this.pointHelper.enable(createPointRoomConfig(roomItem));
    }

    this.currentRoomDrawMode = mode;

    // Disable stage dragging and room dragging when drawing
    if (this.stage) {
      this.stage.draggable(false);
    }

    // Disable all entities draggable when drawing
    this.setAllEntitiesDraggable(false);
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

    // Re-enable all entities draggable
    this.setAllEntitiesDraggable(true);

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
   * Enable manual sitescan area drawing
   */
  public enableSitescanDrawing(): void {
    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) return;

    if (!this.pointHelper) {
      this.pointHelper = new PointDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale,
        this.gridHelper || undefined
      );
    }

    // Disable stage dragging and set cursor
    this.stage.draggable(false);
    this.stage.container().style.cursor = 'crosshair';

    // Listen for sitescan-drawn events
    if (!this.eventBus.getListenerCount('sitescan-drawn')) {
      this.eventBus.on('sitescan-drawn', (payload: any) => {
        console.log('[SITESCAN] Area drawn:', payload.element);
        this.eventBus.emit('sitescan-created', payload.element);
      });
    }

    this.pointHelper.enable({
      minPoints: 3,
      eventName: 'sitescan-drawn',
      createDataCallback: (points: Point[]) => {
        // Convert Konva points (x, y) back to AreaScan format (x, 0, z=-y)
        return {
          area: 0, // Will be calculated by render or logic
          areaType: 'ground',
          points: points.map((p) => ({ x: p.x, y: 0, z: -p.y })),
          centerPoint: { x: 0, y: 0, z: 0 }, // Simplified
          isManual: true,
        };
      },
      getSnapPoints: () => {
        // Option to snap to room corners
        return (
          this.floorPlan
            ?.getRoomEntities()
            .flatMap((r) => r.polygon)
            .map((p) => ({ x: p.x, y: p.y })) || []
        );
      },
    });
  }

  public disableSitescanDrawing(): void {
    if (this.pointHelper) {
      this.pointHelper.disable();
    }
    if (this.stage) {
      this.stage.draggable(true);
    }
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
        this.scale,
        this.gridHelper || undefined
      );
    }

    // Listen for facility drawn events (only once)
    // Use 'facility-drawn' to avoid conflict with 'facility-created' in Page2D
    if (!this.eventBus.getListenerCount('facility-drawn')) {
      this.eventBus.on('facility-drawn', (payload: any) => {
        console.log('[FACILITY] Event facility-drawn received:', payload);

        // Log chi tiết cho stair
        const element = payload?.element;
        const entity = element?.entity || element?.element;
        if (
          entity?.category === 'stair' ||
          payload?.elementType?.category === 'stair'
        ) {
          console.log('[STAIR] [FACILITY-DRAWN] Event received for STAIR:', {
            payload: payload,
            element: element,
            entity: entity,
            hasEntity: !!entity,
          });
        }

        this.handleFacilityDrawn(payload);
      });
    } else {
      console.log(
        '[FACILITY] Event listener already exists, count:',
        this.eventBus.getListenerCount('facility-drawn')
      );
    }

    // Disable other drawing modes
    this.disableRoomDrawing();
    this.placeableHelper?.disable();

    // Disable stage dragging when drawing
    this.stage.draggable(false);

    // Setup handler context TRƯỚC khi tạo config (vì createDataCallback sẽ gọi createFromPosition)
    // Cần setup context cho handler tương ứng với category
    const facilityGroup = this.getFacilityGroup();
    const mainLayer = this.getMainLayer();

    switch (facilityItem.category) {
      case Category.STAIR:
        StairHandler.getInstance().setRenderingContext(
          this.eventBus,
          this.scale,
          facilityGroup,
          mainLayer
        );
        break;
      case Category.FITTING:
        FittingHandler.getInstance().setRenderingContext(
          this.eventBus,
          this.scale,
          facilityGroup,
          mainLayer
        );
        break;
      case Category.EQUIPMENT:
        EquipmentHandler.getInstance().setRenderingContext(
          this.eventBus,
          this.scale,
          facilityGroup,
          mainLayer
        );
        break;
      case Category.ELECTRICAL:
        ElectricalHandler.getInstance().setRenderingContext(
          this.eventBus,
          this.scale,
          facilityGroup,
          mainLayer
        );
        break;
      case Category.VENTILATION_EQUIPMENT:
        VentilationEquipmentHandler.getInstance().setRenderingContext(
          this.eventBus,
          this.scale,
          facilityGroup,
          mainLayer
        );
        break;
      case Category.WINDOW:
        FittingHandler.getInstance().setRenderingContext(
          this.eventBus,
          this.scale,
          facilityGroup,
          mainLayer
        );
        break;
      case Category.OBJECT:
        console.log('[FACILITY] Setting up ObjectHandler context for OBJECT');
        ObjectHandler.getInstance().setRenderingContext(
          this.eventBus,
          this.scale,
          facilityGroup,
          mainLayer
        );
        break;
    }

    // Tạo config từ facilityItem (không cần convert sang facilityType nữa)
    const placeableCfg = createFacilityConfig(facilityItem);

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
      width: placeableCfg.width,
      height: placeableCfg.height,
      listening: false,
      draggable: false,
    });

    if (facilityItem.category === Category.FITTING) {
      const fittingHandler = FittingHandler.getInstance();

      // Tạo temporary FittingEntity từ FacilityItem cho preview
      const tempFittingEntity = new FittingEntity();
      tempFittingEntity.setEntityByItem(facilityItem as FittingItem);

      placeableCfg.previewMoveHandler = (
        previewGroup: Konva.Group,
        mousePosition: Point,
        context: { stage: Konva.Stage; scale: number }
      ) => {
        // Scale position theo scale của floorPlanGroup
        const scaledPos = {
          x: mousePosition.x / context.scale,
          y: -mousePosition.y / context.scale,
        };

        // Delegate to FittingHandler for snap to wall logic
        fittingHandler.handlePreviewGroupMouseMove(
          previewGroup,
          scaledPos,
          tempFittingEntity
        );
      };

      this.placeableHelper.enable(
        placeableCfg,
        previewGroup,
        tempFittingEntity
      );
    } else {
      this.placeableHelper.enable(placeableCfg, previewGroup);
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
  }

  /**
   * Enable structure (wall) drawing mode
   * Similar to enableRoomDrawing, uses drag and point modes
   */
  public enableStructureDrawing(
    method: DrawMethod,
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
    if (!this.placeableHelper) {
      this.placeableHelper = new PlaceableDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale,
        this.gridHelper || undefined
      );
    }

    if (!this.pointHelper) {
      this.pointHelper = new PointDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale,
        this.gridHelper || undefined
      );
    }

    // Listen for wall drawn events (only once)
    if (!this.eventBus.getListenerCount('wall-drawn')) {
      this.eventBus.on('wall-drawn', (payload: any) => {
        this.handleStructureDrawn(payload.element);
      });
    }

    // Listen for pillar drawn events (only once)
    if (!this.eventBus.getListenerCount('pillar-drawn')) {
      this.eventBus.on('pillar-drawn', (payload: any) => {
        this.handleStructureDrawn(payload.element);
      });
    }

    // Store structure type
    this.selectedStructureType = structureType;

    // Check structure type - sử dụng structureItem.id hoặc structureItem.type
    const structureId =
      structureItem?.id?.toString() || structureItem?.type?.toString() || '';
    const isWall =
      structureId === '10023' ||
      structureId === String(Category.WALL) ||
      structureId === String(StructureKey.WALL);
    const isPillar =
      structureId === '10022' ||
      structureId === String(Category.PILLAR) ||
      structureId === String(StructureKey.PILLAR);

    // Disable the other mode first (đảm bảo chỉ 1 mode active)
    // Luôn disable cả 2 helpers trước, rồi enable helper cần dùng
    this.pointHelper?.disable();
    this.placeableHelper?.disable();

    // Setup handler context TRƯỚC KHI enable drawing (quan trọng!)
    if (isWall) {
      const wallHandler = WallHandler.getInstance();
      if (
        !wallHandler.isContextReady() &&
        this.mainLayer &&
        this.groups.furniture
      ) {
        wallHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );
        console.log('[WALL] WallHandler context initialized before drawing');
        console.log('[WALL] Enabling POINT mode for wall drawing (2 points)');
      }
      this.pointHelper.enable(createPointWallConfig(structureItem));
    } else if (isPillar) {
      const pillarHandler = PillarHandler.getInstance();
      if (
        !pillarHandler.isContextReady() &&
        this.mainLayer &&
        this.groups.furniture
      ) {
        pillarHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );
        console.log(
          '[PILLAR] PillarHandler context initialized before drawing'
        );
      }
      // Create preview group using createGroup
      const placeableCfg = createPlaceablePillarConfig(structureItem);
      const previewGroup = createGroup({
        id: StructureKey.PILLAR,
        identifier: 'pillar-preview',
        category: Category.STRUCTURE, // Use STRUCTURE category
        x: 0,
        y: 0,
        width: 10, // Value ignored by createPillarGroup (fixed to 10), but required by type
        height: 10, // Value ignored by createPillarGroup, but required by type
        scale: undefined, // Let PlaceableDrawingHelper handle scaling/positioning
        draggable: false,
      });

      // Tạo temporary PillarEntity từ StructureItem cho preview
      const tempPillarEntity = new PillarEntity();
      if (structureItem) {
        tempPillarEntity.setEntityByItem(structureItem);
      }

      placeableCfg.previewMoveHandler = (
        previewGroup: Konva.Group,
        mousePosition: Point,
        context: { stage: Konva.Stage; scale: number }
      ) => {
        // Scale position theo scale của floorPlanGroup
        const scaledPos = {
          x: mousePosition.x / context.scale,
          y: -mousePosition.y / context.scale,
        };

        // Delegate to PillarHandler for snap to wall logic
        PillarHandler.getInstance().handlePreviewGroupMouseMove(
          previewGroup,
          scaledPos,
          tempPillarEntity
        );
      };

      this.placeableHelper.enable(placeableCfg, previewGroup);
    }

    // Disable stage dragging and room dragging when drawing
    if (this.stage) {
      this.stage.draggable(false);
      console.log('[STRUCTURE] Stage dragging disabled');
    }

    // Disable all entities draggable when drawing
    this.setAllEntitiesDraggable(false);
  }

  /**
   * Disable structure (wall) drawing mode
   */
  public disableStructureDrawing(): void {
    // Cleanup ROOF mode
    if (this.currentStructureDrawMode === DrawMode.ROOF) {
      this.groups.rooms.off('click.roof');
      if (this.stage) this.stage.container().style.cursor = 'default';
    }

    this.currentStructureDrawMode = DrawMode.NONE;
    this.dragHelper?.disable();
    this.pointHelper?.disable();
    this.placeableHelper?.disable();

    // Re-enable stage dragging and room dragging
    if (this.stage) {
      this.stage.draggable(true);
    }

    // Re-enable all entities draggable
    this.setAllEntitiesDraggable(true);

    // Re-enable listening
    this.setAllGroupsListening(true);
  }
  //change private to public using provider
  public setAllGroupsListening(listening: boolean): void {
    Object.values(this.groups).forEach((group) => {
      if (group) group.listening(listening);
    });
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
   * Enable or disable draggable for all entities (rooms, facilities, walls, shapes, etc.)
   * @param enabled - true to enable, false to disable
   */
  private setAllEntitiesDraggable(enabled: boolean): void {
    // Get all entity handlers
    const handlers = [
      RoomHandler.getInstance(),
      FittingHandler.getInstance(),
      StairHandler.getInstance(),
      EquipmentHandler.getInstance(),
      ElectricalHandler.getInstance(),
      VentilationEquipmentHandler.getInstance(),
      ObjectHandler.getInstance(),
      WallHandler.getInstance(),
      ShapeHandler.getInstance(),
      FloorContainerHandler.getInstance(),
      DraftHandler.getInstance(),
    ];

    handlers.forEach((handler) => {
      handler.setEntitiesDraggable(enabled);
    });

    // Re-apply locks for objects in lockedObjects map
    this.lockedObjects.forEach((category, objectId) => {
      // Even if we enabled everything, these should stay disabled
      // But we still want them to be "listening" for selection (click)
      if (enabled) {
        this.setObjectBlockingMode(objectId, true, category);
      }
    });
  }

  /**
   * Set all room groups to reduced opacity and disable dragging
   */
  /**
   * Set all room groups opacity and dragging based on enabled state
   * @param enabled - true to reduce opacity and disable dragging (Existing mode), false to restore
   */
  public setRoomGroupsReducedOpacity(enabled: boolean): void {
    const REDUCED_OPACITY = 0.5;
    const NORMAL_OPACITY = 1;

    if (!this.groups.rooms) {
      console.warn('[FloorPlanViewer] Room groups not initialized');
      return;
    }

    // Get all children groups in the rooms group
    const roomGroups = this.groups.rooms.getChildren();
    const roomHandler = RoomHandler.getInstance();

    roomGroups.forEach((group) => {
      if (group instanceof Konva.Group) {
        // Get the room identifier from the group
        const roomId = group.id();

        // Get the RoomEntity to check its type
        const roomEntity = roomHandler.getEntity(roomId);

        // Only modify if the room type is "existing"
        if (
          roomEntity &&
          (roomEntity.attributes.type === 'existing' ||
            roomEntity.type === 'existing')
        ) {
          group.opacity(enabled ? REDUCED_OPACITY : NORMAL_OPACITY);
          // Check if object is locked before enabling drag
          // if (!enabled && this.lockedObjects.has(roomId)) {
          group.draggable(false);
          // } else {
          //   group.draggable(!enabled);
          // }
        }
      }
    });

    // Redraw the layer to apply changes
    this.mainLayer?.batchDraw();
  }
  public setRoomsOpacity(opacity: number) {
    if (!this.groups.rooms) {
      console.warn('[FloorPlanViewer] Room groups not initialized');
      return;
    }

    // Get all children groups in the rooms group
    const roomGroups = this.groups.rooms.getChildren();
    const roomHandler = RoomHandler.getInstance();

    roomGroups.forEach((group) => {
      if (group instanceof Konva.Group) {
        const roomId = group.id();
        const roomEntity = roomHandler.getEntity(roomId);
        if (
          roomEntity &&
          (roomEntity.attributes.type === 'scan' || roomEntity.type === 'scan')
        ) {
          group.opacity(opacity);
        }
      }
    });
    this.mainLayer?.batchDraw();
  }
  public setObjectsBlockingMode(enabled: boolean): void {
    const handlers = [
      RoomHandler.getInstance(),
      FittingHandler.getInstance(),
      StairHandler.getInstance(),
      EquipmentHandler.getInstance(),
      ElectricalHandler.getInstance(),
      VentilationEquipmentHandler.getInstance(),
      ObjectHandler.getInstance(),
      WallHandler.getInstance(),
      ShapeHandler.getInstance(),
      FloorContainerHandler.getInstance(),
    ];

    handlers.forEach((handler) => {
      // Set draggable for all entities in each handler
      handler.setEntitiesDraggable(!enabled);
      const entities = (handler as any).entities?.items || [];
      entities.forEach((entity: any) => {
        if (entity.group) {
          if (enabled) {
            // Blocking mode: disable drag, keep click
            entity.group.draggable(false);
            entity.group.listening(false); // Keep listening for click

            // Remove hover effects
            entity.group.off('mouseenter mouseleave dragmove');
          } else {
            // Normal mode: restore all events
            entity.group.draggable(true);
            entity.group.listening(true);
          }
        }
      });
    });

    // Also disable the groups as a fallback
    Object.values(this.groups).forEach((group) => {
      group.draggable(!enabled);
      group.listening(!enabled);
    });

    // Re-apply locks for objects in lockedObjects map
    this.lockedObjects.forEach((category, objectId) => {
      this.setObjectBlockingMode(objectId, true, category);
    });

    this.mainLayer?.batchDraw();
  }

  /**
   * Set blocking mode for a specific object
   * @param objectId - The ID of the object to block/unblock
   * @param enabled - true to block (disable interaction), false to unblock
   */
  /**
   * Get the handler instance for a specific category
   */
  private getHandlerByCategory(category: Category): any {
    switch (category) {
      case Category.ROOM:
        return RoomHandler.getInstance();
      case Category.FITTING:
      case Category.WINDOW:
      case Category.DOOR:
      case Category.OPENING:
        return FittingHandler.getInstance();
      case Category.STAIR:
        return StairHandler.getInstance();
      case Category.EQUIPMENT:
        return EquipmentHandler.getInstance();
      case Category.ELECTRICAL:
        return ElectricalHandler.getInstance();
      case Category.VENTILATION_EQUIPMENT:
        return VentilationEquipmentHandler.getInstance();
      case Category.OBJECT:
        return ObjectHandler.getInstance();
      case Category.WALL:
        return WallHandler.getInstance();
      case Category.FLOOR_CONTAINER:
        return FloorContainerHandler.getInstance();
      case Category.PILLAR:
        return PillarHandler.getInstance();
      case Category.DRAFT:
        return DraftHandler.getInstance();
      default:
        if (FloorPlanViewer.isShapeCategory(category)) {
          return ShapeHandler.getInstance();
        }
        return null;
    }
  }
  static isShapeCategory(category: Category): boolean {
    const shapeType = category.toString();
    switch (shapeType) {
      case ShapeType.CIRCLE_FILL:
      case ShapeType.RECT_STROKE:
      case ShapeType.RECT_FILL:
      case ShapeType.CIRCLE_STROKE:
      case ShapeType.CIRCLE_FILL:
      case ShapeType.OVAL_STROKE:
      case ShapeType.OVAL_FILL:
      case ShapeType.TRIANGLE_STROKE:
      case ShapeType.TRIANGLE_FILL:
      case ShapeType.LINE:
      case ShapeType.ARROW:
      case ShapeType.TEXT:
      case ShapeType.FREE_DRAW:
        return true;
      default:
        return false;
    }
  }
  public setSelectedElementId(id: string | null): void {
    this.selectedElementId = id;
  }

  public deleteElement(
    selectedElementId: string,
    selectedElementType: Category
  ): boolean {
    let success = false;
    let handler: any = null;
    let entity: any = null;

    switch (selectedElementType) {
      case Category.ROOM:
        handler = RoomHandler.getInstance();
        break;
      case Category.STAIR:
        handler = StairHandler.getInstance();
        break;
      case Category.EQUIPMENT:
        handler = EquipmentHandler.getInstance();
        break;
      case Category.VENTILATION_EQUIPMENT:
        handler = VentilationEquipmentHandler.getInstance();
        break;
      case Category.ELECTRICAL:
        handler = ElectricalHandler.getInstance();
        break;
      case Category.FITTING:
      case Category.WINDOW:
      case Category.DOOR:
        handler = FittingHandler.getInstance();
        break;
      case Category.PILLAR:
        handler = PillarHandler.getInstance();
        break;
      case Category.WALL:
        handler = WallHandler.getInstance();
        break;
      case Category.OBJECT:
        handler = ObjectHandler.getInstance();
        break;
      default:
        if (FloorPlanViewer.isShapeCategory(selectedElementType)) {
          handler = ShapeHandler.getInstance();
        }
        break;
    }

    if (handler) {
      entity = handler.getEntity(selectedElementId);
      if (entity) {
        const command = new DeleteEntityCommand(handler, entity);
        Invoker.getInstance().setCommand(command);
        Invoker.getInstance().executeCommand();
        success = true;
      }
    }

    return success;
  }

  public removeElement(
    selectedElementId: string,
    selectedElementType: Category
  ): boolean {
    let success = false;
    let handler: any = null;
    let entity: any = null;

    switch (selectedElementType) {
      case Category.ROOM:
        handler = RoomHandler.getInstance();
        break;
      case Category.STAIR:
        handler = StairHandler.getInstance();
        break;
      case Category.EQUIPMENT:
        handler = EquipmentHandler.getInstance();
        break;
      case Category.VENTILATION_EQUIPMENT:
        handler = VentilationEquipmentHandler.getInstance();
        break;
      case Category.ELECTRICAL:
        handler = ElectricalHandler.getInstance();
        break;
      case Category.FITTING:
      case Category.WINDOW:
      case Category.DOOR:
        handler = FittingHandler.getInstance();
        break;
      case Category.PILLAR:
        handler = PillarHandler.getInstance();
        break;
      case Category.WALL:
        handler = WallHandler.getInstance();
        break;
      case Category.OBJECT:
        handler = ObjectHandler.getInstance();
        break;
      default:
        if (FloorPlanViewer.isShapeCategory(selectedElementType)) {
          handler = ShapeHandler.getInstance();
        }
        break;
    }

    if (handler) {
      entity = handler.getEntity(selectedElementId);
      if (entity) {
        const command = new RemoveEntityCommand(handler, entity);
        Invoker.getInstance().setCommand(command);
        Invoker.getInstance().executeCommand();
        success = true;
      }
    }

    return success;
  }
  public isObjectLocked(objectId: string, category?: Category): boolean {
    let handler;
    if (category) {
      handler = this.getHandlerByCategory(category);
    }

    if (handler) {
      const entity = handler.getEntity(objectId);
      if (entity && (entity as any).group) {
        return !(entity as any).group.draggable();
      }
    } else {
      console.warn(
        '[FloorPlanViewer] No handler found for category:',
        category
      );
    }
    return false;
  }

  /**
   * Set blocking mode for a specific object
   * @param objectId - The ID of the object to block/unblock
   * @param enabled - true to block (disable interaction), false to unblock
   * @param category - Optional category to optimize lookup
   */
  public setObjectBlockingMode(
    objectId: string,
    enabled: boolean,
    category?: Category
  ): void {
    if (category) {
      const handler = this.getHandlerByCategory(category);
      if (handler) {
        const entity = handler.getEntity(objectId);
        if (entity && (entity as any).group) {
          const group = (entity as any).group as Konva.Group;

          if (enabled) {
            // Add to locked objects map
            this.lockedObjects.set(objectId, category);
            // Set entity locked property
            if (entity) (entity as any).locked = true;

            // Blocking mode: disable drag, keep click (listening)
            group.draggable(false);
            group.listening(true);

            // Remove hover effects to indicate it's not "active" for standard interactions
            // But we keep click events working via listening(true)
            group.off('mouseenter mouseleave dragmove');

            // Optional: reset cursor
            group.on('mouseenter.lock', () => {
              const stage = this.getStage();
              if (stage) stage.container().style.cursor = 'default';
            });
            group.on('mouseleave.lock', () => {
              const stage = this.getStage();
              if (stage) stage.container().style.cursor = 'default';
            });

            // If there's an active transformer for this object, destroy it
            // We can do this by calling refreshTransformer on the handler
            // which will check the lock state and update accordingly
            // Verify params for debugging
            console.log(
              '[FloorPlanViewer] Checking refreshTransformer condition (LOCKING):',
              {
                hasMethod: 'refreshTransformer' in handler,
                handlerName: handler.constructor.name,
                selectedIdInViewer: this.selectedElementId,
                objectIdParam: objectId,
                isMatch: this.selectedElementId === objectId,
              }
            );

            if ('refreshTransformer' in handler) {
              if (this.selectedElementId === objectId) {
                (handler as any).refreshTransformer();
              } else {
                console.warn(
                  '[FloorPlanViewer] Object locked but not currently selected in Viewer??',
                  {
                    viewerSelected: this.selectedElementId,
                    target: objectId,
                  }
                );
                (handler as any).refreshTransformer();
              }
            } else {
              console.warn(
                '[FloorPlanViewer] Handler missing refreshTransformer!',
                handler
              );
            }

            // [RoomNode Visibility] Hide nodes when locked
            if ('setRoomNodesVisibility' in handler) {
              (handler as any).setRoomNodesVisibility(objectId, false);
            }
          } else {
            // Remove from locked objects map
            this.lockedObjects.delete(objectId);
            // Set entity locked property
            if (entity) (entity as any).locked = false;

            // Normal mode: restore all events
            group.draggable(true);
            group.listening(true);

            // Remove our improved lock cursor handlers
            group.off('mouseenter.lock mouseleave.lock');

            // Note: We need to re-render the entity to restore original event listeners (click, hover, etc.)
            // because we stripped them with .off() earlier.
            if ('render' in handler) {
              console.log(
                '[FloorPlanViewer] Re-rendering entity to restore events (UNLOCKING):',
                objectId
              );
              (handler as any).render(entity);
            }

            // Immediately refresh transformer to show it
            if ('refreshTransformer' in handler) {
              console.log(
                '[FloorPlanViewer] Refreshing transformer after unlock:',
                objectId
              );
              (handler as any).refreshTransformer();
            }

            // Note: Original mouseenter/mouseleave events from Handler.render()
            // might need a re-render to be fully restored if they were removed via .off().
            // However, usually just setting draggable(true) enables the core interaction.
            // If specific hover effects are missing, we might need to trigger a re-render for this entity.

            // Restore transformer if selected
            if (
              'refreshTransformer' in handler &&
              this.selectedElementId === objectId
            ) {
              (handler as any).refreshTransformer();
            }

            // [RoomNode Visibility] Restore nodes if unlocked AND selected
            if (
              'setRoomNodesVisibility' in handler &&
              this.selectedElementId === objectId
            ) {
              (handler as any).setRoomNodesVisibility(objectId, true);
            }
          }
        }
      }
      this.mainLayer?.batchDraw();
    }
  }
  public calculateConvexConcaveAngle(): Map<string, RoomAngleInfo> {
    const roomAngleMap = new Map<string, RoomAngleInfo>();

    const rooms = this.floorPlan?.entities.getByCategory(Category.ROOM);

    if (!rooms || rooms.length === 0) {
      console.warn('[calculateConvexConcaveAngle] No rooms found');
      return roomAngleMap;
    }

    rooms.forEach((room) => {
      const roomEntity = room as RoomEntity;

      // Option 1: Use local polygon (no transform applied)
      // const localPoints: Point3D[] = roomEntity.polygon.map(p => ({
      //   x: p.x,
      //   y: p.y,
      //   z: 0
      // }));

      // Option 2: Use world polygon (with transform applied)
      // If room has been moved/rotated, use this instead
      const worldPolygon = MathUtils.applyTransform(
        roomEntity.polygon,
        roomEntity.transform
      );
      const worldPoints: Point3D[] = worldPolygon.map((p) => ({
        x: p.x,
        y: p.y,
        z: 0,
      }));

      // Choose which points to use
      const pointsToAnalyze = worldPoints; // or localPoints

      if (pointsToAnalyze.length < 3) {
        console.warn(`[Room ${roomEntity.identifier}] Not enough points`);
        return;
      }

      try {
        const vertexInfo = this.calculatePolygonAngles(pointsToAnalyze);

        // Calculate convex and concave counts
        const convexVertices = vertexInfo.filter((v) => v.type === 'convex');
        const concaveVertices = vertexInfo.filter((v) => v.type === 'concave');

        // Create room angle info object
        const roomAngleInfo: RoomAngleInfo = {
          roomId: roomEntity.identifier,
          roomName: roomEntity.name || roomEntity.attributes?.name,
          totalVertices: vertexInfo.length,
          convexCount: convexVertices.length,
          concaveCount: concaveVertices.length,
          vertices: vertexInfo,
        };

        // Add to map
        roomAngleMap.set(roomEntity.identifier, roomAngleInfo);
      } catch (error) {
        console.error(`[Room ${roomEntity.identifier}] Error:`, error);
      }
    });

    return roomAngleMap;
  }

  private calculatePolygonAngles(points: Point3D[]): VertexInfo[] {
    // 1. Convert to 2D Points (ignoring Z)
    const polygon: Point2D[] = points.map((p) => ({ x: p.x, y: p.y }));
    const n = polygon.length;

    if (n < 3) throw new Error('A polygon must have at least 3 points.');

    // 2. Detect Winding Order using Signed Area
    // Area > 0 usually implies CCW (depending on coord system), < 0 implies CW.
    // We strictly use this to normalize orientation later.
    let signedArea = 0;
    for (let i = 0; i < n; i++) {
      const p1 = polygon[i];
      const p2 = polygon[(i + 1) % n];
      signedArea += (p2.x - p1.x) * (p2.y + p1.y);
    }

    // In standard math (Y up), SignedArea < 0 is CCW.
    // However, we just need consistency. We will calculate angles
    // and verify their sum equals (n-2)*180.
    const isClockwise = signedArea > 0;

    const results: VertexInfo[] = [];
    let angleSum = 0;

    // 3. Calculate Angles
    for (let i = 0; i < n; i++) {
      const p_curr = polygon[i];
      // Handle wrapping for prev/next points
      const p_prev = polygon[(i - 1 + n) % n];
      const p_next = polygon[(i + 1) % n];

      // Create vectors relative to current point
      // Vector pointing to Previous
      const v1 = { x: p_prev.x - p_curr.x, y: p_prev.y - p_curr.y };
      // Vector pointing to Next
      const v2 = { x: p_next.x - p_curr.x, y: p_next.y - p_curr.y };

      // Calculate angles using atan2 (returns -PI to PI)
      const ang1 = Math.atan2(v1.y, v1.x);
      const ang2 = Math.atan2(v2.y, v2.x);

      // Calculate the difference (sweep)
      let angleRad = ang2 - ang1;

      // Normalize to [0, 2PI]
      if (angleRad < 0) angleRad += 2 * Math.PI;

      // Convert to degrees
      let angleDeg = angleRad * (180 / Math.PI);

      // 4. Winding Correction
      // If the polygon is Clockwise, the standard sweep (Counter-Clockwise)
      // calculates the EXTERIOR angle. We need to flip it.
      // If it is CCW, the sweep is correct (Interior).
      if (isClockwise) {
        angleDeg = 360 - angleDeg;
      }

      results.push({
        index: i,
        point: p_curr,
        // Round to 2 decimal places for cleanliness
        angleDegrees: Math.round(angleDeg * 100) / 100,
        type: angleDeg <= 180 ? 'convex' : 'concave',
      });

      angleSum += angleDeg;
    }

    // 5. Final Safety Check (Geometry Verification)
    // The sum of interior angles must equal (n - 2) * 180.
    // If we calculated exterior angles by mistake (due to coordinate system ambiguity),
    // the sum would be (n + 2) * 180. In that case, we flip all results.
    const expectedSum = (n - 2) * 180;

    // Allow small floating point margin of error (e.g., 1.0 degree total)
    if (Math.abs(angleSum - expectedSum) > 1.0) {
      // We actually calculated the exterior angles; invert them.
      results.forEach((r) => {
        r.angleDegrees = 360 - r.angleDegrees;
        r.type = r.angleDegrees <= 180 ? 'convex' : 'concave';
      });
    }

    return results;
  }
  /**
   * Handle room drawn event
   * Refactored to follow Shape Flow pattern: handle logic here instead of in Page2D
   */
  private handleRoomDrawn(payload: CreatedRoomPayload): void {
    console.log('[FloorPlanViewer] handleRoomDrawn called with payload:', {
      hasRoomEntity: !!payload.roomEntity,
      mode: payload.mode,
      hasPolygon: !!payload.polygon,
      hasRawRoomData: !!payload.rawRoomData,
    });

    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    // Validate payload
    if (!payload.roomEntity) {
      console.error('[FLOORPLANVIEWER] ERROR: Payload missing roomEntity!');
      return;
    }

    // Reset stored overlap state before drawing new room
    this._overlapHighlightRoomId = null;
    this._overlapHighlightData = null;

    // Branch logic if split mode is active
    if (this._isSplitMode) {
      this.handleSplitRoomDrawn(payload);
      return;
    }

    // Add room to floor plan model
    const result = this.floorPlan.addRoomFromPayload(payload.roomEntity);

    // Handle based on result
    if (result.roomEntity) {
      // Setup RoomHandler context (lazy init - chỉ setup một lần nếu chưa có)
      const roomHandler = RoomHandler.getInstance();
      if (!roomHandler.isContextReady()) {
        const roomsGroup = this.getRoomsGroup();
        const mainLayer = this.getMainLayer();

        roomHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          roomsGroup,
          mainLayer
        );
        console.log('[FloorPlanViewer] RoomHandler context initialized');
      }

      // Sync TẤT CẢ entities từ FloorPlan vào RoomHandler để đảm bảo tất cả rooms được render
      const roomEntities = this.floorPlan.getRoomEntities();
      const handlerEntities = (roomHandler as any).entities;
      if (handlerEntities) {
        // Sync tất cả rooms từ floorPlan vào handler (không chỉ room mới)
        roomEntities.forEach((roomEntity) => {
          const existingRoom = handlerEntities.items?.find(
            (r: any) => r.identifier === roomEntity.identifier
          );
          if (!existingRoom) {
            roomHandler.addEntity(roomEntity);
            console.log(
              '[FloorPlanViewer] Synced room to RoomHandler:',
              roomEntity.identifier
            );
          }
        });
      }

      // Render tất cả room entities (bao gồm cả rooms cũ và mới)
      roomHandler.renderAll();

      // Nếu đang ở chế độ vẽ, disable lại draggable cho tất cả entities
      // Vì renderAll() có thể set draggable(true) khi tạo group mới
      if (this.currentRoomDrawMode !== DrawMode.NONE) {
        this.setAllEntitiesDraggable(false);
      }

      // Convert roomEntity to JSON format (transform đã được revert trong convertEntityToJson)
      const roomData = TypeUtils.convertEntityToJson(result.roomEntity);

      // Convert wallEntities to simple format for easier processing (giống room-dragged)
      const walls = result.roomEntity.wallEntities || [];
      const wallsData =
        walls.length > 0
          ? walls.map((wall) => ({
              id: wall.identifier,
              type: wall.wallType || 'existing',
              startPoint: wall.startPoint,
              endPoint: wall.endPoint,
              length: wall.length,
              thickness: wall.thickness,
              height: wall.height,
              isVisible: wall.isVisible !== undefined ? wall.isVisible : true,
              parentRoomId:
                wall.parentIdentifier || result.roomEntity?.identifier,
            }))
          : [];

      const impactAnalysis = this.calculateRoomCreationImpact(result.roomEntity);
      console.log('[FloorPlanViewer] impactAnalysis:', impactAnalysis);
      this.eventBus.emit('room-created', {
        roomEntity: result.roomEntity,
        roomId: result.roomEntity.identifier,
        mode: payload.mode,
        roomData: roomData,
        wallsData: wallsData,
        wallsCount: walls.length,
        roomTransform: result.roomEntity.transform
          ? result.roomEntity.transform.toArray()
          : null,
        roomRotation: result.roomEntity.rotation,
        overlapData: impactAnalysis.overlapData,
      });
      // Store overlap data for context menu display
      this._overlapHighlightRoomId = result.roomEntity.identifier;
      this._overlapHighlightData = impactAnalysis.overlapData.overlappingRooms;
    } else {
      console.error('[ERROR] No roomEntity was added');
    }
  }

  /**
   * Returns stored overlap data for a room populated on creation, for use in context menus.
   * Data persists until the next room is drawn.
   */
  public getOverlapDataForRoom(
    roomId: string
  ): Array<{ roomId: string; roomName: string; overlapAreaM2: number }> | null {
    if (this._overlapHighlightRoomId === roomId && this._overlapHighlightData) {
      return this._overlapHighlightData.map(({ roomId, roomName, overlapAreaM2 }) => ({
        roomId,
        roomName,
        overlapAreaM2,
      }));
    }
    return null;
  }

  /**
   * Calculates the impact of creating a new room:
   * 1. Finds all existing rooms that overlap with the new room and computes the overlap area.
   * 2. Finds all facility entities (equipment, fittings, ventilation, electrical, objects)
   *    whose center point falls inside the new room, and computes their affected footprint area.
   *
   * @param newRoom - The newly created RoomEntity
   * @returns An object with overlapping rooms, affected facilities, and total affected area.
   */
  /**
   * Listens for all room mutation events (move, resize, node-edit, merge, split)
   * and re-calculates the room's overlap/facility impact, emitting `room-impact-updated`.
   */
  private setupRoomImpactListeners(): void {
    const getRoomEntity = (roomId: string): RoomEntity | undefined =>
      this.floorPlan?.getRoomEntities().find(r => r.identifier === roomId);

    const emitImpact = (roomEntity: RoomEntity, trigger: string): void => {
      if (!this.floorPlan) return;
      const impact = this.calculateRoomCreationImpact(roomEntity);
      this.eventBus.emit('room-impact-updated', {
        trigger,
        roomId: roomEntity.identifier,
        overlapData: impact.overlapData,
      });
    };

    // Room moved (drag)
    this.eventBus.on('room-dragged', (payload: any) => {
      const roomId: string | undefined = payload.roomData?.annotation?.identifier;
      if (!roomId) return;
      const roomEntity = getRoomEntity(roomId);
      if (roomEntity) emitImpact(roomEntity, 'room-dragged');
    });

    // Room resized (transformer handles)
    this.eventBus.on('room-resized', (payload: any) => {
      const roomId: string | undefined = payload.roomId;
      if (!roomId) return;
      const roomEntity = getRoomEntity(roomId);
      if (roomEntity) emitImpact(roomEntity, 'room-resized');
    });

    // Room node (vertex) edited
    this.eventBus.on('room-node-dragged', (payload: any) => {
      const roomId: string | undefined = payload.roomId;
      if (!roomId) return;
      const roomEntity = getRoomEntity(roomId);
      if (roomEntity) emitImpact(roomEntity, 'room-node-dragged');
    });

    // Room merged — recalculate for the resulting merged room
    this.eventBus.on('room-merged', (payload: any) => {
      const roomId: string | undefined = payload.roomData?.annotation?.identifier;
      if (!roomId) return;
      const roomEntity = getRoomEntity(roomId);
      if (roomEntity) emitImpact(roomEntity, 'room-merged');
    });

    // Room split — recalculate for each resulting room
    this.eventBus.on('room-split', (payload: any) => {
      const resultRoomData: NewFormatItem[] = payload.resultRoomData ?? [];
      for (const item of resultRoomData) {
        const roomId: string | undefined = item.annotation?.identifier;
        if (!roomId) continue;
        const roomEntity = getRoomEntity(roomId);
        if (roomEntity) emitImpact(roomEntity, 'room-split');
      }
    });
  }

  private calculateRoomCreationImpact(newRoom: RoomEntity): {
    overlapData: {
      overlappingRooms: Array<{ roomId: string; roomName: string; overlapAreaM2: number; intersectionPolygon: Point2D[] }>;
      affectedFacilities: Array<{ id: string; name: string; category: string; areaM2: number; parentRoomId: string; data: NewFormatItem | undefined }>;
      totalAffectedFacilityAreaM2: number;
      uncoveredWalls: Array<{ wallId: string; parentRoomId: string; parentRoomName: string; wallLengthM: number; thicknessM: number; estimatedAreaM2: number; startPoint: Point2D; endPoint: Point2D }>;
      totalUncoveredWallAreaM2: number;
    };
  } {
    const emptyResult = {
      overlapData: {
        overlappingRooms: [],
        affectedFacilities: [],
        totalAffectedFacilityAreaM2: 0,
        uncoveredWalls: [],
        totalUncoveredWallAreaM2: 0,
      },
    };

    if (!newRoom.polygon || newRoom.polygon.length < 3) return emptyResult;

    // Compute world-space polygon of the new room
    const newWorldPolygon: Point2D[] = newRoom.transform
      ? MathUtils.applyTransform(newRoom.polygon, newRoom.transform)
      : [...newRoom.polygon];

    if (newWorldPolygon.length < 3) return emptyResult;

    const threshold = 0.1;

    // --- 1. Find overlapping existing rooms ---
    const allRooms = this.floorPlan.getRoomEntities();
    const overlappingRooms: Array<{ roomId: string; roomName: string; overlapAreaM2: number; intersectionPolygon: Point2D[] }> = [];

    for (const room of allRooms) {
      if (room.identifier === newRoom.identifier) continue;
      if ((room as any).isRemoved) continue;
      if (!room.polygon || room.polygon.length < 3) continue;

      const existingWorldPolygon: Point2D[] = room.transform
        ? MathUtils.applyTransform(room.polygon, room.transform)
        : [...room.polygon];

      const splitResult = MathUtils.splitPolygons(existingWorldPolygon, newWorldPolygon, threshold);
      if (splitResult.intersection && splitResult.intersection.length >= 3) {
        const overlapAreaM2 = MathUtils.calculateAreaInSquareMeters(splitResult.intersection);
        overlappingRooms.push({
          roomId: room.identifier,
          roomName: room.name,
          overlapAreaM2,
          intersectionPolygon: splitResult.intersection,
        });
      }
    }

    // --- 2. Find facility entities whose bounding polygon overlaps the new room ---
    // For each entity, compute its rotated bounding-box rectangle (4 corners) and
    // check for actual polygon intersection with the new room. Falls back to
    // center-point test when the entity has no dimensions (width/height = 0).
    const affectedFacilities: Array<{
      id: string;
      name: string;
      category: string;
      areaM2: number;
      parentRoomId: string;
      data: NewFormatItem | undefined;
    }> = [];

    /**
     * Build the 4-corner rotated bounding box polygon of a facility entity in METER space.
     * Entity.center and entity.width/height are stored in canvas-pixel units (meters × SCALE),
     * so we divide by SCALE to match the room polygon coordinate space (meters).
     */
    const FACILITY_SCALE = newRoom.scale || 100;
    const getEntityBBoxPolygon = (entity: any): Point2D[] | null => {
      const halfW = (entity.width ?? 0) / 2 / FACILITY_SCALE;
      const halfH = (entity.height ?? 0) / 2 / FACILITY_SCALE;
      if (halfW === 0 || halfH === 0) return null; // no dimensions → use center point
      const cx: number = entity.center.x / FACILITY_SCALE;
      const cy: number = entity.center.y / FACILITY_SCALE;
      const angle = ((entity.rotation ?? 0) * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const localCorners: Point2D[] = [
        { x: -halfW, y: -halfH },
        { x:  halfW, y: -halfH },
        { x:  halfW, y:  halfH },
        { x: -halfW, y:  halfH },
      ];
      return localCorners.map(({ x, y }) => ({
        x: cx + x * cos - y * sin,
        y: cy + x * sin + y * cos,
      }));
    };

    const facilityHandlers: Array<{ handler: any; category: string }> = [
      { handler: EquipmentHandler.getInstance(), category: 'equipment' },
      { handler: FittingHandler.getInstance(), category: 'fitting' },
      { handler: VentilationEquipmentHandler.getInstance(), category: 'ventilation' },
      { handler: ElectricalHandler.getInstance(), category: 'electrical' },
      { handler: ObjectHandler.getInstance(), category: 'object' },
      { handler: StairHandler.getInstance(), category: 'stair' },
    ];

    for (const { handler, category } of facilityHandlers) {
      const items: any[] = (handler as any).entities?.items ?? [];

      for (const entity of items) {
        if (!entity.center) continue;
        if ((entity as any).isRemoved) continue;

        let overlaps = false;
        const bboxPoly = getEntityBBoxPolygon(entity);

        if (bboxPoly && bboxPoly.length >= 3) {
          // Use polygon intersection — entity overlaps if the intersection has area
          const splitResult = MathUtils.splitPolygons(bboxPoly, newWorldPolygon, 0.001);
          overlaps = !!(splitResult.intersection && splitResult.intersection.length >= 3);
        } else {
          // Fallback: center-point test for dimensionless entities (also divide by SCALE)
          const centerM: Point2D = {
            x: entity.center.x / FACILITY_SCALE,
            y: entity.center.y / FACILITY_SCALE,
          };
          overlaps = MathUtils.isPointInPolygon(centerM, newWorldPolygon);
        }

        if (overlaps) {
          affectedFacilities.push({
            id: entity.identifier,
            name: entity.name ?? '',
            category,
            areaM2: (entity.width ?? 0) * (entity.height ?? 0) / (FACILITY_SCALE * FACILITY_SCALE),
            parentRoomId: entity.parentIdentifier ?? '',
            data: TypeUtils.convertEntityToJson(entity),
          });
        }
      }
    }

    const totalAffectedFacilityAreaM2 = affectedFacilities.reduce(
      (sum, f) => sum + f.areaM2,
      0
    );

    // --- 3. Find wall segments from existing rooms whose center falls inside the new room ---
    // These wall segments form the physical "wall zone" that accounts for the uncovered area
    // (new room area - sum of overlapping room areas = wall/gap zone).
    const SCALE = newRoom.scale || 100;
    const uncoveredWalls: Array<{
      wallId: string;
      parentRoomId: string;
      parentRoomName: string;
      wallLengthM: number;
      thicknessM: number;
      estimatedAreaM2: number;
      startPoint: Point2D;
      endPoint: Point2D;
    }> = [];

    for (const room of allRooms) {
      if (room.identifier === newRoom.identifier) continue;
      if ((room as any).isRemoved) continue;
      if (!room.wallEntities || room.wallEntities.length === 0) continue;

      for (const wall of room.wallEntities) {
        if (!wall.isVisible) continue;
        // wall.center is world-space (set in addExternalWalls from worldPolygon)
        if (MathUtils.isPointInPolygon(wall.center, newWorldPolygon)) {
          const thicknessM = wall.thickness / SCALE;
          const estimatedAreaM2 = wall.length * thicknessM;
          uncoveredWalls.push({
            wallId: wall.identifier,
            parentRoomId: room.identifier,
            parentRoomName: room.name,
            wallLengthM: wall.length,
            thicknessM,
            estimatedAreaM2,
            startPoint: wall.startPoint,
            endPoint: wall.endPoint,
          });
        }
      }
    }

    const totalUncoveredWallAreaM2 = uncoveredWalls.reduce((sum, w) => sum + w.estimatedAreaM2, 0);

    console.log('[FloorPlanViewer] Room creation impact analysis:', {
      newRoomId: newRoom.identifier,
      overlappingRoomsCount: overlappingRooms.length,
      overlappingRooms,
      affectedFacilitiesCount: affectedFacilities.length,
      totalAffectedFacilityAreaM2,
      uncoveredWallsCount: uncoveredWalls.length,
      totalUncoveredWallAreaM2,
    });

    return {
      overlapData: { overlappingRooms, affectedFacilities, totalAffectedFacilityAreaM2, uncoveredWalls, totalUncoveredWallAreaM2 },
    };
  }

  private handleSplitRoomDrawn(payload: CreatedRoomPayload): void {
    if (!this.floorPlan || !payload.roomEntity) return;

    const newRoom = payload.roomEntity;
    const poly1 = newRoom.polygon;

    if (!poly1 || poly1.length < 3) return;

    // Find all existing rooms that overlap with the new room
    const existingRooms = this.floorPlan.getRoomEntities();
    const overlappedRooms: RoomEntity[] = [];

    const roomHandler = RoomHandler.getInstance();
    const threshold = (roomHandler as any).ADJACENCY_THRESHOLD || 0.1;

    for (const room of existingRooms) {
      // Don't check against itself just in case
      if (room.identifier === newRoom.identifier) continue;

      // Skip rooms that are already "deleted" or "faded"
      if (room.isRemoved || (room.group && room.group.listening() === false))
        continue;

      const poly2 = room.getPolygonPoints();
      if (!poly2 || poly2.length < 3) continue;

      const splitResult = MathUtils.splitPolygons(poly2, poly1, threshold);
      if (splitResult.intersection && splitResult.intersection.length >= 3) {
        overlappedRooms.push(room);
      }
    }

    if (overlappedRooms.length > 0) {
      // Temporarily add new room to allow command pattern execution
      this.floorPlan.addRoomFromPayload(newRoom);
      roomHandler.addEntity(newRoom);

      (roomHandler as any).selectedRooms.clear();
      (roomHandler as any).selectedRoomGroups.clear();
      (roomHandler as any).firstSelectedRoomId = null;
      (roomHandler as any).selectedRoomCluster.clear();

      for (const room of overlappedRooms) {
        (roomHandler as any)._selectRoomForCluster(room);
      }
      (roomHandler as any)._selectRoomForCluster(newRoom);

      const splitResultRooms = roomHandler.createSplitRooms();

      if (splitResultRooms) {
        console.log(
          '[FloorPlanViewer] Split successful via mode',
          splitResultRooms
        );
        const flattenedData =
          this.floorPlan.getFlattenedActiveElementsForViewer();
        this.loadData(flattenedData as Parameters<typeof this.loadData>[0]);
        this.render(true);
      } else {
        console.warn('[FloorPlanViewer] Split room creation failed.');
        roomHandler.deleteRoomWithIdChange(newRoom.identifier);
        this.floorPlan.deleteEntity(newRoom);
      }
    } else {
      console.log(
        '[FloorPlanViewer] No overlap found, falling back to normal draw.'
      );
      // Add room to floor plan model normally
      const result = this.floorPlan.addRoomFromPayload(newRoom);

      if (!result.roomEntity) {
        console.error(
          '[FloorPlanViewer] Failed to add room to FloorPlan model.'
        );
        return;
      }

      if (!roomHandler.isContextReady()) {
        const roomsGroup = this.getRoomsGroup();
        const mainLayer = this.getMainLayer();
        roomHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          roomsGroup,
          mainLayer
        );
      }

      const handlerEntities = (roomHandler as any).entities;
      if (handlerEntities) {
        roomHandler.addEntity(result.roomEntity);
      }
      roomHandler.renderAll();

      if (this.currentRoomDrawMode !== DrawMode.NONE) {
        this.setAllEntitiesDraggable(false);
      }

      const roomData = TypeUtils.convertEntityToJson(result.roomEntity);
      const walls = result.roomEntity.wallEntities || [];
      const wallsData =
        walls.length > 0
          ? walls.map((wall: any) => ({
              id: wall.identifier,
              type: wall.wallType || 'existing',
              startPoint: wall.startPoint,
              endPoint: wall.endPoint,
              length: wall.length,
              thickness: wall.thickness,
              height: wall.height,
              isVisible: wall.isVisible !== undefined ? wall.isVisible : true,
              parentRoomId:
                wall.parentIdentifier || result.roomEntity?.identifier,
            }))
          : [];

      const impactAnalysis = this.calculateRoomCreationImpact(result.roomEntity);
      console.log('[FloorPlanViewer] impactAnalysis:', impactAnalysis);
      this.eventBus.emit('room-created', {
        roomEntity: result.roomEntity,
        roomId: result.roomEntity.identifier,
        mode: payload.mode,
        roomData: roomData,
        wallsData: wallsData,
        wallsCount: walls.length,
        roomTransform: result.roomEntity.transform
          ? result.roomEntity.transform.toArray()
          : null,
        roomRotation: result.roomEntity.rotation,
        overlapData: impactAnalysis.overlapData,
      });
      // Store overlap data for context menu display
      this._overlapHighlightRoomId = result.roomEntity.identifier;
      this._overlapHighlightData = impactAnalysis.overlapData.overlappingRooms;
    }
  }

  /**
   * Handle structure (wall) drawn event
   * Refactored to follow Shape Flow pattern: handle logic here instead of in Page2D
   */
  private handleStructureDrawn(entity: StructureEntity): void {
    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    // Extract entity - simplified as CreateConfig now returns Entity directly

    if (!entity) {
      console.warn('[STRUCTURE] No entity found to add');
      return;
    }

    console.log('[STRUCTURE] Adding structure entity to FloorPlan:', entity);
    this.floorPlan.addEntityFromPayload(entity);

    // Reload and render
    const flattenedData = this.floorPlan.getFlattenedActiveElementsForViewer();
    this.loadData(flattenedData as Parameters<typeof this.loadData>[0]);
    this.render(true);
    // Disable structure drawing
    this.disableStructureDrawing();

    // Emit event for React component (with simplified payload)
    const structureData = TypeUtils.convertEntityToJson(entity);
    this.eventBus.emit('structure-created', {
      entity,
      structureId: entity.identifier,
      structureData: structureData,
      isCreated: true,
      structureType: entity.category,
    });
  }

  /**
   * Handle wall drawn event
   * Wall được vẽ bằng PointDrawingHelper với 2 điểm
   */
  private handleWallDrawn(payload: any): void {
    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    // Payload từ createPointWallConfig có wallEntity và wallData
    const wallEntity = payload.wallEntity || payload.element?.wallEntity;
    const wallData =
      payload.wallData || payload.element?.wallData || payload.element;

    if (!wallEntity && !wallData) {
      console.warn('[WALL] No wall entity or data in payload');
      return;
    }

    console.log('[WALL] Wall drawn:', { wallEntity, wallData });

    // Add wall entity vào floorPlan nếu có
    if (wallEntity) {
      this.floorPlan.entities.add(wallEntity);
      console.log('[WALL] Added wall to floorPlan:', wallEntity.identifier);
    }

    // Setup WallHandler context nếu chưa có
    const wallHandler = WallHandler.getInstance();
    if (!wallHandler.isContextReady()) {
      if (this.mainLayer && this.groups.furniture) {
        wallHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );
        console.log('[WALL] WallHandler context initialized');
      }
    }

    // Sync wall entity từ floorPlan vào WallHandler để render
    if (wallEntity) {
      const existingWall = wallHandler.getEntity(wallEntity.identifier);
      if (!existingWall) {
        wallHandler.addEntity(wallEntity);
        wallHandler.render(wallEntity);
        console.log(
          '[WALL] Synced wall to WallHandler:',
          wallEntity.identifier
        );
      }
    }

    // Reload and render để đảm bảo tất cả entities được sync
    const flattenedData = this.floorPlan.getFlattenedActiveElementsForViewer();
    this.loadData(flattenedData as Parameters<typeof this.loadData>[0]);
    this.render(true);

    // Disable wall drawing sau khi vẽ xong
    this.disableStructureDrawing();

    // Emit event for React component
    this.eventBus.emit('wall-created', {
      wallEntity: wallEntity,
      wallData: wallData,
      wallId: wallData?.identifier || wallEntity?.identifier,
    });
  }

  /**
   * Handle facility drawn event
   * Refactored to follow Shape Flow pattern: handle logic here instead of in Page2D
   */
  private handleFacilityDrawn(payload: any): void {
    console.log('[FACILITY] handleFacilityDrawn called with payload:', payload);

    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    // Extract entity from payload.element
    // createDataCallback returns { entity, element: entity }
    // PlaceableDrawingHelper wraps it as { element: { entity, element: entity }, elementType: ... }
    const element = payload.element;
    console.log('[FACILITY] Extracted element:', element);

    // Try both paths: element.entity or element.element (for backward compatibility)
    const entity = (element?.entity || element?.element) as any;
    console.log('[FACILITY] Extracted entity:', entity);

    if (!entity) {
      console.warn('[FACILITY] No entity in payload. Payload structure:', {
        hasElement: !!payload.element,
        elementKeys: payload.element ? Object.keys(payload.element) : [],
        fullPayload: payload,
      });
      return;
    }

    const category = entity.category;
    if (!category) {
      console.warn('[FACILITY] No category in entity');
      return;
    }

    console.log('[FACILITY] handleFacilityDrawn: category=', category, {
      identifier: entity.identifier,
      name: entity.name,
    });

    // Add entity to floor plan
    this.floorPlan.addEntityFromPayload(entity);

    // Entity đã được add vào handler trong createFromPosition rồi
    // Context đã được setup trong enableFacilityDrawing rồi
    // Chỉ cần render
    this.render(true);
    // Disable facility drawing after creation
    this.disableFacilityDrawing();

    // Convert entity to JSON format (transform đã được revert trong convertEntityToJson)
    const entityData = TypeUtils.convertEntityToJson(entity);

    // Log khi convert entity to JSON để debug
    if (category === Category.STAIR) {
      console.log('[FACILITY] STAIR converted to JSON:', {
        entityId: entity.identifier,
        entityName: entity.name,
        entityData: entityData,
        hasAnnotation: !!entityData?.annotation,
        itemType: entityData?.annotation?.item_type,
        dimensions: entityData?.annotation?.dimensions,
        transform: entityData?.annotation?.transform,
      });
    } else if (category === Category.DOOR || category === Category.OPENING) {
      const entityType = category === Category.DOOR ? 'DOOR' : 'OPENING';
      console.log(`[FACILITY] ${entityType} converted to JSON:`, {
        entityId: entity.identifier,
        entityName: entity.name,
        entityData: entityData,
        hasAnnotation: !!entityData?.annotation,
        itemType: entityData?.annotation?.item_type,
        dimensions: entityData?.annotation?.dimensions,
        transform: entityData?.annotation?.transform,
      });
    }

    if (category === Category.OBJECT) {
      console.log('[FACILITY] handleFacilityDrawn: OBJECT processed', {
        entityId: entity.identifier,
        entityData: entityData,
        inFloorPlan: !!this.floorPlan.getEntityByIdentifier(entity.identifier),
      });
    }

    // Emit event for React component
    // this.eventBus.emit('facility-created', {
    //   category,
    //   entityId: entity.identifier,
    //   entityData: entityData, // Thêm entityData với format JSON (giống các event khác)
    // });

    // Log khi emit facility-created để debug - format giống RoomEntity
    if (category === Category.STAIR) {
      console.log(
        `[FloorPlanViewer] [EMIT] facility-created - Stair: ${entity.identifier || entity.name}`,
        {
          stairId: entity.identifier,
          stairName: entity.name,
          category: category,
          element_master_id: entityData?.element_master_id,
          dimensions: entityData?.annotation?.dimensions,
          transform: entityData?.annotation?.transform,
          hasAnnotation: !!entityData?.annotation,
          itemType: entityData?.annotation?.item_type,
          entityData: entityData,
        }
      );
    } else if (category === Category.DOOR || category === Category.OPENING) {
      const entityType = category === Category.DOOR ? 'Door' : 'Opening';
      const entityIdKey = category === Category.DOOR ? 'doorId' : 'openingId';
      const entityNameKey =
        category === Category.DOOR ? 'doorName' : 'openingName';
      console.log(
        `[FloorPlanViewer] [EMIT] facility-created - ${entityType}: ${entity.identifier || entity.name}`,
        {
          [entityIdKey]: entity.identifier,
          [entityNameKey]: entity.name,
          category: category,
          element_master_id: entityData?.element_master_id,
          dimensions: entityData?.annotation?.dimensions,
          transform: entityData?.annotation?.transform,
          hasAnnotation: !!entityData?.annotation,
          itemType: entityData?.annotation?.item_type,
          parentIdentifier: entityData?.annotation?.parentIdentifier,
          entityData: entityData,
        }
      );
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
        // Check if deleting a merged room (restore original rooms)
        const roomToDelete = currentFloorPlan.getEntityByIdentifier(
          this.selectedElementId
        ) as RoomEntity;

        if (roomToDelete && roomToDelete.attributes?.mergedFromRooms) {
          const originalRoomIds = roomToDelete.attributes
            .mergedFromRooms as string[];
          console.log(
            '[DELETE] Deleting merged room, restoring original rooms:',
            originalRoomIds
          );

          if (Array.isArray(originalRoomIds)) {
            originalRoomIds.forEach((id) => {
              const originalRoom = currentFloorPlan.getEntityByIdentifier(
                id
              ) as RoomEntity;
              if (originalRoom && originalRoom.group) {
                // Restore interactivity (selection only) - User request: don't reset opacity or draggable
                originalRoom.group.listening(true);

                // Force redraw layer
                originalRoom.group.getLayer()?.batchDraw();
                console.log(`[DELETE] Restored original room selection: ${id}`);
              }
            });
          }
        }

        success = currentFloorPlan.deleteRoom(this.selectedElementId);
        break;
      case 'door':
        console.log('[DOOR] Attempting to delete door from FloorPlan model...');
        // Door đã được quản lý trong entities, không cần deleteOpening nữa
        success = true; // TODO: Implement delete từ entities
        console.log('[DOOR] Delete result:', success);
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
        // Stair đã được quản lý trong entities, không cần deleteStair nữa
        success = true; // TODO: Implement delete từ entities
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
  public disableShapeDrawing(): void {
    this.enableShapeDrawing(null);
  }

  public enableShapeDrawing(shapeType: ShapeType | null): void {
    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error('Cannot initialize shape drawing: stage/layers not ready');
      return;
    }

    console.log('[enableShapeDrawing] Enable shape drawing', shapeType);

    if (!shapeType) {
      console.log('[enableShapeDrawing] Disable shape drawing');
      // Disable shape drawing và restore các settings
      this.shapeHelper?.disable();

      ShapeHandler.getInstance().setShapesListening(true);

      // Re-enable stage dragging
      if (this.stage) {
        this.stage.draggable(true);
      }

      // Re-enable room dragging

      // Clear selection
      this.selectedElementType = null;

      return;
    }

    // Disable other drawing modes (chỉ khi enable shape drawing)
    this.disableRoomDrawing();
    // this.disableEquipmentDrawing();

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
    ShapeHandler.getInstance().setShapesListening(false);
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

    // Create entity directly (no conversion needed anymore)
    // Create entity using Command Pattern (Undo/Redo support)
    const command = new CreateEntityCommand(
      ShapeHandler.getInstance(),
      shapeData,
      (handler, params) => (handler as ShapeHandler).createEntity(params)
    );
    Invoker.getInstance().setCommand(command);
    Invoker.getInstance().executeCommand();

    // Emit event for React component
    this.eventBus.emit('shape-created', {
      shapeData: convertShapeDataToJson(shapeData),
      floorPlan: this.floorPlan,
    });

    // Re-render với isUpdate=true để không gọi fitToScreen
    this.render(true);
  }

  // Handle draft drawn
  private handleDraftDrawn(draftData: IDraft): void {
    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    console.log('[FloorPlanViewer] Handling draft drawn:', draftData);

    const draftHandler = DraftHandler.getInstance();

    // Ensure context is ready
    if (
      !draftHandler.isContextReady() &&
      this.groups.drafts &&
      this.mainLayer
    ) {
      draftHandler.setRenderingContext(
        this.eventBus,
        this.scale,
        this.groups.drafts,
        this.mainLayer
      );
    }

    // Enforce single draft instance: Clear existing drafts
    draftHandler.removeAll();

    // Clear from FloorPlan entities (using items property)
    // Note: FloorPlan entities might be same ref as Handler entities if shared?
    // Usually FloorPlan aggregates.
    const existingDrafts = this.floorPlan!.entities.items.filter(
      (e) => e.category === Category.DRAFT
    );
    existingDrafts.forEach((e) => this.floorPlan!.entities.remove(e));

    // Create entity using Command Pattern
    const command = new CreateEntityCommand(
      draftHandler,
      draftData,
      (handler, params) => (handler as DraftHandler).createEntity(params)
    );
    Invoker.getInstance().setCommand(command);
    Invoker.getInstance().executeCommand();

    const entity = command.getEntity();

    if (!entity) {
      console.error('[Draft] Failed to create entity');
      return;
    }

    // Add to FloorPlan entities for persistence
    this.floorPlan.entities.add(entity);

    // Emit event
    this.eventBus.emit('draft-created', {
      draftData,
      entity,
    });

    // Re-render
    this.render(true);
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

    // Stair selection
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

        // Door đã được quản lý trong entities, không cần update openings nữa
        // TODO: Implement update position từ entities nếu cần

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
      // Show overlap highlights if the newly-created room is clicked; hide otherwise
      // (handled via entity-selected / entity-deselected in setupSelectionListeners)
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
   * Get floor plan group (Konva.Group) - dùng cho InspectionIconLayer và các layer bổ sung
   */
  getFloorPlanGroup(): Konva.Group {
    if (!this.floorPlanGroup) {
      throw new Error('Floor plan group not initialized');
    }
    return this.floorPlanGroup;
  }

  /**
   * Enable/disable chế độ chọn cụm phòng
   */
  public enableRoomClusterMode(enabled: boolean): void {
    const roomHandler = RoomHandler.getInstance();
    roomHandler.enableRoomClusterMode(enabled);
  }

  /**
   * Clear selection của cụm phòng
   */
  public clearRoomClusterSelection(): void {
    // Cũng clear cho RoomHandler
    const roomHandler = RoomHandler.getInstance();
    roomHandler.clearRoomClusterSelection();
  }
  public setRoomOpacity(group: Konva.Group, opacity: number): void {
    group.opacity(opacity);
  }
  public setRoomDraggable(group: Konva.Group, isDraggable: boolean): void {
    group.draggable(isDraggable);
  }

  public createMergedRoom(): RoomEntity | null {
    const roomHandler = RoomHandler.getInstance();
    return roomHandler.createMergedRoom();
  }

  public createSplitRooms(): RoomEntity[] | null {
    const roomHandler = RoomHandler.getInstance();
    return roomHandler.createSplitRooms();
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

  /**
   * Split các phòng đã được chọn (ngược với merge)
   */
  public splitSelectedRooms(): RoomEntity[] | null {
    const selectedRoomIds = Array.from(this.selectedRoomsForMerge);
    if (selectedRoomIds.length !== 2) {
      console.warn(
        '[FloorPlanViewer] Cannot split: need exactly 2 rooms selected, got',
        selectedRoomIds.length
      );
      this.eventBus.emit('room-split-failed', {
        reason: 'invalid_room_count',
        message: 'Cần chọn đúng 2 phòng để split',
        timestamp: Date.now(),
      });
      return null;
    }

    console.log('[FloorPlanViewer] Splitting selected rooms:', selectedRoomIds);

    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler.isContextReady()) {
      console.error('[FloorPlanViewer] RoomHandler context not ready');
      return null;
    }

    const currentFloorPlan = this.floorPlan;
    if (!currentFloorPlan) {
      console.error('[FloorPlanViewer] FloorPlan not available');
      return null;
    }

    // Tạm thời bật room cluster mode
    const wasClusterModeEnabled = roomHandler.isRoomClusterModeEnabled();
    if (!wasClusterModeEnabled) {
      roomHandler.enableRoomClusterMode(true);
    }

    // Set selected rooms trong RoomHandler từ identifiers
    roomHandler.setSelectedRoomsFromIdentifiers(selectedRoomIds);

    // Gọi createSplitRooms để split
    const resultRooms = roomHandler.createSplitRooms();

    // Restore cluster mode state
    if (!wasClusterModeEnabled) {
      roomHandler.enableRoomClusterMode(false);
    }

    if (resultRooms && resultRooms.length > 0) {
      // Restore màu của các phòng cũ (loại trừ result rooms)
      const resultRoomIds = resultRooms.map((r) => r.identifier);
      for (const resultId of resultRoomIds) {
        this.restoreSelectedRoomsOriginalColors(resultId);
      }

      // Clear selection
      this.clearSelectedRoomsForMerge();

      console.log(
        '[FloorPlanViewer] Rooms split successfully, result rooms:',
        resultRoomIds
      );
    }

    return resultRooms;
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

  public getDimensionGroup(): Konva.Group {
    return this.groups.dimension;
  }

  public handleToggleAutoDimension(isActive: boolean) {
    console.log('[FloorPlanViewer] Toggling Auto Dimension:', isActive);
    const targetGroup = this.groups.dimension;

    if (isActive) {
      const dimHandler = new DimensionHandler();
      const dimensions = dimHandler.CreateAutoDimensions();

      console.log(
        `[FloorPlanViewer] Calculated ${dimensions.length} dimensions. Rendering...`
      );

      drawDimensions(targetGroup, dimensions, {
        scaleFactor: 0.01,
        unitLabel: 'mm',
      });
    } else {
      // Clear dimensions by passing empty list
      drawDimensions(targetGroup, [], { scaleFactor: 0.01 });
    }
    this.mainLayer?.batchDraw();
  }

  public handlerChangeRoomName(roomId: string, newName: string) {
    const roomHandler = RoomHandler.getInstance();
    roomHandler.changeRoomName(roomId, newName);
  }

  // Draft drawing
  enableDraftDrawing(imageUrl: string): void {
    if (!this.imageDrawHelper) {
      this.imageDrawHelper = new ImageDrawingHelper(
        this.stage!,
        this.mainLayer!,
        this.groups.drafts,
        this.eventBus,
        this.scale
      );
    }

    // New flow: Just enable with URL. Helper manages calibration.
    this.imageDrawHelper?.enable({ imageUrl });
  }

  disableDraftDrawing(): void {
    this.imageDrawHelper?.disable();
  }

  setDraftSelectionEnabled(enabled: boolean): void {
    DraftHandler.getInstance().setSelectionEnabled(enabled);
  }
  retoreEntity(identifier: string) {
    const entity = this.floorPlan?.removedEntities.getByIdentifier(identifier);
    if (!entity) {
      return;
    }

    let handler: EntityHandler<IEntity> | null = null;

    switch (entity.category) {
      case Category.STAIR:
        handler = StairHandler.getInstance();
        break;
      case Category.EQUIPMENT:
        handler = EquipmentHandler.getInstance();
        break;
      case Category.VENTILATION_EQUIPMENT:
        handler = VentilationEquipmentHandler.getInstance();
        break;
      case Category.ELECTRICAL:
        handler = ElectricalHandler.getInstance();
        break;
      case Category.FITTING:
      case Category.WINDOW:
        handler = FittingHandler.getInstance();
        break;
      case Category.WALL:
        handler = WallHandler.getInstance();
        break;
      case Category.OBJECT:
        handler = ObjectHandler.getInstance();
        break;
      case Category.ROOM:
        handler = RoomHandler.getInstance();
        break;
      case Category.PILLAR:
        handler = PillarHandler.getInstance();
        break;
      default:
        if (FloorPlanViewer.isShapeCategory(entity.category)) {
          handler = ShapeHandler.getInstance();
        } else {
          console.warn(
            '[handleRestoreEntity] No handler for category:',
            entity.category
          );
        }
        break;
    }

    if (handler && handler.isContextReady()) {
      // Execute restore command (which handles handler.restoreEntity -> floorPlan.restoreEntity)
      const command = new RestoreEntityCommand(handler, entity);
      Invoker.getInstance().setCommand(command);
      Invoker.getInstance().executeCommand();

      console.log(
        '[handleRestoreEntity] RestoreEntityCommand executed for:',
        identifier
      );
    } else {
      console.warn(
        '[handleRestoreEntity] Handler not ready or not found for:',
        entity.category
      );
    }
  }

  handleEditWall(currentMode: EditMode, roomId?: string) {
    // if (!roomId) {
    //   return true
    // }
    // if (!this.floorPlan) {

    console.warn('[RoomColorSelection] FloorPlan not available for restore');
    if (!this.stage || !this.mainLayer) {
      console.warn('[FloorPlanViewer] Stage/Layer not ready for wall edit');
      return false;
    }
    const invoker = Invoker.getInstance();
    if (!this.wallTool) {
      this.wallTool = new WallEditTool(this.stage, this.mainLayer, invoker);
    }
    if (currentMode === EditMode.OFF) {
      this.wallTool.deactivate(true, currentMode);
    }
    if (!roomId && currentMode !== EditMode.CONNECT_WALL_STANDALONE) {
      console.warn('[FloorPlanViewer] Room ID not provided for wall edit');
      return false;
    }
    //   const roomEntity = this.floorPlan.getRoomEntities().find(r => r.identifier === roomId);
    // if (!roomEntity) {
    //   console.warn('[handlesetTrueWallEntity] Room not found:', roomId);
    //   // setRoomCtxMenu((s) => ({ ...s, visible: false }));
    //   return false;
    // }
    // const walls = roomEntity.wallEntities || [];
    // walls.forEach(wall => {
    //   // Sử dụng konvaLine (được tạo trong RoomEntity.drawWalls)
    //   if (wall.konvaLine) {
    //     // Remove existing listeners để tránh duplicate
    //     wall.konvaLine.off('mouseenter.wallHover');
    //     wall.konvaLine.off('mouseleave.wallHover');
    //     wall.konvaLine.off('click.editWall');
    //     if (currentMode === EditMode.OFF) {
    //       return true
    //     }
    //     // Setup hover events
    //     wall.konvaLine.on('mouseenter.wallHover', () => {
    //       wall.onHoverEnter();
    //     });

    //     wall.konvaLine.on('mouseleave.wallHover', () => {
    //       wall.onHoverLeave();
    //     });

    //     // Setup click event để ẩn wall khi click
    //     wall.konvaLine.on('click.editWall', () => {
    //       if (
    //         currentMode === EditMode.REMOVE
    //       ) {
    //         wall.setVisible(false);
    //         console.log('[handlesetfallWallEntity] Wall hidden:', wall.identifier);
    //       } else if (
    //         currentMode === EditMode.ADD
    //       ) {
    //         wall.setVisible(true);
    //         console.log('[handlesetfallWallEntity] Wall visible:', wall.identifier);
    //       } else if (
    //         currentMode === EditMode.ADD_POINT
    //       ) {
    //         const group = roomEntity.group;
    //         if (!group) {
    //           console.warn('[handlesetcreateDotWallEntity] Cannot get room group');
    //           return;
    //         }

    //         const stage = group.getStage();
    //         if (!stage) {
    //           console.warn('[handlesetcreateDotWallEntity] Cannot get stage');
    //           return;
    //         }

    //         // Lấy pointer position trong stage coordinates
    //         const stagePointerPos = stage.getPointerPosition();
    //         if (!stagePointerPos) {
    //           console.warn('[handlesetcreateDotWallEntity] Cannot get pointer position');
    //           return;
    //         }

    //         // Convert từ stage coordinates sang group's local coordinates
    //         // Group có thể có position, rotation, scale
    //         const groupTransform = group.getAbsoluteTransform().copy();
    //         // Invert để convert từ absolute (stage) sang local (group)
    //         groupTransform.invert();
    //         const localPos = groupTransform.point(stagePointerPos);

    //         const clickPoint = {
    //           x: localPos.x,
    //           y: localPos.y
    //         };
    //         // Tính điểm gần nhất trên tường (sử dụng MathUtils)
    //         // Bây giờ clickPoint và wall.startPoint/endPoint đều ở cùng coordinate system (local)
    //         const { distance, point: closestPoint } = MathUtils.pointToLineSegmentDistance(
    //           clickPoint.x,
    //           clickPoint.y,
    //           wall.startPoint.x,
    //           wall.startPoint.y,
    //           wall.endPoint.x,
    //           wall.endPoint.y
    //         );

    //         // Kiểm tra xem điểm có quá gần với startPoint hoặc endPoint không
    //         const MIN_SEGMENT_LENGTH = 0.1; // 10cm
    //         const distToStart = MathUtils.calculateDistance(closestPoint, wall.startPoint);
    //         const distToEnd = MathUtils.calculateDistance(closestPoint, wall.endPoint);

    //         if (distToStart < MIN_SEGMENT_LENGTH || distToEnd < MIN_SEGMENT_LENGTH) {
    //           return;
    //         }
    //         const roomHandler = RoomHandler.getInstance();
    //         roomHandler.createNewPointForPolygon(closestPoint, wall.identifier, roomEntity);
    //         // const newWalls = roomEntity.wallEntities
    //         // // Remove all event listeners
    //         // newWalls.forEach(w => {
    //         //   if (w.konvaLine) {
    //         //     w.konvaLine.off('mouseenter.wallHover');
    //         //     w.konvaLine.off('mouseleave.wallHover');
    //         //     w.konvaLine.off('click.editWall');
    //         //   }
    //         // });
    //         this.handleEditWall(EditMode.ADD_POINT, roomId)
    //       }
    //     });  const roomEntity = this.floorPlan.getRoomEntities().find(r => r.identifier === roomId);
    // if (!roomEntity) {
    //   console.warn('[handlesetTrueWallEntity] Room not found:', roomId);
    //   // setRoomCtxMenu((s) => ({ ...s, visible: false }));
    //   return false;
    // }
    // const walls = roomEntity.wallEntities || [];
    // walls.forEach(wall => {
    //   // Sử dụng konvaLine (được tạo trong RoomEntity.drawWalls)
    //   if (wall.konvaLine) {
    //     // Remove existing listeners để tránh duplicate
    //     wall.konvaLine.off('mouseenter.wallHover');
    //     wall.konvaLine.off('mouseleave.wallHover');
    //     wall.konvaLine.off('click.editWall');
    //     if (currentMode === EditMode.OFF) {
    //       return true
    //     }
    //     // Setup hover events
    //     wall.konvaLine.on('mouseenter.wallHover', () => {
    //       wall.onHoverEnter();
    //     });

    //     wall.konvaLine.on('mouseleave.wallHover', () => {
    //       wall.onHoverLeave();
    //     });

    //     // Setup click event để ẩn wall khi click
    //     wall.konvaLine.on('click.editWall', () => {
    //       if (
    //         currentMode === EditMode.REMOVE
    //       ) {
    //         wall.setVisible(false);
    //         console.log('[handlesetfallWallEntity] Wall hidden:', wall.identifier);
    //       } else if (
    //         currentMode === EditMode.ADD
    //       ) {
    //         wall.setVisible(true);
    //         console.log('[handlesetfallWallEntity] Wall visible:', wall.identifier);
    //       } else if (
    //         currentMode === EditMode.ADD_POINT
    //       ) {
    //         const group = roomEntity.group;
    //         if (!group) {
    //           console.warn('[handlesetcreateDotWallEntity] Cannot get room group');
    //           return;
    //         }

    //         const stage = group.getStage();
    //         if (!stage) {
    //           console.warn('[handlesetcreateDotWallEntity] Cannot get stage');
    //           return;
    //         }

    //         // Lấy pointer position trong stage coordinates
    //         const stagePointerPos = stage.getPointerPosition();
    //         if (!stagePointerPos) {
    //           console.warn('[handlesetcreateDotWallEntity] Cannot get pointer position');
    //           return;
    //         }

    //         // Convert từ stage coordinates sang group's local coordinates
    //         // Group có thể có position, rotation, scale
    //         const groupTransform = group.getAbsoluteTransform().copy();
    //         // Invert để convert từ absolute (stage) sang local (group)
    //         groupTransform.invert();
    //         const localPos = groupTransform.point(stagePointerPos);

    //         const clickPoint = {
    //           x: localPos.x,
    //           y: localPos.y
    //         };
    //         // Tính điểm gần nhất trên tường (sử dụng MathUtils)
    //         // Bây giờ clickPoint và wall.startPoint/endPoint đều ở cùng coordinate system (local)
    //         const { distance, point: closestPoint } = MathUtils.pointToLineSegmentDistance(
    //           clickPoint.x,
    //           clickPoint.y,
    //           wall.startPoint.x,
    //           wall.startPoint.y,
    //           wall.endPoint.x,
    //           wall.endPoint.y
    //         );

    //         // Kiểm tra xem điểm có quá gần với startPoint hoặc endPoint không
    //         const MIN_SEGMENT_LENGTH = 0.1; // 10cm
    //         const distToStart = MathUtils.calculateDistance(closestPoint, wall.startPoint);
    //         const distToEnd = MathUtils.calculateDistance(closestPoint, wall.endPoint);

    //         if (distToStart < MIN_SEGMENT_LENGTH || distToEnd < MIN_SEGMENT_LENGTH) {
    //           return;
    //         }
    //         const roomHandler = RoomHandler.getInstance();
    //         roomHandler.createNewPointForPolygon(closestPoint, wall.identifier, roomEntity);
    //         // const newWalls = roomEntity.wallEntities
    //         // // Remove all event listeners
    //         // newWalls.forEach(w => {
    //         //   if (w.konvaLine) {
    //         //     w.konvaLine.off('mouseenter.wallHover');
    //         //     w.konvaLine.off('mouseleave.wallHover');
    //         //     w.konvaLine.off('click.editWall');
    //         //   }
    //         // });
    //         this.handleEditWall(EditMode.ADD_POINT, roomId)
    //       }
    //     });
    //  });
    // Initialize tool if needed

    if (roomId) {
      this.wallTool.activate(roomId, currentMode);
    } else if (currentMode === EditMode.CONNECT_WALL_STANDALONE) {
      this.wallTool.activate('', currentMode);
    }

    return true;
  }
  public getFloorCluster() {
    const roomsInfo = {
      rooms: RoomHandler.getInstance()
        .getEntities()
        .getAll()
        .map((entity: any) => {
          const room = entity as RoomEntity;
          return {
            id: room.identifier,
            name: room.name || room.attributes?.name,
            area: room.areaSquareMeters,
            perimeter: room.floorPerimeter,
          };
        }),
      cluster: RoomHandler.getInstance().updateAdjacentRoomsList(),
    };
    return roomsInfo;
  }
}

// Re-export DrawMode, CreatedRoomPayload để sử dụng trong components
export { DrawMode };
export type { CreatedRoomPayload };
