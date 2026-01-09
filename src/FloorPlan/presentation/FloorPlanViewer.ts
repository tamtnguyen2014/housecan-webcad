import Konva from 'konva';
import * as THREE from 'three';
import { EventManager } from '../core/EventManager';
import { Stage } from '../core/Stage';
import { GridHelper } from './helpers/GridHelper';
import { DimensionHelper } from './helpers/DimensionHelper';
import { ViewerConfig } from '../constants/ViewerConfig';
import { EventBus } from '../core/EventBus';
import { RoomData, Point, RawOpening } from '../types';
import { FittingType, StairType, EquipmentType, FacilityType } from '../types';
import { convertShapeDataToJson } from '../../Optiframe/Utils/TypeUtils';
import { FittingItem } from '../../Services';
import { FloorPlanData } from '../types';
import {
  DrawMode,
  CreatedRoomPayload,
  createDragRoomConfig,
  createPointRoomConfig,
} from './helpers/RoomDrawHelper';
import {
  createDragStructureConfig,
  createPointStructureConfig,
  createPointWallConfig,
} from '../../Optiframe/Utils/CreateConfig';
// Helpers for placeable unified flow
import {
  PlaceableDrawingHelper,
  PlaceableConfig,
} from './drawing/PlaceableDrawingHelper';
import { DragDrawingHelper } from './drawing/DragDrawingHelper';
import { PointDrawingHelper } from './drawing/PointDrawingHelper';
import { RoomColorSelectionHelper } from './drawing/RoomColorSelectionHelper';
import { createGroup } from './drawing/DrawingHelper';
import { createFacilityConfig } from '../../Optiframe/Utils/CreateConfig';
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
import {
  FittingHandler,
  StairHandler,
  EquipmentHandler,
  ElectricalHandler,
  VentilationEquipmentHandler,
  ObjectHandler,
  WallHandler,
  FacilityHandler,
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
} from '../../Optiframe/Entity';
import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
import { RoomEntity } from '../../Optiframe/Entity/RoomEntity';
import { FloorContainerEntity } from '../../Optiframe/Entity/FloorContainerEntity';

// Add by Long
import { ShapeDrawingHelper } from './drawing/ShapeDrawingHelper';
import { ShapeData, ShapeType } from '../../Optiframe/Types/ShapeTypes';
import { FurnitureData } from '../types/Data';
import { ShapeHandler } from '../../Optiframe/Handler/ShapeHandler';
import { ShapeEntity } from '@/src/Optiframe/Entity/ShapeEntity';
import { HipLineController } from '../roof/HipLineController';
import { RoofEntity } from '../../Optiframe/Entity/RoofEntity';
import { RoofBoundaryEntity, RoofBoundaryData } from '../../Optiframe/Entity/RoofBoundaryEntity';
import { RidgeLineCalculator } from '../roof/RidgeLineCalculator';
import { PointDrawingRoofHelper } from './drawing/PointDrawingRoofHelper';
// End add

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
  roofs: Konva.Group; // New group for roofs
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
  private dragHelper: DragDrawingHelper | null = null;
  private pointHelper: PointDrawingHelper | null = null;
  private placeableHelper: PlaceableDrawingHelper | null = null;
  private roomColorSelectionHelper: RoomColorSelectionHelper | null = null;
  private selectedRoomsOriginalColors: Map<string, string> = new Map(); // Lưu màu ban đầu của các phòng đã chọn
  private selectedRoomsForMerge: Set<string> = new Set(); // Lưu danh sách identifier của các phòng đã được chọn để merge
  private currentRoomDrawMode: DrawMode = DrawMode.NONE;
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
  private roofLayer: Konva.Layer | null; // Dedicated layer for roof controls/drawing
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
  private hipLineController: HipLineController;
  private ridgeLineCalculator: RidgeLineCalculator;
  private pointRoofHelper: PointDrawingRoofHelper | null = null;
  private roofDragHelper: DragDrawingHelper | null = null;
  private currentRoofDrawMode: DrawMode = DrawMode.NONE;
  // end add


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
    this.roofLayer = null;
    this.hipLineController = new HipLineController();
    this.ridgeLineCalculator = new RidgeLineCalculator();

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

    // Setup event listener for drawing roof boundaries
    this.eventBus.on('draw-roof-boundaries', this.handleDrawRoofBoundaries);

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

    this.roofLayer = new Konva.Layer({ name: 'roofLayer' });
    this.stage.add(this.roofLayer);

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
      roofs: new Konva.Group({ name: 'roofsGroup' }),
      // End add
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
    this.floorPlanGroup.add(this.groups.roofs);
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
        objectEntities.forEach((entity) => {
          objectHandler.addEntity(entity as ObjectEntity);
        });

        objectHandler.renderAll();
      }

      // Setup WallHandler
      const wallHandler = WallHandler.getInstance();
      if (this.mainLayer && this.groups.furniture) {
        wallHandler.setRenderingContext(
          this.eventBus,
          this.scale,
          this.groups.furniture,
          this.mainLayer
        );

        wallHandler.clear();
        const structureEntities = this.floorPlan.getEntitiesByCategory(
          Category.STRUCTURE
        );
        structureEntities.forEach((entity) => {
          wallHandler.addEntity(entity as WallEntity);
        });

        wallHandler.renderAll();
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

      // Render Roofs
      if (this.groups.roofs) {
        this.groups.roofs.destroyChildren(); // Clear old roofs

        // Render RoofEntities
        const roofEntities = this.floorPlan.getEntitiesByCategory(Category.ROOF);
        roofEntities.forEach(entity => {
          const roofEntity = entity as RoofEntity;
          const group = roofEntity.render(this.scale);
          if (group) this.groups.roofs.add(group);
        });

        // Render RoofBoundaryEntities
        const roofBoundaryEntities = this.floorPlan.getEntitiesByCategory(Category.ROOF_BOUNDARY);
        roofBoundaryEntities.forEach(entity => {
          const boundaryEntity = entity as RoofBoundaryEntity;
          const group = boundaryEntity.render(this.scale);
          if (group) this.groups.roofs.add(group);
        });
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
  setGridUnit(unit: number): void { }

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
    this.pointRoofHelper = null;

    // console.log('FloorPlanViewer destroyed and listeners cleaned up')
  }

  // ========== ROOM DRAWING METHODS ==========

  /**
   * Set FloorPlan model reference
   */
  public setFloorPlan(floorPlan: FloorPlan): void {
    this.floorPlan = floorPlan;

    const roomHandler = RoomHandler.getInstance();
    roomHandler.setFloorPlan(floorPlan);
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
    roomItem?: RoomItem,
    options?: { isOrtho?: boolean }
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
      this.dragHelper.enable(createDragRoomConfig(roomItem));
    } else if (mode === DrawMode.POINT) {
      this.dragHelper?.disable();
      this.pointHelper.enable(createPointRoomConfig(roomItem, options?.isOrtho));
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
   * Enable roof drawing mode
   * Uses dedicated PointDrawingRoofHelper
   */
  public enableRoofDrawing(mode: DrawMode): void {
    console.log('[ROOF] Enabling dedicated roof drawing mode:', mode);

    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error('Cannot initialize roof drawing: stage/layers not ready');
      return;
    }

    // Lazy initialize helper
    if (!this.pointRoofHelper) {
      this.pointRoofHelper = new PointDrawingRoofHelper(
        this.stage,
        this.roofLayer!, // Use dedicated roof layer
        this.eventBus,
        this.scale,
        this.floorPlanGroup
      );
    }

    // Listen for roof drawn events (only once)
    if (!this.eventBus.getListenerCount('roof-drawn-point')) {
      this.eventBus.on('roof-drawn-point', (payload: any) => {
        this.handleRoofDrawn(payload);
      });
    }

    // Disable other drawing modes
    this.disableRoomDrawing();
    this.disableStructureDrawing();
    this.disableFacilityDrawing();

    this.currentRoofDrawMode = mode;

    // Enable helper based on mode (currently only POINT supported for dedicated helper, 
    // but we can extend or fallback for other modes if needed)
    if (mode === DrawMode.POINT) {
      this.pointRoofHelper!.enable({
        eventName: 'roof-drawn-point',
        minPoints: 3,
        isOrtho: true,
        createDataCallback: (points: { x: number; y: number }[]) => {
          console.log('[ROOF] createDataCallback triggered with points:', points);
          // We return the raw points or basic structure, handleRoofDrawn will do the rest
          return {
            polygon: points
          };
        }
      });
    } else if (mode === DrawMode.DRAG) {
      // Initialize roofDragHelper if needed
      if (!this.roofDragHelper) {
        this.roofDragHelper = new DragDrawingHelper(
          this.stage,
          this.roofLayer!,
          this.floorPlanGroup,
          this.eventBus,
          this.scale
        );
      }

      // Listen for roof drawn events (drag)
      if (!this.eventBus.getListenerCount('roof-drawn-drag')) {
        this.eventBus.on('roof-drawn-drag', (payload: any) => {
          this.handleRoofDrawn(payload);
        });
      }

      this.roofDragHelper.enable({
        eventName: 'roof-drawn-drag',
        createDataCallback: (points: { startPos: Point; endPos: Point }) => {
          const { startPos, endPos } = points;
          // Create 4 points polygon for rectangle
          return {
            polygon: [
              { x: startPos.x, y: startPos.y },
              { x: endPos.x, y: startPos.y },
              { x: endPos.x, y: endPos.y },
              { x: startPos.x, y: endPos.y }
            ]
          };
        }
      });
    } else {
      // Fallback or handle drag mode if PointDrawingRoofHelper supports it later
      console.warn('[ROOF] Unknown mode:', mode);
    }

    // Disable stage dragging
    if (this.stage) {
      this.stage.draggable(false);
    }
    this.setAllEntitiesDraggable(false);
  }

  public disableRoofDrawing(): void {
    if (this.pointRoofHelper) {
      this.pointRoofHelper.disable();
    }
    if (this.roofDragHelper) {
      this.roofDragHelper.disable();
    }
    this.currentRoofDrawMode = DrawMode.NONE;

    // Re-enable stage dragging
    if (this.stage) {
      this.stage.draggable(true);
    }
    this.setAllEntitiesDraggable(true);
  }

  private handleRoofDrawn(payload: any): void {
    console.log('[ROOF] handleRoofDrawn', payload);

    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    const points = payload.element?.polygon || payload.polygon;
    if (!points || points.length < 3) return;

    // Transform points to Point2D
    const polygon2D = points.map((p: any) => ({ x: p.x, y: p.y }));

    // Create RoofEntity
    const roofEntity = new RoofEntity();
    roofEntity.setPolygon(polygon2D);

    // Ensure attributes exist and set isRoof
    if (!roofEntity.attributes) roofEntity.attributes = {};
    roofEntity.attributes.isRoof = true;

    console.log('[ROOF] Created Roof Entity:', roofEntity);

    // Add to floor plan
    this.floorPlan.entities.add(roofEntity);

    // Render to update view
    this.render(true);

    // Emit event so Page2D knows (using room-created for compatibility)
    this.eventBus.emit('room-created', {
      roomId: roofEntity.identifier,
      roomEntity: roofEntity,
      isRoof: true
    });

    // Automatically exit roof drawing mode after drawing one roof
    this.disableRoofDrawing();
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

    // Listen for facility drawn events (only once)
    // Use 'facility-drawn' to avoid conflict with 'facility-created' in Page2D
    if (!this.eventBus.getListenerCount('facility-drawn')) {
      this.eventBus.on('facility-drawn', (payload: any) => {
        console.log('[FACILITY] Event facility-drawn received:', payload);

        // Log chi tiết cho stair
        const element = payload?.element;
        const entity = element?.entity || element?.element;
        if (entity?.category === 'stair' || payload?.elementType?.category === 'stair') {
          console.log('[STAIR] [FACILITY-DRAWN] Event received for STAIR:', {
            payload: payload,
            element: element,
            entity: entity,
            hasEntity: !!entity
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
    }

    // Tạo config từ facilityItem (không cần convert sang facilityType nữa)
    const cfg = createFacilityConfig(facilityItem);
    const placeableCfg: PlaceableConfig = {
      category: cfg.category,
      name: cfg.name,
      width: cfg.width,
      height: cfg.height,
      eventName: 'facility-drawn',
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

    // Listen for wall drawn events (only once)
    if (!this.eventBus.getListenerCount('wall-drawn')) {
      this.eventBus.on('wall-drawn', (payload: any) => {
        this.handleWallDrawn(payload.element);
      });
    }

    // Store structure type
    this.selectedStructureType = structureType;

    // Check if this is a wall type - sử dụng structureItem.id hoặc structureItem.type
    const structureId = structureItem?.id?.toString() || structureItem?.type?.toString() || '';
    const isWall = structureId === '10023' || structureId === String(Category.WALL);

    // Disable the other mode first (đảm bảo chỉ 1 mode active)
    // Luôn disable cả 2 helpers trước, rồi enable helper cần dùng
    this.pointHelper?.disable();
    this.dragHelper?.disable();

    if (mode === DrawMode.DRAG) {
      // Enable drag helper
      this.dragHelper.enable(createDragStructureConfig(structureItem));
      console.log('[STRUCTURE] Enabled DRAG mode');
    } else if (mode === DrawMode.POINT) {
      // Setup WallHandler context TRƯỚC KHI enable drawing (quan trọng!)
      // Vì createWall() sẽ được gọi từ callback và cần context để render
      if (isWall) {
        const wallHandler = WallHandler.getInstance();
        if (!wallHandler.isContextReady() && this.mainLayer && this.groups.furniture) {
          wallHandler.setRenderingContext(
            this.eventBus,
            this.scale,
            this.groups.furniture,
            this.mainLayer
          );
          console.log('[WALL] WallHandler context initialized before drawing');
        }
      }

      // Sử dụng createPointWallConfig cho wall, createPointStructureConfig cho các structure khác
      if (isWall) {
        // Sử dụng structureItem để lấy properties (structureItem có thể có thickness, height, etc.)
        const wallOptions = {
          thickness: (structureItem as any)?.thickness || 10,
          height: (structureItem as any)?.height || 0,
          color: (structureItem as any)?.color,
          wallType: structureItem, // Truyền structureItem thay vì structureType
        };
        console.log('[WALL] Enabling POINT mode for wall drawing (2 points)');
        this.pointHelper.enable(createPointWallConfig(wallOptions));
      } else {
        console.log('[STRUCTURE] Enabling POINT mode for structure');
        this.pointHelper.enable(createPointStructureConfig(structureItem));
      }
    }

    this.currentStructureDrawMode = mode;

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
    this.currentStructureDrawMode = DrawMode.NONE;
    this.dragHelper?.disable();
    this.pointHelper?.disable();

    // Re-enable stage dragging and room dragging
    if (this.stage) {
      this.stage.draggable(true);
    }

    // Re-enable all entities draggable
    this.setAllEntitiesDraggable(true);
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


  public toggleRoofVisibility(visible: boolean): void {
    console.log('[FloorPlanViewer] toggleRoofVisibility:', visible);

    // Toggle visibility of the drawn roofs group
    if (this.groups.roofs) {
      this.groups.roofs.visible(visible);
    }

    // Toggle visibility of the roof drawing layer
    if (this.roofLayer) {
      this.roofLayer.visible(visible);
    }

    // Toggle listening (interaction) for other groups
    const isInteractive = !visible;

    if (this.groups.rooms) this.groups.rooms.listening(isInteractive);
    if (this.groups.walls) this.groups.walls.listening(isInteractive);
    if (this.groups.doors) this.groups.doors.listening(isInteractive);
    if (this.groups.windows) this.groups.windows.listening(isInteractive);
    if (this.groups.openings) this.groups.openings.listening(isInteractive);
    if (this.groups.furniture) this.groups.furniture.listening(isInteractive);
    if (this.groups.facility) this.groups.facility.listening(isInteractive);
    if (this.groups.dimension) this.groups.dimension.listening(isInteractive);
    if (this.groups.shapes) this.groups.shapes.listening(isInteractive);

    // Redraw
    this.mainLayer?.batchDraw();
    this.roofLayer?.batchDraw();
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
    ];

    handlers.forEach((handler) => {
      handler.setEntitiesDraggable(enabled);
    });
  }

  /**
   * Set all room groups to reduced opacity and disable dragging
   */
  public setRoomGroupsReducedOpacity(): void {
    const REDUCED_OPACITY = 0.3;

    if (!this.groups.rooms) {
      console.warn('[FloorPlanViewer] Room groups not initialized');
      return;
    }

    // Get all children groups in the rooms group
    const roomGroups = this.groups.rooms.getChildren();

    roomGroups.forEach((group) => {
      if (group instanceof Konva.Group) {
        group.opacity(REDUCED_OPACITY);
        group.draggable(false);
      }
    });

    // Redraw the layer to apply changes
    this.groups.rooms.getLayer()?.batchDraw();
  }

  /**
   * Handle room drawn event
   * Refactored to follow Shape Flow pattern: handle logic here instead of in Page2D
   */
  private handleRoomDrawn(payload: CreatedRoomPayload): void {
    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    // Validate payload
    if (!payload.roomEntity) {
      console.error('[FLOORPLANVIEWER] ERROR: Payload missing roomEntity!');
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

      // Emit event for React component
      this.eventBus.emit('room-created', {
        roomEntity: result.roomEntity,
        roomId: result.roomEntity.identifier,
        mode: payload.mode,
        roomData: roomData, // Thêm roomData với format JSON (giống room-dragged)
        isRoof: (this.selectedRoomType as any)?.id === 'roof',
      });

      // [ROOF] Auto-exit drawing mode and select the new entity if it is a Roof
      // This allows immediate modification (move/scale) as requested by user
      if ((this.selectedRoomType as any)?.id === 'roof') {
        console.log('[ROOF] Auto-exiting drawing mode and selecting new roof');
        this.disableRoomDrawing();

        // Trigger selection of the new roof
        this.eventBus.emit('entity-selected', {
          id: result.roomEntity.identifier,
          type: 'room', // System treats it as room currently
          category: Category.ROOM
        });
      }
    } else {
      console.error('[ERROR] No roomEntity was added');
    }
  }

  /**
   * Handle structure (wall) drawn event
   * Refactored to follow Shape Flow pattern: handle logic here instead of in Page2D
   */
  private handleStructureDrawn(payload: any): void {
    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    const structureData =
      payload.structureData || payload.element || payload.wallData;
    if (!structureData) {
      console.warn('[STRUCTURE] No structure data in payload');
      return;
    }

    // Check structure type using StructureKey enum
    const structureId =
      structureData.id?.toString() ||
      structureData.identifier?.toString() ||
      '';
    const structureIdNum =
      Number(structureId) || structureData.id || structureData.identifier;
    const isPillar =
      structureId === '10022_structure' ||
      structureIdNum === 10022 ||
      structureId.includes('pillar');
    const isWall =
      structureId === '10023_structure' ||
      structureIdNum === 10023 ||
      (!isPillar && structureId);

    console.log(
      '[STRUCTURE] Adding structure:',
      structureData,
      'type:',
      isPillar ? 'pillar' : 'wall'
    );

    // Structure đã được add vào entities trong handleStructureDrawn rồi
    // Không cần gọi addPillar/addStandaloneWall nữa

    // Reload and render
    const flattenedData = this.floorPlan.getFlattenedActiveElementsForViewer();
    this.loadData(flattenedData as Parameters<typeof this.loadData>[0]);
    this.render(true);

    // Disable structure drawing
    this.disableStructureDrawing();

    // Emit event for React component (with simplified payload)
    this.eventBus.emit('structure-created', {
      structureData,
      structureId: structureData.id || structureData.identifier,
      structureType: isPillar ? 'pillar' : 'wall',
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
    const wallData = payload.wallData || payload.element?.wallData || payload.element;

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
        console.log('[WALL] Synced wall to WallHandler:', wallEntity.identifier);
      }
    }

    // Reload and render để đảm bảo tất cả entities được sync
    const flattenedData = this.floorPlan.getFlattenedActiveElementsForViewer();
    this.loadData(
      flattenedData as Parameters<typeof this.loadData>[0]
    );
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
        transform: entityData?.annotation?.transform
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
        transform: entityData?.annotation?.transform
      });
    }

    // Emit event for React component
    this.eventBus.emit('facility-created', {
      category,
      entityId: entity.identifier,
      entityData: entityData, // Thêm entityData với format JSON (giống các event khác)
    });

    // Log khi emit facility-created để debug - format giống RoomEntity
    if (category === Category.STAIR) {
      console.log(`[FloorPlanViewer] [EMIT] facility-created - Stair: ${entity.identifier || entity.name}`, {
        stairId: entity.identifier,
        stairName: entity.name,
        category: category,
        element_master_id: entityData?.element_master_id,
        dimensions: entityData?.annotation?.dimensions,
        transform: entityData?.annotation?.transform,
        hasAnnotation: !!entityData?.annotation,
        itemType: entityData?.annotation?.item_type,
        entityData: entityData
      });
    } else if (category === Category.DOOR || category === Category.OPENING) {
      const entityType = category === Category.DOOR ? 'Door' : 'Opening';
      const entityIdKey = category === Category.DOOR ? 'doorId' : 'openingId';
      const entityNameKey = category === Category.DOOR ? 'doorName' : 'openingName';
      console.log(`[FloorPlanViewer] [EMIT] facility-created - ${entityType}: ${entity.identifier || entity.name}`, {
        [entityIdKey]: entity.identifier,
        [entityNameKey]: entity.name,
        category: category,
        element_master_id: entityData?.element_master_id,
        dimensions: entityData?.annotation?.dimensions,
        transform: entityData?.annotation?.transform,
        hasAnnotation: !!entityData?.annotation,
        itemType: entityData?.annotation?.item_type,
        parentIdentifier: entityData?.annotation?.parentIdentifier,
        entityData: entityData
      });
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
    ShapeHandler.getInstance().createEntity(shapeData);

    // Emit event for React component
    this.eventBus.emit('shape-created', {
      shapeData: convertShapeDataToJson(shapeData),
      floorPlan: this.floorPlan,
    });

    // Re-render với isUpdate=true để không gọi fitToScreen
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
   * Draw roof boundary lines (blue = original polygon, red = offset polygon with overhang)
   */
  private handleDrawRoofBoundaries = (payload: {
    roofId: string;
    polygon: Array<{ x: number; y: number }>;
    overhang: number;
    style: string;
    shedDirection?: 'down' | 'up' | 'right' | 'left';
  }): void => {
    console.log('[ROOF] Drawing boundary lines:', payload);

    if (!this.floorPlanGroup || !this.mainLayer) {
      console.error('[ROOF] Cannot draw boundaries: stage/layers not ready');
      return;
    }

    // Helper function to offset polygon - simplified stable version
    const offsetPolygon = (
      points: Array<{ x: number; y: number }>,
      offset: number
    ): Array<{ x: number; y: number }> => {
      if (points.length < 3) return points;

      const offsetPoints: Array<{ x: number; y: number }> = [];
      const n = points.length;

      for (let i = 0; i < n; i++) {
        const prev = points[(i - 1 + n) % n];
        const curr = points[i];
        const next = points[(i + 1) % n];

        // Calculate vectors from current point
        const v1 = { x: curr.x - prev.x, y: curr.y - prev.y };
        const v2 = { x: next.x - curr.x, y: next.y - curr.y };

        // Normalize vectors
        const len1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
        const len2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);

        if (len1 === 0 || len2 === 0) {
          offsetPoints.push({ ...curr });
          continue;
        }

        v1.x /= len1;
        v1.y /= len1;
        v2.x /= len2;
        v2.y /= len2;

        // Calculate perpendicular normals (rotate 90° left for outward)
        const n1 = { x: -v1.y, y: v1.x };
        const n2 = { x: -v2.y, y: v2.x };

        // Average the normals
        const normal = {
          x: (n1.x + n2.x) / 2,
          y: (n1.y + n2.y) / 2,
        };

        // Normalize the average normal
        const normalLen = Math.sqrt(normal.x * normal.x + normal.y * normal.y);
        if (normalLen > 0) {
          normal.x /= normalLen;
          normal.y /= normalLen;
        }

        // Calculate miter length to maintain offset distance
        // Use dot product to find angle between edges
        const cosTheta = v1.x * v2.x + v1.y * v2.y;
        const sinHalfTheta = Math.sqrt((1 - cosTheta) / 2);

        // Limit miter length to prevent extreme values at sharp angles
        let miterLength = offset;
        if (sinHalfTheta > 0.1) {
          miterLength = offset / sinHalfTheta;
        } else {
          // For very sharp angles, use a maximum miter length
          miterLength = Math.min(offset / 0.1, offset * 10);
        }

        // Apply offset
        offsetPoints.push({
          x: curr.x + normal.x * miterLength,
          y: curr.y + normal.y * miterLength,
        });
      }

      return offsetPoints;
    };

    // Convert overhang: divide by 1000 to get correct scale
    // 400mm / 1000 = 0.4 units in the polygon coordinate system
    const overhangConverted = payload.overhang / 1000;

    // Calculate offset polygon with overhang (applied outward)
    const offsetPoly = offsetPolygon(payload.polygon, overhangConverted);

    // Convert to flat arrays for Konva.Line
    const originalPoints = payload.polygon.flatMap((p) => [p.x, p.y]);
    // RedLine uses offset polygon (with overhang applied)
    const offsetPoints = offsetPoly.flatMap((p) => [p.x, p.y]);

    // Remove existing boundary entity for this roof
    let existingBoundary: RoofBoundaryEntity | null = null;
    if (this.floorPlan) {
      this.floorPlan.entities.forEach(e => {
        if (e instanceof RoofBoundaryEntity && e.data?.roofId === payload.roofId) {
          existingBoundary = e;
        }
      });
      if (existingBoundary) {
        this.floorPlan.entities.remove(existingBoundary);
      }
    }

    console.log('[ROOF] Original polygon points:', originalPoints);
    console.log('[ROOF] Offset polygon points:', offsetPoints);
    console.log('[ROOF] Overhang value:', payload.overhang);


    // ===== THEO CHUẨN KIẾN TRÚC: VẼ RIDGE TRƯỚC, SAU ĐÓ HIP LINES =====
    // ONLY for "hip-gable" roof style

    const isHipGable = payload.style === 'hip' || payload.style === 'gable' || payload.style === 'irimoya';
    let ridgeLine: { start: { x: number, y: number }; end: { x: number, y: number }; length: number } | null = null;
    let hipLines: Array<{ start: { x: number, y: number }; end: { x: number, y: number }; angle: number }> = [];

    if (isHipGable) {
      if (payload.style === 'gable') {
        // GABLE ROOF: Ridge runs full length, NO hip lines
        console.log('[ROOF] Step 1: Calculating GABLE RIDGE LINE (full length)');
        ridgeLine = this.ridgeLineCalculator.calculateGableRidgeLine(payload.polygon, overhangConverted);
        hipLines = [];
      } else {
        // HIP ROOF: Ridge is shorter (L-W), has hip lines
        console.log('[ROOF] Step 1: Calculating HIP RIDGE LINE (shortened)');
        ridgeLine = this.ridgeLineCalculator.calculateRidgeLine(payload.polygon);

        if (ridgeLine) {
          console.log(`[ROOF] Ridge line calculated: length=${ridgeLine.length.toFixed(2)} from (${ridgeLine.start.x.toFixed(2)}, ${ridgeLine.start.y.toFixed(2)}) to (${ridgeLine.end.x.toFixed(2)}, ${ridgeLine.end.y.toFixed(2)})`);
        } else {
          console.warn('[ROOF] Could not calculate ridge line (polygon not rectangular?)');
        }

        // 5. Calculate HIP LINES from corners of OFFSET polygon (red boundary)
        console.log('[ROOF] Step 2: Calculating HIP LINES from offset polygon (red boundary, hip-gable style)');
        hipLines = ridgeLine
          ? this.hipLineController.calculateHipLinesWithRidge(offsetPoly, ridgeLine)
          : this.hipLineController.calculateHipLines(offsetPoly);
        console.log('[ROOF] Hip lines calculated:', hipLines.length, 'lines');
      }
    } else {
      console.log(`[ROOF] Skipping hip/ridge calculations - roof style is "${payload.style}", not "hip-gable"`);
    }

    // Shed Roof Arrow Logic
    let shedArrow = null;
    if (payload.style === 'shed' && payload.shedDirection) {
      console.log('[ROOF] Drawing shed roof direction arrow:', payload.shedDirection);

      let centerX = 0, centerY = 0;
      payload.polygon.forEach(p => { centerX += p.x; centerY += p.y; });
      centerX /= payload.polygon.length;
      centerY /= payload.polygon.length;

      let arrowX = centerX;
      let arrowY = centerY;
      let rotation = 0;

      if (payload.shedDirection === 'down') {
        let pts = [...payload.polygon].sort((a, b) => a.y - b.y).slice(0, 2);
        arrowX = (pts[0].x + pts[1].x) / 2; arrowY = (pts[0].y + pts[1].y) / 2; rotation = 90;
      } else if (payload.shedDirection === 'up') {
        let pts = [...payload.polygon].sort((a, b) => b.y - a.y).slice(0, 2);
        arrowX = (pts[0].x + pts[1].x) / 2; arrowY = (pts[0].y + pts[1].y) / 2; rotation = -90;
      } else if (payload.shedDirection === 'right') {
        let pts = [...payload.polygon].sort((a, b) => a.x - b.x).slice(0, 2);
        arrowX = (pts[0].x + pts[1].x) / 2; arrowY = (pts[0].y + pts[1].y) / 2; rotation = 0;
      } else if (payload.shedDirection === 'left') {
        let pts = [...payload.polygon].sort((a, b) => b.x - a.x).slice(0, 2);
        arrowX = (pts[0].x + pts[1].x) / 2; arrowY = (pts[0].y + pts[1].y) / 2; rotation = 180;
      }

      shedArrow = {
        x: arrowX,
        y: arrowY,
        rotation: rotation,
        points: [0, 0, 0.4, 0]
      };
    }

    // Create RoofBoundaryEntity
    const boundaryData: RoofBoundaryData = {
      roofId: payload.roofId,
      redLine: { points: offsetPoints, stroke: '#FF1744' },
      blueLine: { points: originalPoints, stroke: '#00BFFF' },
      ridgeLine: ridgeLine ? { points: [ridgeLine.start.x, ridgeLine.start.y, ridgeLine.end.x, ridgeLine.end.y], stroke: '#00C853' } : null,
      hipLines: hipLines.map(line => ({ points: [line.start.x, line.start.y, line.end.x, line.end.y], stroke: '#FF6B00' })),
      shedArrow: shedArrow
    };

    const boundaryEntity = new RoofBoundaryEntity(boundaryData);
    if (this.floorPlan) {
      this.floorPlan.entities.add(boundaryEntity);
    } else {
      console.warn('[ROOF] FloorPlan not initialized, cannot add boundary entity');
    }

    // Initial Render
    this.render(true);

    console.log('[ROOF] Boundary Entity created and rendered');

    // Emit event with roof boundary data for 3D transfer
    this.eventBus.emit('roof-boundaries-drawn', {
      roofId: payload.roofId,
      polygon: payload.polygon, // Original polygon (blue line)
      offsetPolygon: offsetPoly, // Offset polygon with overhang (red line)
      overhang: payload.overhang,
      style: payload.style,
      shedDirection: payload.shedDirection,
      ridgeLine: ridgeLine,
      hipLines: hipLines
    });
  };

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
