'use client';
import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams, usePathname, useRouter } from 'next/navigation';
import Header from './components/Header';
import SidebarLeft from './components/SidebarLeft';
import { DraftEditPopup } from './components/DraftEditPopup';
import Konva from 'konva';
import {
  Copy,
  BringToFront,
  SendToBack,
  SquarePlus,
  SquareMinus,
  Trash,
  Trash2,
  ZoomIn,
  ZoomOut,
  Undo,
  Redo,
  Layers,
  Save,
  Lock,
  Unlock,
  ArrowDownToDot,
  Archive,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import {
  FloorPlanViewer,
  FloorPlan,
  EventBus,
  DrawMode,
  CreatedRoomPayload,
  RoomHandler,
  StairType,
  EquipmentType,
  FittingType,
  FurnitureData,
  NewFormatItem,
  FloorPlanShapeType,
  FittingHandler,
  StairHandler,
  ServiceAPI,
  Category,
  RoomType,
  StructureKey,
  RoomEntity,
  convertEntityToJson,
  ObjectHandler,
  EquipmentHandler,
  ElectricalHandler,
  VentilationEquipmentHandler,
  ShapeHandler,
  WallHandler,
  PillarHandler,
  FloorContainerHandler,
  Element,
  BaseItem,
  RoomItem,
  StairItem,
  FittingItem,
  FacilityItem,
  StructureItem,
  ShapeItem,
  FloorType,
  DraftHandler,
  Invoker, // [COMMAND PATTERN]
  MathUtils,
  FacilityHandler,
  IEntity,
  StairEntity,
  EquipmentEntity,
  VentilationEquipmentEntity,
  ElectricalEntity,
  FittingEntity,
  WindowEntity,
  StructureEntity,
  ObjectEntity,
  WallEntity,
  EntityHandler,
  DuplicateEntityCommand,
  ChangeOrderCommand, // [COMMAND PATTERN]
  EditMode,
  RoofLayer,
  PointDrawingRoofHelper,
  RoofHandler,
} from '../../../src';
import type { RoofPolygonData, PointRoofConfig, RoofStyle, HipLineController } from '../../../src';
import { HipLineController as HipLineControllerClass } from '../../../src';
import { IDraft } from '../../../src/Optiframe/Properties';
import { DraftItem } from './constants/DataTypes';
import { RemoveEntityCommand } from '../../../src/Manager/Command/RemoveEntityCommand';
import { RestoreEntityCommand } from '../../../src/Manager/Command/RestoreEntityCommand';
import { DeleteEntityCommand } from '../../../src/Manager/Command/DeleteEntityCommand';
import { Invoker as CommandInvoker } from '../../../src/Manager/Command/Invoker'; // Renamed to avoid conflict with existing Invoker
import {
  updateRoomIdMapFromMenu,
  ROOM_ID_MAP,
} from '../../../src/Optiframe/Utils/RoomIdMap';
import {
  updateImageUrlMapFromMenu,
  getLocalImageUrl,
} from '../../../src/Optiframe/Utils/ImageUrlMapper';
import { DrawMethod } from '../../../src/Services/DataTypes';

type FurnitureType = FittingType | StairType | EquipmentType;
import { cn } from '../../lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

import { CalibrationPopup } from './components/CalibrationPopup';
import { ConfirmationPopup } from './components/ConfirmationPopup';

import { RemovedItemsList } from '@/components/ui/removed-items-list';
import {
  DEFAULT_LEFT_SIDEBAR_ROOM_DATA,
  DEFAULT_LEFT_SIDEBAR_STAIR_DATA,
  DEFAULT_LEFT_SIDEBAR_FITTING_DATA,
  DEFAULT_LEFT_SIDEBAR_HOUSING_EQUIPMENT_DATA,
  DEFAULT_LEFT_SIDEBAR_ELECTRICAL_OBJECT_DATA,
  DEFAULT_LEFT_SIDEBAR_VENTILATION_EQUIPMENT_DATA,
  DEFAULT_LEFT_SIDEBAR_WINDOW_DATA,
  DEFAULT_LEFT_SIDEBAR_STRUCTURE_DATA,
  DEFAULT_LEFT_SIDEBAR_OBJECT_DATA,
  DEFAULT_LEFT_SIDEBAR_SHAPE_DATA,
  DEFAULT_LEFT_SIDEBAR_DRAFT_DATA,
  // DEFAULT_LEFT_SIDEBAR_ELECTRICAL_LIGHTING_DATA,
  // DEFAULT_LEFT_SIDEBAR_ELECTRICAL_SWITCH_DATA
} from './constants/LeftSidebarData';

const Page2D = () => {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const viewerRef = useRef<FloorPlanViewer | null>(null);
  const floorPlanRef = useRef<FloorPlan>(new FloorPlan());

  // Draft Replacement Confirmation State
  const [pendingDraftItem, setPendingDraftItem] = useState<any>(null);
  const [showDraftReplaceConfirm, setShowDraftReplaceConfirm] = useState(false);

  // Helper to load draft
  const loadDraftItem = (draftItem: any) => {
    const imageUrl =
      draftItem.file_url || 'https://placehold.co/600x400?text=Draft+Image';
    viewerRef.current?.enableDraftDrawing(imageUrl);
  };

  // Handle Draft Selection from Sidebar
  const handleDrawDraft = (draftItem: any) => {
    if (draftItem) {
      // Check if a draft already exists
      const draftHandler = DraftHandler.getInstance();
      if (draftHandler.hasEntities()) {
        // Draft exists, ask for confirmation
        setPendingDraftItem(draftItem);
        setShowDraftReplaceConfirm(true);
      } else {
        // No existing draft, proceed directly
        loadDraftItem(draftItem);
      }
    } else {
      viewerRef.current?.disableDraftDrawing();
    }
  };

  const confirmDraftReplace = () => {
    // Clear existing drafts
    const draftHandler = DraftHandler.getInstance();
    draftHandler.removeAll();

    // Load new one
    if (pendingDraftItem) {
      loadDraftItem(pendingDraftItem);
    }

    // Reset state
    setPendingDraftItem(null);
    setShowDraftReplaceConfirm(false);
  };

  const [isLoading, setIsLoading] = useState(true);
  const [gridUnit, setGridUnit] = useState<number>(900); // Changed to match Header default
  const lastJsonPathRef = useRef<string | null>(null);
  const lastFloorTypeRef = useRef<FloorType | null>(null);
  // Removed unused scanData state
  const [currentZoom, setCurrentZoom] = useState<number>(1);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(
    null
  );
  const [selectedElementType, setSelectedElementType] =
    useState<Category | null>(null);
  const [isElementLocked, setIsElementLocked] = useState(false);
  // Removed unused isDrawing state
  const [wallEditMode, setWallEditMode] = useState<EditMode>(EditMode.OFF);
  const wallEditModeRef = useRef<EditMode>(EditMode.OFF);
  const [roomClusterMode, setRoomClusterMode] = useState<boolean>(false);
  const roomClusterModeRef = useRef<boolean>(false);

  const roomHandlerInitializedRef = useRef<boolean>(false);

  // [ADD] RoofLayer ref — always visible on the canvas
  const roofLayerRef = useRef<RoofLayer | null>(null);
  const roofDrawingHelperRef = useRef<PointDrawingRoofHelper | null>(null);
  const [isDrawingRoof, setIsDrawingRoof] = useState(false);

  const [isDraftEditMode, setIsDraftEditMode] = useState(false);
  const [isRemovedItemsPanelOpen, setIsRemovedItemsPanelOpen] = useState(false);

  // [ADD] Context menu state for Room right-click
  const [roomCtxMenu, setRoomCtxMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    roomId: string | null;
  }>({
    visible: false,
    x: 0,
    y: 0,
    roomId: null,
  });

  // [ADD] Context menu state for Roof right-click
  const [roofCtxMenu, setRoofCtxMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    roofId: string | null;
  }>({
    visible: false,
    x: 0,
    y: 0,
    roofId: null,
  });

  // Listen for element selection changes to update lock state
  useEffect(() => {
    if (selectedElementId && viewerRef.current) {
      // Need to check if locked
      // We use a small timeout to ensure the viewer state is updated or just check directly
      // Since isObjectLocked accesses the entities directly, it should be immediate
      const locked = viewerRef.current.isObjectLocked(
        selectedElementId,
        selectedElementType || undefined
      );
      setIsElementLocked(locked);
    } else {
      setIsElementLocked(false);
    }
  }, [selectedElementId, selectedElementType]);

  const handleToggleLock = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedElementId || !viewerRef.current) return;

    const newLockedState = !isElementLocked;
    viewerRef.current.setObjectBlockingMode(
      selectedElementId,
      newLockedState,
      selectedElementType || undefined
    );
    setIsElementLocked(newLockedState);
  };
  const [selectedRoomsForMerge, setSelectedRoomsForMerge] = useState<string[]>(
    []
  );
  // [ADD] Unified Context menu state for Door/Stair/Equipment/Electrical right-click
  type ElementCtxMenuType = Category;
  const [elementCtxMenu, setElementCtxMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    elementId: string | null;
    elementType: ElementCtxMenuType | null;
  }>({
    visible: false,
    x: 0,
    y: 0,
    elementId: null,
    elementType: null,
  });

  // Helper function to get display name for element type
  const getElementDisplayName = (type: ElementCtxMenuType | null): string => {
    if (!type) return 'Element';
    const displayNames: Partial<Record<ElementCtxMenuType, string>> = {
      door: 'Door',
      stair: 'Stair',
      pillar: 'Pillar',
      wall: 'Wall',
      equipment: 'Equipment',
      ventilation_equipment: 'Ventilation Equipment',
      electrical: 'Electrical',
      window: 'Window',
    };
    return displayNames[type] || type.charAt(0).toUpperCase() + type.slice(1);
  };

  // Helper interface for facility handler operations
  interface FacilityHandlerLike {
    getEntity(id: string): {
      identifier: string;
      id: number;
      name: string;
      category: Category;
      imagePath: string;
      width: number;
      height: number;
      attributes: Record<string, unknown>;
      center: { x: number; y: number };
      rotation: number | null;
    } | null;
    createFromPosition(
      position: { x: number; y: number },
      item: FacilityItem
    ): { identifier: string; rotation: number | null } | null;
    render(entity: unknown): void;
  }

  // Helper function to get handler for element type
  const getHandlerForType = (
    type: ElementCtxMenuType | null
  ): FacilityHandlerLike | null => {
    if (!type) return null;
    switch (type) {
      case 'door':
      case 'window':
        return FittingHandler.getInstance() as unknown as FacilityHandlerLike;
      case 'stair':
        return StairHandler.getInstance() as unknown as FacilityHandlerLike;
      case 'equipment':
        return EquipmentHandler.getInstance() as unknown as FacilityHandlerLike;
      case 'ventilation_equipment':
        return VentilationEquipmentHandler.getInstance() as unknown as FacilityHandlerLike;
      case 'electrical':
        return ElectricalHandler.getInstance() as unknown as FacilityHandlerLike;
      case 'pillar':
      case 'wall':
        return EquipmentHandler.getInstance() as unknown as FacilityHandlerLike;
      default:
        return null;
    }
  };

  // Helper function to find Konva group by element ID from stage
  const findKonvaGroupById = (elementId: string | null): Konva.Group | null => {
    if (!elementId || !viewerRef.current) return null;
    const stage = viewerRef.current.getStage();
    if (!stage) return null;
    return stage.findOne(`#${elementId}`) as Konva.Group | null;
  };

  // Unified context menu action handlers
  const handleElementCtxDuplicate = () => {
    if (!elementCtxMenu.elementId || !elementCtxMenu.elementType) return;

    const handler = getHandlerForType(elementCtxMenu.elementType);
    if (!handler) {
      console.warn(
        '[handleElementCtxDuplicate] No handler for type:',
        elementCtxMenu.elementType
      );
      setElementCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    // Get original entity from handler
    const originalEntity = handler.getEntity(elementCtxMenu.elementId);
    if (!originalEntity) {
      console.warn(
        '[handleElementCtxDuplicate] Entity not found:',
        elementCtxMenu.elementId
      );
      setElementCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    // Create new entity with copied data
    const newPosition = {
      x: originalEntity.center.x + 50,
      y: originalEntity.center.y + 50,
    };

    // Create FacilityItem from original entity
    // Keep the same id (element_master_id) from original, handler will create new identifier (UUID)
    const facilityItem: FacilityItem = {
      id: originalEntity.id, // Keep element_master_id (number like 10025)
      key: `${originalEntity.id}_${originalEntity.category}`,
      name_ja: originalEntity.name,
      name_en: originalEntity.name,
      category: originalEntity.category,
      file_url: originalEntity.imagePath,
      width: originalEntity.width || 100,
      height: originalEntity.height || 100,
      attributes: originalEntity.attributes || {},
    };

    // Create new entity via handler
    const newEntity = handler.createFromPosition(newPosition, facilityItem);
    if (newEntity) {
      // Copy rotation if exists
      if (
        originalEntity.rotation !== null &&
        originalEntity.rotation !== undefined
      ) {
        newEntity.rotation = originalEntity.rotation;
      }

      // Add entity to FloorPlan model
      const currentFloorPlan = floorPlanRef.current;
      if (currentFloorPlan) {
        currentFloorPlan.addEntityFromPayload(newEntity as any);
      }

      // Render the new entity (handler already manages entity in its internal collection)
      handler.render(newEntity);

      // Reload viewer to ensure entity is displayed correctly and can be selected
      if (currentFloorPlan && viewerRef.current) {
        const flattenedData =
          currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);
      }

      console.log(
        '[handleElementCtxDuplicate] Created new entity:',
        elementCtxMenu.elementType,
        originalEntity.identifier,
        '->',
        newEntity.identifier
      );
    } else {
      console.warn('[handleElementCtxDuplicate] Failed to create entity');
    }

    setElementCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleElementCtxBringToFront = () => {
    if (!elementCtxMenu.elementId || !elementCtxMenu.elementType) return;

    const group = findKonvaGroupById(elementCtxMenu.elementId);
    if (group) {
      group.moveToTop();
      group.getLayer()?.batchDraw();
      console.log(
        '[handleElementCtxBringToFront] Brought to front:',
        elementCtxMenu.elementType,
        elementCtxMenu.elementId
      );
    } else {
      console.warn(
        '[handleElementCtxBringToFront] Group not found:',
        elementCtxMenu.elementId
      );
    }

    setElementCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleElementCtxSendToBack = () => {
    if (!elementCtxMenu.elementId || !elementCtxMenu.elementType) return;

    const group = findKonvaGroupById(elementCtxMenu.elementId);
    if (group) {
      group.moveToBottom();
      group.getLayer()?.batchDraw();
      console.log(
        '[handleElementCtxSendToBack] Sent to back:',
        elementCtxMenu.elementType,
        elementCtxMenu.elementId
      );
    } else {
      console.warn(
        '[handleElementCtxSendToBack] Group not found:',
        elementCtxMenu.elementId
      );
    }

    setElementCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleElementCtxRotate = () => {
    if (!elementCtxMenu.elementId || !elementCtxMenu.elementType) return;

    const group = findKonvaGroupById(elementCtxMenu.elementId);
    if (group) {
      // Rotate 90 degrees
      const currentRotation = group.rotation() || 0;
      group.rotation((currentRotation + 90) % 360);
      group.getLayer()?.batchDraw();
      console.log(
        '[handleElementCtxRotate] Rotated:',
        elementCtxMenu.elementType,
        elementCtxMenu.elementId,
        'to',
        (currentRotation + 90) % 360
      );

      // Also update entity rotation if handler exists
      const handler = getHandlerForType(elementCtxMenu.elementType);
      if (handler) {
        const entity = handler.getEntity(elementCtxMenu.elementId);
        if (entity && 'rotation' in entity) {
          (entity as { rotation: number | null }).rotation =
            (currentRotation + 90) % 360;
        }
      }
    } else {
      console.warn(
        '[handleElementCtxRotate] Group not found:',
        elementCtxMenu.elementId
      );
    }

    setElementCtxMenu((s) => ({ ...s, visible: false }));
  };

  // [ADD] Modal state for merge error
  const [mergeErrorModal, setMergeErrorModal] = useState<{
    visible: boolean;
    message: string;
  }>({
    visible: false,
    message: '',
  });

  // Sidebar data state - initialized with default data
  const [sidebarData, setSidebarData] = useState<Element<BaseItem>[]>([
    DEFAULT_LEFT_SIDEBAR_ROOM_DATA,
    DEFAULT_LEFT_SIDEBAR_STAIR_DATA,
    DEFAULT_LEFT_SIDEBAR_FITTING_DATA,
    DEFAULT_LEFT_SIDEBAR_HOUSING_EQUIPMENT_DATA,
    DEFAULT_LEFT_SIDEBAR_ELECTRICAL_OBJECT_DATA,
    DEFAULT_LEFT_SIDEBAR_VENTILATION_EQUIPMENT_DATA,
    DEFAULT_LEFT_SIDEBAR_WINDOW_DATA,
    DEFAULT_LEFT_SIDEBAR_STRUCTURE_DATA,
    DEFAULT_LEFT_SIDEBAR_SHAPE_DATA,
    DEFAULT_LEFT_SIDEBAR_OBJECT_DATA,
    DEFAULT_LEFT_SIDEBAR_DRAFT_DATA,
  ]);

  // Load menu data from API
  // Track rooms đang được resize để tránh xử lý nhiều lần
  const resizingRooms = useRef<Set<string>>(new Set());

  useEffect(() => {
    const loadMenuData = async () => {
      const apiLayer = ServiceAPI.getInstance();
      // URL to menu data JSON file - can be configured via environment variable
      const menuDataUrl = process.env.NEXT_PUBLIC_MENU_DATA_URL || '/menu/';

      // Categories to load
      const categories: Category[] = Object.values(Category);

      console.log('SIDEBAR DATA (1)', sidebarData);
      // Start with default data
      const updatedData = [...sidebarData];
      // console.log("UPDATED DATA (1)", updatedData)
      // Load data for each category
      for (const category of categories) {
        try {
          const fileName = `${category.toLowerCase()}_menu.json`;
          //console.log(`Loading menu data from ${menuDataUrl + fileName} for category ${category}`);
          const element = await ServiceAPI.getInstance().loadJsonmMenuData(
            menuDataUrl + fileName,
            category
          );

          // [ADD] Dynamic update room colors mapping
          if (category === Category.ROOM && element && element.items) {
            console.log(
              '[Page2D] Updating dynamic room colors from fetched menu data'
            );
            updateRoomIdMapFromMenu(element.items);

            // [FIX] Update existing rooms with new colors
            const currentFloorPlan = floorPlanRef.current;
            if (currentFloorPlan) {
              const rooms = currentFloorPlan.getRoomEntities();
              let hasChanges = false;

              rooms.forEach((room) => {
                // Check if room has an ID that maps to formatting rules
                // room.id comes from element_master_id for scan data
                const mapping = ROOM_ID_MAP[room.id as number];
                if (mapping) {
                  let changed = false;
                  if (
                    mapping.wall_color &&
                    room.wallColor !== mapping.wall_color
                  ) {
                    room.wallColor = mapping.wall_color;
                    changed = true;
                  }
                  if (
                    mapping.background_color &&
                    room.backgroundColor !== mapping.background_color
                  ) {
                    room.backgroundColor = mapping.background_color;
                    changed = true;
                  }
                  if (changed) {
                    hasChanges = true;
                  }
                }
              });

              if (hasChanges && viewerRef.current) {
                viewerRef.current.render(true); // Force re-render
                console.log(
                  '[Page2D] Updated existing rooms with new colors from menu'
                );
              }
            }
          }

          // [ADD] Dynamic update image URL mapping
          if (element && element.items) {
            // console.log(`[Page2D] Updating image URLs for category ${category}`);
            updateImageUrlMapFromMenu(category, element.items);

            // [ADD] Update existing facility entities (imagePath)
            const currentFloorPlan = floorPlanRef.current;
            if (currentFloorPlan) {
              const allEntities = currentFloorPlan.entities.items;
              let hasEntityChanges = false;

              // Map for faster lookup keys = item.id (numeric)
              const itemMap = new Map();
              element.items.forEach((item: any) => {
                if (item.id) itemMap.set(Number(item.id), item);
              });

              allEntities.forEach((entity: any) => {
                // Match category
                // entity.category is typically string matching Category or Category enum
                if (entity.category === category) {
                  const item = itemMap.get(Number(entity.id));
                  if (item) {
                    // Resolve new image path using the updated maps
                    const newImagePath = getLocalImageUrl(
                      entity.id,
                      category,
                      item.file_url
                    );

                    // Check if imagePath property exists and is different
                    if (
                      newImagePath &&
                      (entity as any).imagePath !== undefined &&
                      (entity as any).imagePath !== newImagePath
                    ) {
                      (entity as any).imagePath = newImagePath;
                      hasEntityChanges = true;
                      console.log(
                        `[Page2D] Updated imagePath for entity ${entity.identifier} (${entity.id})`
                      );
                    }
                  }
                }
              });

              if (hasEntityChanges && viewerRef.current) {
                console.log(
                  `[Page2D] Render triggered by entity updates for category ${category}`
                );
                viewerRef.current.render(true);
              }
            }
          }

          if (element && element.items) {
            const categoryIndex = updatedData.findIndex(
              (cat) => cat.category === category
            );

            if (categoryIndex !== -1) {
              // Update the entire Element with loaded data
              updatedData[categoryIndex] = element;
              // console.log(`✅ Loaded ${element.items.length} items for category ${category}`);
            } else {
              // Add new category if it doesn't exist in default data
              updatedData.push(element);
              // console.log(`✅ Added new category ${category} with ${element.items.length} items`);
            }
          }
        } catch (error) {
          console.warn(
            `Failed to load data for category ${category}, using default:`,
            error
          );
        }
      }
      console.log('UPDATED DATA', updatedData);
      // Cập nhật floor plan nếu có thay đổi về màu sắc phòng
      // Update sidebar data
      setSidebarData(updatedData);
    };

    loadMenuData();
  }, []);

  // Add by Long
  const [shapeCtxMenu, setShapeCtxMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    shapeId: string | null;
    shapeData: any | null;
  }>({
    visible: false,
    x: 0,
    y: 0,
    shapeId: null,
    shapeData: null,
  });

  const [selectedShapeType, setSelectedShapeType] = useState<ShapeItem | null>(
    null
  );

  // Draft Calibration State
  const [calibrationData, setCalibrationData] = useState<{
    pixelDistance: number;
    currentDistance: number;
    p1: any;
    p2: any;
  } | null>(null);
  const [draftRealLength, setDraftRealLength] = useState<string>('');

  // End add

  // Watch URL changes và tự động reload khi jsonPath hoặc floorType thay đổi
  // Lấy giá trị từ URL để sử dụng trong dependency array
  const jsonPathFromUrl = searchParams.get('jsonPath');
  const floorTypeFromUrl = searchParams.get('floorType') as FloorType | null;
  // Tạo một key string từ searchParams để trigger re-render khi URL thay đổi
  const searchParamsKey = `${jsonPathFromUrl || ''}_${floorTypeFromUrl || ''}`;

  useEffect(() => {
    // Chỉ reload nếu viewer đã được khởi tạo
    if (!viewerRef.current || !roomHandlerInitializedRef.current) {
      console.log('[Page2D] Viewer not initialized yet, skipping URL reload');
      return;
    }

    const defaultJsonPath = '/assets/Scan_1/DATA_JSON_FORMAT.json'; // Default to F1 (Scan_1)
    const defaultFloorType = FloorType.F1;

    const jsonPath = jsonPathFromUrl || defaultJsonPath;
    const floorType = floorTypeFromUrl || defaultFloorType;

    console.log('[Page2D] useEffect triggered - URL params:', {
      jsonPathFromUrl,
      floorTypeFromUrl,
      jsonPath,
      floorType,
      lastJsonPath: lastJsonPathRef.current,
      lastFloorType: lastFloorTypeRef.current,
      searchParamsKey,
    });

    // Chỉ reload nếu jsonPath hoặc floorType thay đổi
    if (
      jsonPath !== lastJsonPathRef.current ||
      floorType !== lastFloorTypeRef.current
    ) {
      console.log('[Page2D] ✅ URL changed, reloading data:', {
        jsonPath,
        floorType,
      });
      lastJsonPathRef.current = jsonPath;
      lastFloorTypeRef.current = floorType;
      handleAutoLoad(jsonPath, floorType);
    } else {
      console.log('[Page2D] ⏭️ URL params unchanged, skipping reload');
    }
    // Sử dụng searchParamsKey để trigger re-render khi URL thay đổi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsKey, pathname]);

  useEffect(() => {
    // if (roomHandlerInitializedRef.current) return;
    // roomHandlerInitializedRef.current = true;
    // renderFloorPlan();
    if (!roomHandlerInitializedRef.current) {
      roomHandlerInitializedRef.current = true;
      renderFloorPlan();
    }
    const eventBus = EventBus.getInstance();

    // Helper function to get comprehensive room information
    const getRoomInfo = (
      roomId: string,
      additionalInfo: Record<string, any> = {}
    ) => {
      const roomInfo: any = { roomId, ...additionalInfo };

      const roomHandler = RoomHandler.getInstance();
      if (roomHandler) {
        const roomEntity = roomHandler.getEntity(roomId);
        if (roomEntity) {
          roomInfo.roomName = roomEntity.name;
          roomInfo.polygon = roomEntity.polygon;
          // Convert walls to simple format with all fields
          // roomInfo.walls = roomEntity.wallEntities.map(wall => ({
          //   id: wall.identifier,
          //   type: wall.wallType || 'existing',
          //   startPoint: wall.startPoint,
          //   endPoint: wall.endPoint,
          //   length: wall.length?.toFixed(2),
          // }));
          roomInfo.area = roomEntity.areaSquareMeters?.toFixed(2);
          roomInfo.perimeter = roomEntity.floorPerimeter?.toFixed(2);
          roomInfo.wallPerimeter = roomEntity.wallPerimeter?.toFixed(2);

          // Add segments info (same format as room-segments-changed)
          if (roomEntity.edgeLengths && roomEntity.edgeLengths.length > 0) {
            roomInfo.segments = roomEntity.edgeLengths.map((edge) => ({
              startPoint: { x: edge.polygon1.x, y: edge.polygon1.y },
              endPoint: { x: edge.polygon2.x, y: edge.polygon2.y },
              length: edge.length?.toFixed(2),
            }));
            roomInfo.segmentsCount = roomInfo.segments.length;
            roomInfo.totalSegmentsLength = roomInfo.segments
              .reduce(
                (sum: number, seg: any) => sum + parseFloat(seg.length || 0),
                0
              )
              .toFixed(2);
          }

          // Add annotationData (same format as room-segments-changed)
          roomInfo.annotationData = {
            areaSquareMeters: roomEntity.areaSquareMeters,
            identifier: roomEntity.identifier,
            isScanData: roomEntity.isScanData || false,
            item_type: 'room',
            parentIdentifier: roomEntity.parentIdentifier || null,
            perimeter: roomEntity.floorPerimeter,
            polygonCorners: roomEntity.polygon?.map((p) => [p.x, p.y, 0]) || [],
            referenceOriginTransform: null,
            story: roomEntity.story || 0,
            transform: roomEntity.transform
              ? roomEntity.transform.toArray()
              : [],
            walls: roomEntity.wallEntities.map((wall) => ({
              id: wall.identifier,
              type: wall.wallType || 'existing',
              startPoint: wall.startPoint,
              endPoint: wall.endPoint,
              center: wall.center,
              length: wall.length?.toFixed(2),
              thickness: wall.thickness,
              height: wall.height,
              rotation: wall.rotation,
              transform: wall.transform ? wall.transform.toArray() : [],
              scale: wall.scale,
              isScanData:
                wall.isScanData !== undefined ? wall.isScanData : true,
              isVisible: wall.isVisible !== undefined ? wall.isVisible : true,
              parentRoomId: wall.parentIdentifier || roomId,
            })),
          };
        }
      }

      return roomInfo;
    };

    // Listen for grid module changes from Header
    const handleGridModuleChanged = (module: number) => {
      setGridUnit(module);
      if (viewerRef.current) {
        viewerRef.current.setGridUnit(module);
      }
    };

    // [ADD] Listen for rotation snap change
    const handleRotationSnapChanged = (step: number) => {
      FittingHandler.getInstance().updateRotationSnaps(step);
      StairHandler.getInstance().updateRotationSnaps(step);
      EquipmentHandler.getInstance().updateRotationSnaps(step);
      VentilationEquipmentHandler.getInstance().updateRotationSnaps(step);
      ElectricalHandler.getInstance().updateRotationSnaps(step);
      ShapeHandler.getInstance().updateRotationSnaps(step);
    };
    eventBus.on('rotation-snap-step-changed', handleRotationSnapChanged);

    // Listen for merge selected rooms request from Header
    const handleMergeSelectedRoomsRequested = () => {
      console.log('[Page2D] Merge selected rooms requested from Header');
      if (viewerRef.current) {
        const mergedRoom = viewerRef.current.mergeSelectedRooms();
        if (mergedRoom) {
          console.log('[Page2D] Selected rooms merged successfully');
          // Update viewer sau khi merge
          const currentFloorPlan = floorPlanRef.current;
          if (currentFloorPlan) {
            const flattenedData =
              currentFloorPlan.getFlattenedActiveElementsForViewer();
            viewerRef.current?.loadData(
              flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
            );
            viewerRef.current?.render(true);
          }
        } else {
          console.warn(
            '[Page2D] Failed to merge selected rooms (need at least 2 rooms selected)'
          );
        }
      } else {
        console.warn('[Page2D] viewerRef.current is null, cannot merge rooms');
      }
    };

    // Listen for merge failed event
    const handleRoomMergeFailed = (payload: {
      reason: string;
      message: string;
      timestamp: number;
    }) => {
      console.log('[Page2D] Room merge failed:', payload);
      setMergeErrorModal({
        visible: true,
        message:
          payload.message ||
          'Các phòng không thể được nối lại. Vui lòng kiểm tra phòng bạn đã chọn.',
      });
    };

    // [ADD] Listen for rotation snap invalid input
    const handleRotationSnapInvalid = (payload: { message: string }) => {
      setMergeErrorModal({
        visible: true,
        message: payload.message,
      });
    };
    eventBus.on('rotation-snap-invalid', handleRotationSnapInvalid);

    // Listen for existing mode toggled from Header
    const handleExistingModeToggled = (payload: { enabled: boolean }) => {
      console.log(
        '[Page2D] Existing mode toggled from Header:',
        payload.enabled
      );
      if (viewerRef.current) {
        viewerRef.current.setRoomGroupsReducedOpacity(payload.enabled);
      }
    };
    eventBus.on('existing-mode-toggled', handleExistingModeToggled);
    const handleBlockingModeToggled = (payload: { enabled: boolean }) => {
      console.log(
        '[Page2D] Blocking mode toggled from Header:',
        payload.enabled
      );
      if (viewerRef.current) {
        viewerRef.current.setObjectsBlockingMode(payload.enabled);
      }
    };
    eventBus.on('blocking-mode-toggled', handleBlockingModeToggled);
    const handleGetAngles = () => {
      if (viewerRef.current) {
        const angles = viewerRef.current.calculateConvexConcaveAngle();
        console.log('Angles of rooms:', angles);
      }
    };
    eventBus.on('get-angles', handleGetAngles);
    // Handler gộp cho tất cả room merge cases (case1, case2, case3)
    const handleRoomMerged = (payload: {
      case: 'case1' | 'case2' | 'case3';
      roomData: any;
      oldRoomData: any[];
    }) => {
      const caseLabels: Record<string, string> = {
        case1: 'Duplicate JSON room',
        case2: 'Merge JSON rooms',
        case3: 'Oversize detected',
      };

      const newRoomId = payload.roomData?.annotation?.identifier;
      const roomInfo = getRoomInfo(newRoomId, {
        case: payload.case,
        caseLabel: caseLabels[payload.case] || payload.case,
        oldRoomCount: payload.oldRoomData?.length || 0,
        oldRoomIds: payload.oldRoomData?.map(
          (r: any) => r?.annotation?.identifier
        ),
      });

      console.log(`[Page2D] [ONCHANGE] room-merged`, roomInfo);

      // Lưu thông tin merge vào room entity để có thể lấy lại khi save
      if (payload.roomData?.annotation?.identifier && floorPlanRef.current) {
        const roomEntities = floorPlanRef.current.getRoomEntities();
        const mergedRoomEntity = roomEntities.find(
          (re) => re.identifier === payload.roomData.annotation.identifier
        );

        if (mergedRoomEntity) {
          // Lưu thông tin merge vào attributes
          if (!mergedRoomEntity.attributes) {
            mergedRoomEntity.attributes = {};
          }
          mergedRoomEntity.attributes.mergeCase = payload.case;
          mergedRoomEntity.attributes.oldRoomData = payload.oldRoomData;
          mergedRoomEntity.attributes.isMergedRoom = true;

          console.log('[Page2D] Saved merge info to room entity:', {
            roomId: mergedRoomEntity.identifier,
            mergeCase: payload.case,
            oldRoomCount: payload.oldRoomData.length,
          });
        }
      }
    };

    const handleRoomSelected = (selectedRoomIds: string[]) => {
      const roomId = selectedRoomIds.length > 0 ? selectedRoomIds[0] : null;
      setSelectedRoomId(roomId);
      // Also set selectedElementId and selectedElementType for delete button and other features
      setSelectedElementId(roomId);
      setSelectedElementType(roomId ? Category.ROOM : null);

      // Update viewer's selected element state
      if (viewerRef.current) {
        viewerRef.current.setSelectedElementId(roomId);
      }

      // Log thông tin chu vi khi click vào room (chỉ console.log, không hiển thị alert)
      if (roomId && floorPlanRef.current) {
        const roomEntities = floorPlanRef.current.getRoomEntities();
        const roomEntity = roomEntities.find((re) => re.identifier === roomId);
        if (roomEntity) {
          // Đảm bảo dữ liệu chu vi đã được tính toán
          if (!roomEntity.floorPerimeter || !roomEntity.wallPerimeter) {
            roomEntity.updateCalculatedData();
          }

          // Chỉ log ra console, không hiển thị alert
          // floorPerimeter và wallPerimeter giống nhau, chỉ hiển thị Perimeter
          console.log('[ROOM SELECTED] Thông tin chu vi:', {
            roomId: roomId,
            roomName: roomEntity.name,
            Perimeter: roomEntity.wallPerimeter.toFixed(2) + 'm',
          });
        }
      }
    };

    const handleRoomDeleted = (event: {
      roomId: string;
      roomName: string;
      roomsRemaining: number;
      roomData: NewFormatItem;
    }) => {
      const roomInfo = getRoomInfo(event.roomId, {
        roomsRemaining: event.roomsRemaining,
      });

      console.log('[Page2D] [ONCHANGE] room-deleted', roomInfo);
      setSelectedRoomId(null);
      setSelectedElementId(null);
      if (viewerRef.current) {
        viewerRef.current.setSelectedElementId(null);
      }
    };
    const handleRoomRemoved = (event: {
      roomId: string;
      roomName: string;
      roomsRemaining: number;
      roomData: NewFormatItem;
    }) => {
      const roomInfo = getRoomInfo(event.roomId, {
        roomsRemaining: event.roomsRemaining,
      });

      console.log('[Page2D] [ONCHANGE] room-removed', roomInfo);
      setSelectedRoomId(null);
      setSelectedElementId(null);
      if (viewerRef.current) {
        viewerRef.current.setSelectedElementId(null);
      }
    };

    const handleFacilityDeleted = (event: {
      identifier: string;
      name: string;
      timestamp: Date;
      facilityData: NewFormatItem;
    }) => {
      console.log('Onchange deleted', event);
    };
    const handleFacilityRemoved = (event: {
      identifier: string;
      name: string;
      timestamp: Date;
      facilityData: NewFormatItem;
    }) => {
      console.log('Onchange removed', event);
    };
    const handleRoomDuplicated = (event: {
      originalRoomId: string;
      originalRoomName: string;
      newRoomId: string;
      newRoomName: string;
      offset: { x: number; y: number; z: number };
      timestamp: number;
      roomData: NewFormatItem;
    }) => {
      const roomInfo = getRoomInfo(event.newRoomId, {
        originalRoomId: event.originalRoomId,
        originalRoomName: event.originalRoomName,
        offset: event.offset,
      });

      console.log('[Page2D] [ONCHANGE] room-duplicated', roomInfo);
      setSelectedRoomId(event.newRoomId);
    };

    const handleRoomOrderChanged = (event: {
      roomId: string;
      roomName: string;
      action: string;
      roomData: NewFormatItem;
    }) => {
      console.log('Room order changed:', event);
    };

    const handleRoomsDragged = (
      payload: Array<{
        roomId: string;
        delta: { x: number; y: number };
        roomData: NewFormatItem;
      }>
    ) => {
      console.log('rooms drag payload:', payload);
    };

    // Tự động emit kết quả khi có sự kiện room-dragged
    const handleRoomDragged = (payload: {
      roomData: NewFormatItem;
      wallsData?: any[];
    }) => {
      const roomId = payload.roomData.annotation?.identifier;
      if (!roomId) {
        console.warn('[Page2D] No room ID found in dragged payload');
        return;
      }

      const roomInfo = getRoomInfo(roomId);

      // Log đầy đủ room data và walls data
      console.log('[Page2D] [ONCHANGE] room-dragged', {
        ...roomInfo,
        // walls: payload.wallsData,
        // wallsCount: payload.wallsData?.length || 0
      });

      if (!viewerRef.current) return;

      // RoomHandler đã cập nhật transform và walls rồi, chỉ cần reload viewer
      // Reload data từ FloorPlan model và render lại
      const floorPlan = floorPlanRef.current;
      if (!floorPlan) return;

      const updatedFlattenedData =
        floorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        updatedFlattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);

      // Emit merged rooms result sau khi drag
      console.log('[Page2D] Room dragged, emitting merged rooms result');
    };
    const handleRoomResized = (payload: {
      roomId: string;
      newPolygon: { x: number; y: number }[];
      newCenter: { x: number; y: number };
      newTransform: number[];
      data: NewFormatItem;
      perimeter: number;
      area: number;
      edgeLengths: Array<{
        polygon1: { x: number; y: number };
        polygon2: { x: number; y: number };
        length: number;
      }>;
    }) => {
      const roomInfo = getRoomInfo(payload.roomId, {
        newPolygon: payload.newPolygon,
        payloadArea: payload.area?.toFixed(2),
        payloadPerimeter: payload.perimeter?.toFixed(2),
        payloadEdgeLengths: payload.edgeLengths?.map((edge) => ({
          from: edge.polygon1,
          to: edge.polygon2,
          length: edge.length?.toFixed(2),
        })),
      });

      console.log('[Page2D] [ONCHANGE] room-resized', roomInfo);

      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;

      // Cập nhật geometry trong FloorPlan model
      const success = currentFloorPlan.updateRoomGeometry(
        payload.roomId,
        payload.newPolygon,
        payload.newCenter,
        payload.newTransform
      );

      if (success) {
        // Reload data từ FloorPlan model và render lại
        const updatedFlattenedData =
          currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          updatedFlattenedData as Parameters<
            typeof viewerRef.current.loadData
          >[0]
        );
        viewerRef.current.render(true);
      } else {
        console.warn(
          `[Page2D] Failed to update room geometry for room: ${payload.roomId}`
        );
      }
    };

    // [ADD] Handle Room Node Dragged (Vertex manipulation)
    const handleRoomNodeDragged = (payload: {
      roomId: string;
      roomName: string;
      nodeId: string;
      polygonIndex: number;
      newPosition: { x: number; y: number };
      newPolygon: { x: number; y: number }[];
      newCenter: { x: number; y: number };
      data: NewFormatItem;
      // Wall data
      walls: Array<{
        id: string;
        startPoint: { x: number; y: number };
        endPoint: { x: number; y: number };
        length: number;
        thickness?: number;
        height?: number;
        isVisible?: boolean;
        parentRoomId?: string;
      }>;
      wallsCount: number;
      // Perimeter and area data
      area: number;
      perimeter: number;
      wallPerimeter: number;
      // Edge lengths (segments)
      edgeLengths: Array<{
        startPoint: { x: number; y: number };
        endPoint: { x: number; y: number };
        length: number;
      }>;
    }) => {
      // Log comprehensive room node drag info with walls, perimeter, and area
      console.log('[Page2D] [ONCHANGE] room-node-dragged', {
        roomId: payload.roomId,
        roomName: payload.roomName,
        nodeId: payload.nodeId,
        polygonIndex: payload.polygonIndex,
        newPosition: payload.newPosition,
        newPolygon: payload.newPolygon,
        newCenter: payload.newCenter,
        // Wall data
        walls: payload.walls,
        wallsCount: payload.wallsCount,
        // Perimeter and area data
        area: payload.area?.toFixed(2),
        perimeter: payload.perimeter?.toFixed(2),
        wallPerimeter: payload.wallPerimeter?.toFixed(2),
        // Edge lengths (segments)
        edgeLengths: payload.edgeLengths?.map((edge) => ({
          startPoint: edge.startPoint,
          endPoint: edge.endPoint,
          length: edge.length?.toFixed(2),
        })),
        // Full data for reference
        data: payload.data,
      });
    };
    eventBus.on('room-node-dragged', handleRoomNodeDragged);

    const handleZoomChanged = (event: {
      scale: number;
      percentage: number;
    }) => {
      setCurrentZoom(event.scale);
    };

    // Add by Long
    const handleShapeCreated = (payload: any) => {
      console.log('Shape created:', payload);
      setAllHandlersSelection(true);
      eventBus.emit('drawing-mode-reset');
      // Update floor plan state if needed
    };

    const handleShapeSelectionChanged = (payload: any) => {
      console.log('Shape selection changed:', payload);
    };

    // Add by Long - Shape context menu handler
    const handleShapeContextMenu = (payload: {
      shapeId: string;
      shapeData: NewFormatItem;
      top: number;
      left: number;
    }) => {
      console.log('[SHAPE] Shape context menu:', {
        shapeId: payload.shapeId,
        data: payload.shapeData,
      });

      setSelectedElementId(payload.shapeId);
      setSelectedElementType(Category.SHAPE);
      setShapeCtxMenu({
        visible: true,
        x: payload.left,
        y: payload.top,
        shapeId: payload.shapeId,
        shapeData: payload.shapeData,
      });
    };
    const handleShapeUpdateProperty = (payload: {
      id: string;
      properties: Record<string, any>;
      shapeData: NewFormatItem;
    }) => {
      console.log('[SHAPE] Updating property:', payload);
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan) return;

      // 1. Update the Source of Truth (FloorPlan Model)
      // We assume floorPlanRef.current has a 'shapes' array.
      const shape = currentFloorPlan.shapes?.find(
        (s: any) => s.id === payload.id
      );

      if (shape) {
        // Merges the new properties (e.g., { text: "New Value" }) into the shape object
        Object.assign(shape, payload.properties);
        console.log('[SHAPE] Shape model updated:', shape);

        // Optional: If you have an auto-save function, trigger it here
        // handleAutoSave();
      } else {
        console.warn('[SHAPE] Shape not found in model:', payload.id);
      }
    };
    const handleShapeTransformed = (payload: {
      shapeId: string;
      transform: {
        x: number;
        y: number;
        rotation: number;
        scaleX: number;
        scaleY: number;
        width: number;
        height: number;
      };
      shapeData: NewFormatItem;
    }) => {
      console.log('[SHAPE] Shape transformed:', payload);
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan) return;

      // Find the shape in the FloorPlan model
      // We assume 'shapes' exists on your FloorPlan class based on previous context
      const shape = currentFloorPlan.shapes?.find(
        (s: any) => s.id === payload.shapeId
      );

      if (shape) {
        // Update geometric properties
        shape.x = payload.transform.x;
        shape.y = payload.transform.y;
        shape.rotation = payload.transform.rotation;
        shape.scaleX = payload.transform.scaleX;
        shape.scaleY = payload.transform.scaleY;
      } else {
        console.warn(
          '[SHAPE] Shape not found for transform update:',
          payload.shapeId
        );
      }
    };
    const handleShapeDragged = (payload: {
      shapeId: string;
      newPosition: { x: number; y: number };
      shapeData: NewFormatItem;
    }) => {
      console.log('[SHAPE] Shape dragged:', payload);
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan) return;

      const shape = currentFloorPlan.shapes?.find(
        (s: any) => s.id === payload.shapeId
      );

      if (shape) {
        shape.x = payload.newPosition.x;
        shape.y = payload.newPosition.y;
      }
    };
    eventBus.on('shape-dragged', handleShapeDragged);
    eventBus.on('shape-transformed', handleShapeTransformed);
    eventBus.on('shape-context-menu', handleShapeContextMenu);
    eventBus.on('shape-update-property', handleShapeUpdateProperty);

    // [ADD] Add roof context menu handler
    const handleRoofContextMenu = (payload: {
      roofId: string;
      x: number;
      y: number;
    }) => {
      console.log('[ROOF] Roof context menu:', payload);
      setSelectedElementId(payload.roofId);
      setSelectedElementType(Category.ROOF as any);
      setRoofCtxMenu({
        visible: true,
        x: payload.x,
        y: payload.y,
        roofId: payload.roofId,
      });
    };
    eventBus.on('roof-contextmenu', handleRoofContextMenu);

    const handleDraftCalibrationPicked = (payload: any) => {
      console.log('[Page2D] Draft calibration picked:', payload);
      setCalibrationData(payload);
      setDraftRealLength('');
    };
    eventBus.on('draft-calibration-picked', handleDraftCalibrationPicked);

    // End add

    const handleWallClicked = (payload: {
      roomId: string;
      wallIndex: number;
      wallId: string;
    }) => {
      console.log('Wall clicked:', payload);
      const currentFloorPlan = floorPlanRef.current;

      if (!currentFloorPlan) return;

      // Handle based on current wall edit mode - use ref to get latest value
      const currentMode = wallEditModeRef.current;
      console.log('Current wallEditMode from ref:', currentMode);

      if (currentMode === EditMode.ADD) {
        // Add/restore the wall
        console.log('add walled');
        const success = currentFloorPlan.addWall(payload.wallId);
        if (success) {
          const flattenedData =
            currentFloorPlan.getFlattenedActiveElementsForViewer();
          viewerRef.current?.loadData(
            flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
          );
          viewerRef.current?.render(true);
        }
      } else if (currentMode === EditMode.REMOVE) {
        // Remove/delete the wall
        console.log('remove walled');
        const success = currentFloorPlan.removeWall(payload.wallId);
        if (success) {
          const flattenedData =
            currentFloorPlan.getFlattenedActiveElementsForViewer();
          viewerRef.current?.loadData(
            flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
          );
          viewerRef.current?.render(true);
        }
      }
    };
    const handleRoomCreated = (payload: any) => {
      const roomInfo = getRoomInfo(payload.roomId, {
        category: payload.category,
      });

      console.log('[Page2D] [ONCHANGE] room-created', roomInfo);
      setAllHandlersSelection(true);
      eventBus.emit('drawing-mode-reset');

      // Select room if roomId is provided
      if (payload.roomId) {
        setSelectedRoomId(payload.roomId);
        console.log('[FLOW MỚI] Room selected:', payload.roomId);
      }

      // [ADD] Add walls to FloorPlan.entities
      // Ensure that when a room is created, its walls are also added to the global entities list
      const currentFloorPlan = floorPlanRef.current;
      if (currentFloorPlan && payload.roomEntity) {
        const roomEntity = payload.roomEntity as RoomEntity;
        if (roomEntity.wallEntities && roomEntity.wallEntities.length > 0) {
          // console.log(`[handleRoomCreated] Adding ${roomEntity.wallEntities.length} walls to FloorPlan for room ${payload.roomId}`);
          roomEntity.wallEntities.forEach((wall) => {
            // Check if wall is already in the collection (avoid duplicates)
            if (!currentFloorPlan.entities.getByIdentifier(wall.identifier)) {
              currentFloorPlan.entities.add(wall);
              console.log(
                `[handleRoomCreated] Added wall ${wall.identifier} to FloorPlan`
              );
            }
          });
        }
      }

      // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    };

    // Handle structure (wall/pillar) creation
    const handleStructureCreated = (payload: any) => {
      console.log('Structure created:', payload);
      setAllHandlersSelection(true);
      eventBus.emit('drawing-mode-reset');
      // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    };

    // Handle draft creation
    const handleDraftCreated = (payload: any) => {
      console.log('Draft created:', payload);
      setAllHandlersSelection(true);
      eventBus.emit('drawing-mode-reset');

      // Force refresh viewer
      if (viewerRef.current) {
        // If the payload has entity, maybe we can select it?
        if (payload.entity) {
          // draftHandler.select(payload.entity.identifier) ...
        }
        viewerRef.current.render(true);
      }
    };
    eventBus.on('draft-created', handleDraftCreated);

    // Handle furniture creation (unified for all furniture types)
    // const handleFacilityCreated = (payload: any) => {
    //   console.log('[FACILITY] Facility created:', payload);

    //   const category = payload.category;
    //   const entityId = payload.entityId;
    //   const entityData = payload.entityData;

    //   // Xử lý riêng cho stair
    //   if (category === 'stair' || category === Category.STAIR) {
    //     // Log giống như Room created để hiển thị đầy đủ object trong console
    //     console.log('Stair created:', {
    //       stairEntity: payload.entityData,
    //       stairId: entityId,
    //       category: category,
    //       stairData: entityData,
    //       payload: payload
    //     });

    //     // Log JSON string để kiểm tra format
    //     console.log('[STAIR] Stair JSON:', JSON.stringify(entityData, null, 2));

    //     // Reload và render lại để hiển thị stair mới
    //     const currentFloorPlan = floorPlanRef.current;
    //     if (currentFloorPlan && viewerRef.current) {
    //       const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();

    //       // Kiểm tra stair có trong flattenedData không
    //       const stairInFurniture = flattenedData.furniture?.find((f: any) =>
    //         (f.id === entityId || f.identifier === entityId) && f.type === 'stair'
    //       );
    //       console.log('[STAIR] Stair in flattenedData:', {
    //         found: !!stairInFurniture,
    //         stairData: stairInFurniture,
    //         totalFurniture: flattenedData.furniture?.length || 0
    //       });

    //       viewerRef.current.loadData(
    //         flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
    //       );
    //       viewerRef.current.render(true);
    //       console.log('[STAIR] Stair created and viewer updated');
    //     }
    //   }

    //   // Xử lý riêng cho door
    //   if (category === 'door' || category === Category.DOOR) {
    //     // Log giống như Room created để hiển thị đầy đủ object trong console
    //     console.log('Door created:', {
    //       doorEntity: payload.entityData,
    //       doorId: entityId,
    //       category: category,
    //       doorData: entityData,
    //       payload: payload
    //     });

    //     // Log JSON string để kiểm tra format
    //     console.log('[DOOR] Door JSON:', JSON.stringify(entityData, null, 2));
    //   }

    //   // Xử lý riêng cho opening
    //   if (category === 'opening' || category === Category.OPENING) {
    //     // Log giống như Room created để hiển thị đầy đủ object trong console
    //     console.log('Opening created:', {
    //       openingEntity: payload.entityData,
    //       openingId: entityId,
    //       category: category,
    //       openingData: entityData,
    //       payload: payload
    //     });

    //     // Log JSON string để kiểm tra format
    //     console.log('[OPENING] Opening JSON:', JSON.stringify(entityData, null, 2));
    //   }

    //   // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    // };

    // const handleFacilityDragged = (payload: any) => {
    //   console.log('Facility dragged:', payload);
    //   // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    // };
    // const handleFacilityResized = (payload: any) => {
    //   console.log('Facility resized:', payload);
    //   // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    // };

    const handleFacilityDataChanged = (payload: any) => {
      console.log('Facility data changed:', payload);
      // Re-enable selection if a new facility was created
      if (payload.isCreated) {
        setAllHandlersSelection(true);
        eventBus.emit('drawing-mode-reset');
      }
      // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    };

    // const handleFurnitureRotated = (payload: { id: string; type: string; angle: number; rotation: number; currentRotation: number; roomId: string | null }) => {
    //   const currentFloorPlan = floorPlanRef.current;
    //   if (!currentFloorPlan || !viewerRef.current) return;
    //   let currentFurniture = null;

    //   // Tìm opening để lấy rotation hiện tại
    //   if (payload.roomId) {
    //     // Tìm trong room
    //     const room = currentFloorPlan.getRoomById(payload.roomId);
    //     if (room) {
    //       if (payload.type === 'door') {
    //         currentFurniture = room.doors.find(d => d.id === payload.id) ||
    //                       room.windows.find(w => w.id === payload.id) ||
    //                       room.openings.find(o => o.id === payload.id);
    //       }
    //     }
    //   } else {
    //     // Tìm trong standalone openings
    //     if (payload.type === 'door') {
    //       currentFurniture = currentFloorPlan.openings.find(o => o.id === payload.id);
    //     }else if (payload.type === 'stair') {
    //       currentFurniture = currentFloorPlan.stairs.find(s => s.id === payload.id || s.identifier === payload.id);
    //     }else if (payload.type === 'bim') {
    //       currentFurniture = currentFloorPlan.bims.find(b => b.id === payload.id || b.identifier === payload.id);
    //     }else if (payload.type === 'pillar') {
    //       currentFurniture = currentFloorPlan.pillars.find(p => p.id === payload.id || p.identifier === payload.id);
    //     }else if (payload.type === 'wall') {
    //       currentFurniture = currentFloorPlan.walls.find(w => w.id === payload.id || w.identifier === payload.id);
    //     }
    //     // currentOpening = currentFloorPlan.openings.find(o => o.id === payload.id);
    //   }

    //   if (!currentFurniture) {
    //     console.warn(`Furniture ${payload.id} not found`);
    //     return;
    //   }

    //   // Tính rotation hiện tại từ transform matrix

    //     const currentRotation = Math.atan2(
    //       currentFurniture.transform.elements[8],
    //       currentFurniture.transform.elements[10]
    //     ) * 180 / Math.PI;

    //   // Tính incremental rotation (góc thay đổi)
    //   const incrementalRotation = payload.currentRotation - currentRotation;
    //   // Cập nhật rotation cho opening với incremental rotation
    //   const success = currentFloorPlan.updateFurnitureRotation(
    //     payload.roomId,
    //     payload.id,
    //     payload.type,
    //     incrementalRotation
    //   );

    //   // Cập nhật rotate field trong furniture data (lưu vào rotateAngle để không ghi đè method rotate)
    //   // Note: updateFurnitureRotation đã cập nhật rotateAngle, nhưng cần đảm bảo rotate property cũng được cập nhật
    //   if (currentFurniture && payload.rotation !== undefined) {
    //     // Lưu vào rotateAngle (đã được cập nhật bởi updateFurnitureRotation)
    //     (currentFurniture as any).rotateAngle = payload.rotation;
    //     // Cũng cập nhật rotate property (nếu không phải function) để tương thích
    //     if (typeof (currentFurniture as any).rotate !== 'function') {
    //       (currentFurniture as any).rotate = payload.rotation;
    //     }
    //     console.log(`[ROTATION] Updated rotate field for ${payload.type} ${payload.id}: rotateAngle=${payload.rotation}°, rotate=${(currentFurniture as any).rotate}`);
    //   }

    // };

    // Handle furniture drag events - update position in FloorPlan model
    // Unified handler for all furniture types (stair, door, bim, pillar, wall)
    const handleFurnitureDragged = (payload: {
      id: string;
      x: number;
      y: number;
      door?: FurnitureData;
      roomId?: string | null;
      rotation?: number;
      type?: string;
    }) => {
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      console.log('Furniture drag:', payload.door);
      // First, find the furniture item in furniture list to get its type
      const flattenedData =
        currentFloorPlan.getFlattenedActiveElementsForViewer();
      let furnitureItem = null;
      if (!payload.roomId) {
        furnitureItem = flattenedData.furniture.find(
          (item: any) =>
            item.identifier === payload.id || item.id === payload.id
        );
      }

      if (!furnitureItem) {
        console.warn('Furniture not found in furniture list:', payload.id);
        return;
      }
      // TODO: Tất cả đã được quản lý trong entities, không cần arrays cũ nữa
      // Furniture position updates should be handled through entities
      const furnitureType = furnitureItem.type;
      let found = true; // Assume found since entities handle it

      if (found) {
        // Reload data from updated FloorPlan model and render
        const updatedFlattenedData =
          currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          updatedFlattenedData as Parameters<
            typeof viewerRef.current.loadData
          >[0]
        );

        viewerRef.current.render(true);
      } else {
        console.warn(`Furniture ${payload.id} not found`);
      }
    };

    // Handle furniture resize events - update dimensions in FloorPlan model
    // Similar to handleFurnitureDragged but for width/height/size
    const handleFurnitureResized = (payload: {
      id: string;
      type?: string;
      width?: number;
      height?: number;
      size?: number;
      furnitureData?: any;
    }) => {
      console.log('Furniture resized:', payload);
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;

      // Get furniture type from payload.type or fallback to furnitureData.type
      let furnitureType = payload.type;
      if (!furnitureType && payload.furnitureData) {
        furnitureType = payload.furnitureData.type;
      }

      if (!furnitureType) {
        console.warn('Furniture resized: No type found in payload', payload);
        return;
      }

      // Find and update dimensions in the corresponding FloorPlan model array
      let found = false;
      console.log(furnitureType);
      const category = payload.furnitureData?.category;

      // Categories are stored in different arrays:
      // - equipment, electrical, ventilation_equipment → stairs array
      // - window → openings array (same as door)
      // - structure → walls array (same as wall)
      if (
        furnitureType === 'stair' ||
        category === 'equipment' ||
        category === 'electrical' ||
        category === 'ventilation_equipment'
      ) {
        // TODO: Tất cả đã được quản lý trong entities
        // const stair = currentFloorPlan.stairs.find(...)
        found = true;
      } else if (
        furnitureType === 'door' ||
        furnitureType === 'opening' ||
        category === 'window'
      ) {
        // TODO: Tất cả đã được quản lý trong entities, không cần update openings nữa
        found = true;
        // TODO: Tất cả đã được quản lý trong entities
        // } else if (furnitureType === 'bim') {
        //   const bim = currentFloorPlan.bims.find(...)
        // } else if (furnitureType === 'pillar') {
        //   const pillar = currentFloorPlan.pillars.find(...)
        // } else if (furnitureType === 'wall' || category === 'structure') {
        //   const wall = currentFloorPlan.walls.find(...)
      } else {
        // Xử lý cho các image furniture khác (equipment, electrical, object, ventilation, structure, shape)
        found = true;
        console.log(
          '[PAGE RESIZE] Image furniture resized (equipment/electrical/object/etc):',
          {
            id: payload.id,
            type: furnitureType,
            width: payload.width,
            height: payload.height,
          }
        );
      }

      if (found) {
        // Reload và render lại nếu là stair, door, bim, pillar, wall, hoặc các category khác có trong FloorPlan model
        // Các image furniture khác không cần reload vì chúng không có trong FloorPlan model
        const category = payload.furnitureData?.category;
        if (
          furnitureType === 'stair' ||
          furnitureType === 'door' ||
          furnitureType === 'opening' ||
          furnitureType === 'bim' ||
          furnitureType === 'pillar' ||
          furnitureType === 'wall' ||
          category === 'equipment' ||
          category === 'electrical' ||
          category === 'ventilation_equipment' ||
          category === 'window' ||
          category === 'structure'
        ) {
          console.log(
            '[PAGE RESIZE] Furniture resized - reloading and rendering'
          );
          // Reload data from updated FloorPlan model and render
          const updatedFlattenedData =
            currentFloorPlan.getFlattenedActiveElementsForViewer();

          // Log the door data in flattened furniture array
          const doorInFurniture = updatedFlattenedData.furniture.find(
            (f: any) =>
              (f.id === payload.id || f.identifier === payload.id) &&
              f.type === 'door'
          );
          if (doorInFurniture) {
            console.log('[PAGE RESIZE] Door in flattened furniture array:', {
              id: doorInFurniture.id,
              x: doorInFurniture.x,
              y: doorInFurniture.y,
              width: doorInFurniture.width,
              transform: doorInFurniture.transform
                ? doorInFurniture.transform.slice(12, 15)
                : 'none',
            });
          }

          viewerRef.current.loadData(
            updatedFlattenedData as Parameters<
              typeof viewerRef.current.loadData
            >[0]
          );
          // Use render without drawAll to avoid recreating everything
          // Just update the data and redraw
          viewerRef.current.render(true);

          console.log('[PAGE RESIZE] Render completed');
        }
      } else {
        console.warn(
          `Furniture ${payload.id} not found in ${furnitureType} array`
        );
      }
    };

    // Handle furniture selection (unified for all furniture types)
    // Giống room-selection-changed của room
    const handleFurnitureSelected = (payload: {
      id: string | null;
      type: Category | null;
      data: any | null;
    }) => {
      console.log('Furniture selected:', payload);

      // Clear selection if id is null (when clicking outside)
      if (!payload.id || !payload.type) {
        setSelectedElementId(null);
        setSelectedElementType(null);
        setSelectedRoomId(null);

        // Update viewer's selected element state
        if (viewerRef.current) {
          viewerRef.current.setSelectedElementId(null);
        }
        return;
      }

      setSelectedElementId(payload.id);

      // Update viewer's selected element state
      if (viewerRef.current) {
        viewerRef.current.setSelectedElementId(payload.id);
      }

      // Type cast payload.type to valid elementType

      setSelectedElementType(payload.type);

      // Update old selectedRoomId for backward compatibility
      setSelectedRoomId(null);

      // Hiển thị context menu khi click/select door
      if (payload.type === Category.DOOR && payload.data) {
        let menuX = 0;
        let menuY = 0;

        // Thử lấy vị trí từ element trên canvas
        if (viewerRef.current) {
          const stage = viewerRef.current.getStage();
          if (stage) {
            const element = stage.findOne(`#${payload.id}`);
            if (element) {
              const box = element.getClientRect();
              menuX = box.x + box.width / 2;
              menuY = box.y + box.height / 2;
            } else {
              // Nếu không tìm thấy element, sử dụng vị trí từ data hoặc center của viewport
              const container = document.getElementById('2d-container');
              if (container) {
                const rect = container.getBoundingClientRect();
                menuX = rect.left + rect.width / 2;
                menuY = rect.top + rect.height / 2;
              }
            }
          }
        }

        setElementCtxMenu({
          visible: true,
          x: menuX,
          y: menuY,
          elementId: payload.id,
          elementType: Category.DOOR,
        });
      }
    };

    // [ADD] Variable to track current selected entity payload for unselected event logging
    let currentSelectedEntity: any = null;

    // Handle unified entity-selected event for all entities
    const handleEntitySelected = (payload: {
      entityId: string;
      entityData: NewFormatItem;
      category: Category;
      parentEntity: NewFormatItem | null;
    }) => {
      // Save current payload for unselected event
      currentSelectedEntity = payload;

      console.log('Entity selected:', payload);

      // Map category to element type
      let elementType: Category | null = null;
      switch (payload.category) {
        case Category.ROOM:
          elementType = Category.ROOM;
          setSelectedRoomId(payload.entityId);

          // Log thông tin chu vi khi click vào room (chỉ console.log, không hiển thị alert)
          if (floorPlanRef.current) {
            const roomEntities = floorPlanRef.current.getRoomEntities();
            const roomEntity = roomEntities.find(
              (re) => re.identifier === payload.entityId
            );
            if (roomEntity) {
              // Đảm bảo dữ liệu chu vi đã được tính toán
              if (!roomEntity.floorPerimeter || !roomEntity.wallPerimeter) {
                roomEntity.updateCalculatedData();
              }

              // Chỉ log ra console, không hiển thị alert
              // floorPerimeter và wallPerimeter giống nhau, chỉ hiển thị Perimeter
              console.log('[ROOM SELECTED] Thông tin chu vi:', {
                roomId: payload.entityId,
                roomName: roomEntity.name,
                Perimeter: roomEntity.wallPerimeter.toFixed(2) + 'm',
              });

              // Emit/log thông tin segments nếu có edgeLengths
              if (roomEntity.edgeLengths && roomEntity.edgeLengths.length > 0) {
                const segments = roomEntity.edgeLengths.map((edge) => ({
                  startPoint: { x: edge.polygon1.x, y: edge.polygon1.y },
                  endPoint: { x: edge.polygon2.x, y: edge.polygon2.y },
                  length: edge.length,
                }));
                const totalSegmentsLength = segments.reduce(
                  (sum, seg) => sum + seg.length,
                  0
                );

                console.log('[ROOM SELECTED] Thông tin segments:', {
                  roomId: payload.entityId,
                  roomName: roomEntity.name,
                  segmentsCount: segments.length,
                  totalSegmentsLength: totalSegmentsLength.toFixed(2) + 'm',
                  segments: segments.map((seg) => ({
                    startPoint: seg.startPoint,
                    endPoint: seg.endPoint,
                    length: seg.length,
                  })),
                });

                // Emit event room-segments-changed để handler có thể xử lý
                eventBus.emit('room-segments-changed', {
                  roomId: payload.entityId,
                  roomName: roomEntity.name,
                  segments: segments,
                  area: roomEntity.areaSquareMeters,
                  perimeter: roomEntity.floorPerimeter,
                });
              }
            }
          }
          break;
        default:
          elementType = null;
      }

      setSelectedElementId(payload.entityId);
      setSelectedElementType(payload.category);

      // Only set selectedRoomId for room, otherwise clear it
      if (payload.category !== Category.ROOM) {
        setSelectedRoomId(null);
      }
    };

    // [ADD] Handle entity unselected event
    const handleEntityUnselected = (payload: { entityId: string | null }) => {
      // Log previous selected entity payload if exists
      setSelectedElementId(null);
      setSelectedElementType(null);
      setSelectedRoomId(null);
      setElementCtxMenu((prev) => ({ ...prev, visible: false }));

      if (viewerRef.current) {
        viewerRef.current.setSelectedElementId(null);
      }
      if (currentSelectedEntity) {
        console.log(
          'Entity Unselected (Previous Payload):',
          currentSelectedEntity
        );
        // Reset current tracker
        currentSelectedEntity = null;
      } else {
        console.log(
          'Entity Unselected (No previous payload tracked):',
          payload
        );
      }
    };

    const handleEntityDoubleClick = (payload: {
      entityId: string;
      entityData: NewFormatItem;
      category: Category;
      parentEntity: NewFormatItem | null;
    }) => {
      console.log('Entity Double Click:', payload);
      // // Map category to element type
      // let elementType: string | null = null;
      // switch (payload.category) {
      //   case Category.ROOM:
      //     elementType = 'room';
      //     setSelectedRoomId(payload.entityId);

      //     // Log thông tin chu vi khi click vào room (chỉ console.log, không hiển thị alert)
      //     if (floorPlanRef.current) {
      //       const roomEntities = floorPlanRef.current.getRoomEntities();
      //       const roomEntity = roomEntities.find((re) => re.identifier === payload.entityId);
      //       if (roomEntity) {
      //         // Đảm bảo dữ liệu chu vi đã được tính toán
      //         if (!roomEntity.floorPerimeter || !roomEntity.wallPerimeter) {
      //           roomEntity.updateCalculatedData();
      //         }

      //         // Chỉ log ra console, không hiển thị alert
      //         // floorPerimeter và wallPerimeter giống nhau, chỉ hiển thị Perimeter
      //         console.log('[ROOM SELECTED] Thông tin chu vi:', {
      //           roomId: payload.entityId,
      //           roomName: roomEntity.name,
      //           Perimeter: roomEntity.wallPerimeter.toFixed(2) + 'm'
      //         });

      //         // Emit/log thông tin segments nếu có edgeLengths
      //         if (roomEntity.edgeLengths && roomEntity.edgeLengths.length > 0) {
      //           const segments = roomEntity.edgeLengths.map(edge => ({
      //             startPoint: { x: edge.polygon1.x, y: edge.polygon1.y },
      //             endPoint: { x: edge.polygon2.x, y: edge.polygon2.y },
      //             length: edge.length
      //           }));
      //           const totalSegmentsLength = segments.reduce((sum, seg) => sum + seg.length, 0);

      //           console.log('[ROOM SELECTED] Thông tin segments:', {
      //             roomId: payload.entityId,
      //             roomName: roomEntity.name,
      //             segmentsCount: segments.length,
      //             totalSegmentsLength: totalSegmentsLength.toFixed(2) + 'm',
      //             segments: segments.map(seg => ({
      //               startPoint: seg.startPoint,
      //               endPoint: seg.endPoint,
      //               length: seg.length.toFixed(2) + 'm'
      //             }))
      //           });

      //           // Emit event room-segments-changed để handler có thể xử lý
      //           eventBus.emit('room-segments-changed', {
      //             roomId: payload.entityId,
      //             roomName: roomEntity.name,
      //             segments: segments
      //           });
      //         }
      //       }
      //     }
      //     break;
      //   case Category.FITTING:
      //   case Category.DOOR:
      //   case Category.OPENING:
      //     elementType = 'door';
      //     // Hiển thị context menu khi click/select door
      //     if (viewerRef.current) {
      //       const stage = viewerRef.current.getStage();
      //       if (stage) {
      //         const element = stage.findOne(`#${payload.entityId}`);
      //         let menuX = 0;
      //         let menuY = 0;

      //         if (element) {
      //           const box = element.getClientRect();
      //           menuX = box.x + box.width / 2;
      //           menuY = box.y + box.height / 2;
      //         } else {
      //           // Nếu không tìm thấy element, sử dụng center của viewport
      //           const container = document.getElementById('2d-container');
      //           if (container) {
      //             const rect = container.getBoundingClientRect();
      //             menuX = rect.left + rect.width / 2;
      //             menuY = rect.top + rect.height / 2;
      //           }
      //         }

      //         setDoorCtxMenu({
      //           visible: true,
      //           x: menuX,
      //           y: menuY,
      //           doorId: payload.entityId
      //         });
      //       }
      //     }
      //     break;
      //   case Category.WINDOW:
      //     elementType = 'window';
      //     break;
      //   case Category.STAIR:
      //     elementType = 'stair';
      //     break;
      //   case Category.OBJECT:
      //     elementType = 'object';
      //     break;
      //   case Category.EQUIPMENT:
      //     elementType = 'equipment';
      //     break;
      //   case Category.ELECTRICAL:
      //     elementType = 'electrical';
      //     break;
      //   case Category.VENTILATION_EQUIPMENT:
      //     elementType = 'ventilation_equipment';
      //     break;
      //   case Category.SHAPE:
      //     elementType = 'shape';
      //     break;
      //   case Category.STRUCTURE:
      //     elementType = 'structure';
      //     break;
      //   default:
      //     elementType = null;
      // }

      // setSelectedElementId(payload.entityId);
      // setSelectedElementType(elementType);

      // // Only set selectedRoomId for room, otherwise clear it
      // if (payload.category !== Category.ROOM) {
      //   setSelectedRoomId(null);
      // }
    };

    // Listen for selection changes
    type SelectionChangedPayload = {
      elementId: string | null;
      elementType: Category | null;
    };
    const handleSelectionChanged = (payload: SelectionChangedPayload) => {
      console.log('Selection changed:', payload);
      setSelectedElementId(payload.elementId);
      setSelectedElementType(payload.elementType);

      // Update old selectedRoomId for backward compatibility
      if (payload.elementType === 'room') {
        setSelectedRoomId(payload.elementId);
      } else {
        setSelectedRoomId(null);
      }
    };

    // [ADD] Show room context menu on right-click
    const handleRoomContextMenu = (payload: {
      roomId: string;
      top: number;
      left: number;
      roomData: NewFormatItem;
    }) => {
      const roomEntities = floorPlanRef.current.getRoomEntities();
      const roomEntity = roomEntities.find(
        (re) => re.identifier === payload.roomId
      );
      if (roomEntity) {
        // Tạo object giả để log thông tin
        console.log('[ROOM] Room context menu (RoomEntity):', {
          roomId: payload.roomId,
          roomName: roomEntity.name,
          center: roomEntity.center,
          backgroundColor: roomEntity.backgroundColor,
          displayPolygonPoints: roomEntity.polygon?.length,
          floors: 1, // RoomEntity có polygon, coi như có 1 floor
        });
      } else {
        console.log('[ROOM] Room context menu:', {
          roomId: payload.roomId,
          roomName: undefined,
          center: undefined,
          displayPolygonPoints: undefined,
          floors: undefined,
        });
      }

      setSelectedRoomId(payload.roomId);

      // Lấy danh sách selected rooms for merge từ viewer (luôn lấy mới nhất)
      let selectedRooms: string[] = [];
      if (viewerRef.current) {
        selectedRooms = viewerRef.current.getSelectedRoomsForMerge();
        console.log(
          '[ROOM] Context menu - Selected rooms for merge:',
          selectedRooms
        );
        setSelectedRoomsForMerge(selectedRooms);
      }

      setRoomCtxMenu({
        visible: true,
        x: payload.left,
        y: payload.top,
        roomId: payload.roomId,
      });
    };

    // Listen for rooms-color-changed event để cập nhật selectedRoomsForMerge
    const handleRoomsColorChanged = (payload: {
      roomIds: string[];
      color: string;
      timestamp: number;
    }) => {
      setSelectedRoomsForMerge(payload.roomIds);
    };

    // [ADD] Global click to hide context menu
    const handleGlobalClick = () => {
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      setElementCtxMenu((s) => ({ ...s, visible: false }));
      setShapeCtxMenu((s) => ({ ...s, visible: false }));
      setRoofCtxMenu((s) => ({ ...s, visible: false }));
    };

    const handleRoomNameChanged = (payload: {
      roomId: string;
      roomName: string;
    }) => {
      if (viewerRef.current) {
        viewerRef.current.handlerChangeRoomName(
          payload.roomId,
          payload.roomName
        );
      }
    };

    // Handler for floorplan info (merged adjacent rooms)
    const handleFloorPlanInfo = (payload: {
      type: string;
      clusters: Array<{
        roomCount: number;
        roomIds: string[];
        area: string;
        perimeter: string;
        polygonPoints: number;
      }>;
      totalClusters: number;
    }) => {
      try {
        // Lấy thông tin chi tiết của từng phòng trong các cụm
        const roomHandler = RoomHandler.getInstance();
        if (!roomHandler) {
          console.warn('[Page2D] RoomHandler instance not available');
          return;
        }

        const clustersWithRoomDetails = payload.clusters.map(
          (cluster, index) => {
            const roomsInfo = cluster.roomIds.map((roomId) => {
              const room = roomHandler.getEntity(roomId);
              if (room) {
                return {
                  roomId: room.identifier,
                  roomName: room.name,
                  area: room.areaSquareMeters?.toFixed(2),
                  perimeter: room.floorPerimeter?.toFixed(2),
                  center: room.center,
                  polygon: room.polygon,
                  backgroundColor: room.backgroundColor,
                  wallColor: room.wallColor,
                };
              }
              return { roomId };
            });

            return {
              floorplanIndex: index + 1,
              roomCount: cluster.roomCount,
              mergedArea: cluster.area,
              mergedPerimeter: cluster.perimeter,
              mergedPolygonPoints: cluster.polygonPoints,
              floorplanPolygon:
                roomHandler.getMergedPolygonfloorplanId(cluster.roomIds) || [],
              rooms: roomsInfo,
            };
          }
        );

        console.log('[Page2D] [ONCHANGE] floorplan-info', {
          type: payload.type,
          totalClusters: payload.totalClusters,
          clusters: clustersWithRoomDetails,
        });
      } catch (error) {
        console.error('[Page2D] Error in handleFloorPlanInfo:', error);
      }
    };
    const handleWallEditDeactivated = () => {
      setWallEditMode(EditMode.OFF);
      wallEditModeRef.current = EditMode.OFF;
    };

    eventBus.on('floorplan-info', handleFloorPlanInfo);
    eventBus.on('grid-module-changed', handleGridModuleChanged);
    eventBus.on(
      'merge-selected-rooms-requested',
      handleMergeSelectedRoomsRequested
    );
    eventBus.on('room-selection-changed', handleRoomSelected);
    eventBus.on('room-deleted', handleRoomDeleted);
    eventBus.on('room-removed', handleRoomRemoved);
    eventBus.on('room-name-changed', handleRoomNameChanged);
    eventBus.on('facility-deleted', handleFacilityDeleted);
    eventBus.on('facility-removed', handleFacilityRemoved);
    eventBus.on('room-duplicated', handleRoomDuplicated);
    eventBus.on('room-merge-failed', handleRoomMergeFailed);
    // Register handler gộp cho tất cả room merge cases
    eventBus.on('room-merged', handleRoomMerged);
    eventBus.on('room-order-changed', handleRoomOrderChanged);
    eventBus.on('rooms-dragged', handleRoomsDragged);
    eventBus.on('room-dragged', handleRoomDragged);
    eventBus.on('room-resized', handleRoomResized);
    eventBus.on('zoom-changed', handleZoomChanged);
    eventBus.on('wall-clicked', handleWallClicked);
    eventBus.on('room-created', handleRoomCreated);
    eventBus.on('wall-edit-deactivated', handleWallEditDeactivated);

    // Listen for room segments changed (chu vi sàn và chu vi tường)
    // Handler cho chu vi phòng (wallPerimeter) + room segment wall
    const handleRoomWallPerimeterChanged = (payload: {
      roomId: string;
      roomName: string;
      segments: Array<{
        startPoint: { x: number; y: number };
        endPoint: { x: number; y: number };
        length: number;
      }>;
      wallPerimeter: number;
    }) => {
      // Tính tổng độ dài các segment
      const totalSegmentsLength = payload.segments.reduce(
        (sum, seg) => sum + seg.length,
        0
      );

      // Lấy thông tin room từ viewer
      let roomInfo: any = {
        roomId: payload.roomId,
        roomName: payload.roomName,
        segmentsCount: payload.segments.length,
        totalSegmentsLength: totalSegmentsLength.toFixed(2),
        wallPerimeter: payload.wallPerimeter.toFixed(2),
        segments: payload.segments.map((seg) => ({
          startPoint: seg.startPoint,
          endPoint: seg.endPoint,
          length: seg.length.toFixed(2),
        })),
      };

      // Lấy RoomHandler instance trực tiếp
      const roomHandler = RoomHandler.getInstance();
      if (roomHandler) {
        const roomEntity = roomHandler.getEntity(payload.roomId);
        if (roomEntity) {
          roomInfo.polygon = roomEntity.polygon;
          roomInfo.walls = roomEntity.wallEntities.map((wall) => ({
            id: wall.identifier,
            startPoint: wall.startPoint,
            endPoint: wall.endPoint,
            length: wall.length?.toFixed(2),
          }));
          roomInfo.area = roomEntity.areaSquareMeters?.toFixed(2);
          roomInfo.perimeter = roomEntity.floorPerimeter?.toFixed(2);
        }
      }

      console.log('[Page2D] [ONCHANGE] room-wall-perimeter-changed', roomInfo);
    };

    // Handler cho chu vi floor (perimeter)
    const handleRoomFloorPerimeterChanged = (payload: {
      roomId: string;
      roomName: string;
      perimeter: number;
    }) => {
      // Lấy thông tin room từ viewer
      let roomInfo: any = {
        roomId: payload.roomId,
        roomName: payload.roomName,
        perimeter: payload.perimeter.toFixed(2),
      };

      // Lấy RoomHandler instance trực tiếp
      const roomHandler = RoomHandler.getInstance();
      if (roomHandler) {
        const roomEntity = roomHandler.getEntity(payload.roomId);
        if (roomEntity) {
          roomInfo.polygon = roomEntity.polygon;
          roomInfo.walls = roomEntity.wallEntities.map((wall) => ({
            id: wall.identifier,
            startPoint: wall.startPoint,
            endPoint: wall.endPoint,
            length: wall.length?.toFixed(2),
          }));
          roomInfo.area = roomEntity.areaSquareMeters?.toFixed(2);
          roomInfo.wallPerimeter = roomEntity.wallPerimeter?.toFixed(2);
        }
      }

      console.log('[Page2D] [ONCHANGE] room-floor-perimeter-changed', roomInfo);
    };
    eventBus.on('room-wall-perimeter-changed', handleRoomWallPerimeterChanged);
    eventBus.on(
      'room-floor-perimeter-changed',
      handleRoomFloorPerimeterChanged
    );

    // Handler cho room-segments-changed (nếu có event này được emit)
    const handleRoomSegmentsChanged = (payload: {
      roomId: string;
      roomName: string;
      segments: Array<{
        startPoint: { x: number; y: number };
        endPoint: { x: number; y: number };
        length: number;
      }>;
      area?: number;
      perimeter?: number;
    }) => {
      // Tính tổng độ dài các segment
      const totalSegmentsLength = payload.segments.reduce(
        (sum, seg) => sum + seg.length,
        0
      );

      // Lấy thông tin room từ viewer
      let roomInfo: any = {
        roomId: payload.roomId,
        roomName: payload.roomName,
        segmentsCount: payload.segments.length,
        totalSegmentsLength: totalSegmentsLength.toFixed(2),
        segments: payload.segments.map((seg) => ({
          startPoint: seg.startPoint,
          endPoint: seg.endPoint,
          length: seg.length.toFixed(2),
        })),
      };

      // Lấy RoomHandler instance trực tiếp
      const roomHandler = RoomHandler.getInstance();
      if (roomHandler) {
        const roomEntity = roomHandler.getEntity(payload.roomId);
        if (roomEntity) {
          roomInfo.polygon = roomEntity.polygon;
          roomInfo.walls = roomEntity.wallEntities.map((wall) => ({
            id: wall.identifier,
            startPoint: wall.startPoint,
            endPoint: wall.endPoint,
            length: wall.length?.toFixed(2),
          }));
          roomInfo.area = roomEntity.areaSquareMeters?.toFixed(2);
          roomInfo.perimeter = roomEntity.floorPerimeter?.toFixed(2);
          roomInfo.wallPerimeter = roomEntity.wallPerimeter?.toFixed(2);
          // Thêm annotationData với diện tích và chu vi
          const roomJson = convertEntityToJson(roomEntity);
          if (roomJson) {
            roomInfo.annotationData = roomJson.annotation;
          }
        }
      }

      console.log('[Page2D] [ONCHANGE] room-segments-changed', roomInfo);
    };
    eventBus.on('room-segments-changed', handleRoomSegmentsChanged);

    eventBus.on('structure-created', handleStructureCreated); //TODO
    // eventBus.on('facility-created', handleFacilityCreated);
    // eventBus.on('furniture-created', handleFurnitureCreated);
    eventBus.on('facility-data-changed', handleFacilityDataChanged);
    eventBus.on('furniture-dragged', handleFurnitureDragged); //TODO
    eventBus.on('furniture-resized', handleFurnitureResized); //TODO
    eventBus.on('furniture-selected', handleFurnitureSelected); //TODO
    eventBus.on('selection-changed', handleSelectionChanged);
    // Listen for unified entity-selected event (with entityData converted to JSON)
    eventBus.on('entity-selected', handleEntitySelected);
    eventBus.on('entity-deselected', handleEntityUnselected);
    eventBus.on('entity-double-clicked', handleEntityDoubleClick);
    // ✅ Listen for entity container detection (khi vẽ mới hoặc move facility)
    const handleEntityContainerDetected = (payload: {
      id: string;
      category: Category;
      entityName: string;
      position: { x: number; y: number };
      container?: {
        identifier: string;
        id: string;
        name: string;
        category: Category;
        wallColor?: string;
        backgroundColor?: string;
        status?: string;
        story?: string;
        areaSquareMeters?: number;
        center?: { x: number; y: number };
        polygon?: { x: number; y: number }[];
        [key: string]: any;
      };
    }) => {
      console.log('[📦 CONTAINER DETECTED] Entity container detected:', {
        entityId: payload.id,
        entityName: payload.entityName,
        entityCategory: payload.category,
        entityPosition: payload.position,
        container: payload.container
          ? {
            roomId: payload.container.identifier,
            roomName: payload.container.name,
            roomArea: payload.container.areaSquareMeters,
          }
          : null,
      });

      // TODO: Xử lý logic khi detect được container
      // Ví dụ: Update parentIdentifier trong database, update UI, etc.
    };

    eventBus.on('entity-container-detected', handleEntityContainerDetected);
    eventBus.on('room-context-menu', handleRoomContextMenu);
    eventBus.on('rooms-color-changed', handleRoomsColorChanged);

    // Handle clear-all-other-selections event to clear selections from other handlers
    const handleClearAllOtherSelections = (payload: {
      handlerId: string;
      excludeHandler: string;
    }) => {
      const excludeHandlerName = payload.excludeHandler;

      // Clear selection of all handlers except the one that triggered the event
      const handlers = [
        RoomHandler.getInstance(),
        FittingHandler.getInstance(),
        ObjectHandler.getInstance(),
        EquipmentHandler.getInstance(),
        StairHandler.getInstance(),
        ElectricalHandler.getInstance(),
        VentilationEquipmentHandler.getInstance(),
        ShapeHandler.getInstance(),
      ];

      handlers.forEach((handler) => {
        if (handler && handler.constructor.name !== excludeHandlerName) {
          handler.clearSelection();
        }
      });
    };

    eventBus.on('clear-all-other-selections', handleClearAllOtherSelections);
    // Add 09/11/2025
    //eventBus.on('furniture-rotated', handleFurnitureRotated);
    // End of Add 09/11/2025
    // Add by Long
    eventBus.on('shape-created', handleShapeCreated);
    eventBus.on('shape-selection-changed', handleShapeSelectionChanged);
    // End add
    // [ADD] Show door context menu on right-click
    const handleDoorContextMenu = (payload: {
      openingId: string;
      openingData: unknown;
      top: number;
      left: number;
    }) => {
      // Log door info to console for debugging/requested output
      console.log('[DOOR] Door context menu:', {
        doorId: payload.openingId,
        data: payload.openingData,
      });

      setSelectedElementId(payload.openingId);
      setSelectedElementType(Category.DOOR);
      setElementCtxMenu({
        visible: true,
        x: payload.left,
        y: payload.top,
        elementId: payload.openingId,
        elementType: Category.DOOR,
      });
    };
    eventBus.on('opening-context-menu', handleDoorContextMenu);

    // [ADD] Unified element context menu handler
    // Gom tất cả các context menu handlers thành một handler duy nhất
    type ContextMenuPayload = {
      // Common fields
      top: number;
      left: number;
      // Optional ID fields - use the one that exists
      fittingId?: string;
      fittingData?: unknown;
      windowId?: string;
      windowData?: unknown;
      stairId?: string;
      stairData?: unknown;
      equipmentId?: string;
      equipmentData?: unknown;
      ventilationEquipmentId?: string;
      ventilationEquipmentData?: unknown;
      electricalId?: string;
      electricalData?: unknown;
      roomEntity?: unknown;
      // For furniture-context-menu
      id?: string;
      type?: string;
      furnitureData?: unknown;
    };

    const showElementContextMenu = (
      elementId: string,
      elementType: ElementCtxMenuType,
      x: number,
      y: number
    ) => {
      console.log(`[CONTEXT MENU] Showing menu for ${elementType}:`, elementId);
      setSelectedElementId(elementId);
      setSelectedElementType(elementType);
      setElementCtxMenu({ visible: true, x, y, elementId, elementType });
    };

    // Fitting (door/window)
    const handleFittingContextMenu = (payload: ContextMenuPayload) => {
      const fittingData = payload.fittingData as any;
      const category = fittingData?.category || 'fitting';
      const isWindow = category === 'window' || category === Category.WINDOW;
      const elementType: ElementCtxMenuType = isWindow
        ? Category.WINDOW
        : Category.DOOR;
      if (payload.fittingId) {
        showElementContextMenu(
          payload.fittingId,
          elementType,
          payload.left,
          payload.top
        );
      }
    };
    eventBus.on('fitting-context-menu', handleFittingContextMenu);

    // Window
    const handleWindowContextMenu = (payload: ContextMenuPayload) => {
      if (payload.windowId) {
        showElementContextMenu(
          payload.windowId,
          Category.WINDOW,
          payload.left,
          payload.top
        );
      }
    };
    eventBus.on('window-context-menu', handleWindowContextMenu);

    // Stair
    const handleStairContextMenu = (payload: ContextMenuPayload) => {
      if (payload.stairId) {
        showElementContextMenu(
          payload.stairId,
          Category.STAIR,
          payload.left,
          payload.top
        );
      }
    };
    eventBus.on('stair-context-menu', handleStairContextMenu);

    // Furniture (bim, pillar, wall from old system)
    const handleFurnitureContextMenu = (payload: ContextMenuPayload) => {
      const validTypes = [
        'bim',
        'pillar',
        'wall',
        'equipment',
        'ventilation_equipment',
      ];
      if (payload.id && payload.type && validTypes.includes(payload.type)) {
        showElementContextMenu(
          payload.id,
          payload.type as ElementCtxMenuType,
          payload.left,
          payload.top
        );
      }
    };
    eventBus.on('furniture-context-menu', handleFurnitureContextMenu);

    // Equipment (from EquipmentHandler)
    const handleEquipmentContextMenuDirect = (payload: ContextMenuPayload) => {
      if (payload.equipmentId) {
        showElementContextMenu(
          payload.equipmentId,
          Category.EQUIPMENT,
          payload.left,
          payload.top
        );
      }
    };
    eventBus.on('equipment-context-menu', handleEquipmentContextMenuDirect);

    // Ventilation Equipment
    const handleVentilationEquipmentContextMenu = (
      payload: ContextMenuPayload
    ) => {
      if (payload.ventilationEquipmentId) {
        showElementContextMenu(
          payload.ventilationEquipmentId,
          Category.VENTILATION_EQUIPMENT,
          payload.left,
          payload.top
        );
      }
    };
    eventBus.on(
      'ventilation-equipment-context-menu',
      handleVentilationEquipmentContextMenu
    );

    // Electrical
    const handleElectricalContextMenu = (payload: ContextMenuPayload) => {
      if (payload.electricalId) {
        showElementContextMenu(
          payload.electricalId,
          Category.ELECTRICAL,
          payload.left,
          payload.top
        );
      }
    };
    eventBus.on('electrical-context-menu', handleElectricalContextMenu);

    // [ADD] (lý do thay đổi: xử lý duplicate equipment - BIM/Pillar/Wall)
    // Chức năng: thêm equipment đã duplicate vào FloorPlan model
    // Lý do: đảm bảo equipment duplicate được lưu vào model để có thể render và quản lý
    const handleEquipmentDuplicated = (payload: {
      equipmentId: string;
      equipmentType: string;
      clonedEquipment: any;
    }) => {
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !payload.clonedEquipment) return;

      // TODO: Tất cả đã được quản lý trong entities, không cần các methods cũ nữa
      // if (payload.equipmentType === 'bim') {
      //   currentFloorPlan.addBim(payload.clonedEquipment);
      // } else if (payload.equipmentType === 'pillar') {
      //   currentFloorPlan.addPillar(payload.clonedEquipment);
      // } else if (payload.equipmentType === 'wall') {
      //   currentFloorPlan.addStandaloneWall(payload.clonedEquipment);
      // }

      // Reload and render
      if (viewerRef.current) {
        const flattenedData =
          currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);
      }
    };
    eventBus.on('equipment-duplicated', handleEquipmentDuplicated); //TODO

    // [ADD] (lý do thay đổi: xử lý duplicate stair)
    // Chức năng: thêm stair đã duplicate vào FloorPlan model
    // Lý do: đảm bảo stair duplicate được lưu vào model để có thể render và quản lý
    const handleStairDuplicated = (payload: {
      stairId: string;
      clonedStair: any;
    }) => {
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !payload.clonedStair) return;

      // TODO: Tất cả đã được quản lý trong entities, không cần addStair nữa
      // currentFloorPlan.addStair(payload.clonedStair);

      // Reload and render
      if (viewerRef.current) {
        const flattenedData =
          currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);
      }
    };
    eventBus.on('stair-duplicated', handleStairDuplicated); //TODO

    // Handler cho stair-rotated event - chỉ cập nhật entity hiện có, không tạo mới
    const handleStairRotated = (payload: {
      id: string;
      stairId: string;
      angle: number;
      rotation: number;
      currentRotation: number;
      roomId: string | null;
      stair: any;
    }) => {
      console.log('[STAIR] Stair rotated:', {
        stairId: payload.stairId,
        angle: payload.angle,
        rotation: payload.rotation,
        currentRotation: payload.currentRotation,
        roomId: payload.roomId,
        stairData: payload.stair,
      });

      // Entity đã được cập nhật trong RotationHelper.handleRotationDragEnd
      // Không cần tạo mới, chỉ log để tracking
      // RotationHelper đã update rotation của entity hiện có thông qua furniture-rotated event
    };
    eventBus.on('stair-rotated', handleStairRotated);

    // [ADD] Handler cho stair-created event - tương tự handleWallClicked
    const handleStairCreated = (payload: {
      stair: any;
      stairType: any;
      width: number;
      height: number;
    }) => {
      console.log('[STAIR] Stair created:', payload);
      setAllHandlersSelection(true);

      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;

      // Log thông tin stair được tạo
      console.log('[STAIR] Stair created details:', {
        stairId: payload.stair?.identifier || payload.stair?.id,
        stairName: payload.stair?.name,
        stairType: payload.stairType,
        width: payload.width,
        height: payload.height,
        stairData: payload.stair,
      });

      // Reload và render lại để hiển thị stair mới
      // Stair đã được xử lý trong FloorPlanViewer thông qua unified flow
      // Chỉ cần reload và render lại
      const flattenedData =
        currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);

      console.log('[STAIR] Stair created and viewer updated');
    };
    eventBus.on('stair-created', handleStairCreated);

    // [ADD] Handler cho stair-moved event
    // Handler cho stair-moved event - chỉ cập nhật entity hiện có, không tạo mới
    const handleStairMoved = (payload: {
      id: string;
      x: number;
      y: number;
      rotation: number;
      stair: any;
      roomId: string | null;
      roomEntity: any | null;
    }) => {
      console.log('[STAIR] Stair moved:', {
        stairId: payload.id,
        newPosition: { x: payload.x, y: payload.y },
        rotation: payload.rotation,
        roomId: payload.roomId,
        stairData: payload.stair,
      });

      // Entity đã được cập nhật trong StairHandler.handleDragEnd
      // Không cần tạo mới, chỉ log để tracking
      // StairHandler đã update transform và rotation của entity hiện có
    };
    eventBus.on('stair-moved', handleStairMoved);

    // Handler cho stair-resized event - chỉ cập nhật entity hiện có, không tạo mới
    const handleStairResized = (payload: {
      id: string;
      stair: any;
      roomEntity: any | null;
    }) => {
      console.log('[STAIR] Stair resized:', {
        stairId: payload.id,
        stairData: payload.stair,
        roomEntity: payload.roomEntity,
      });

      // Entity đã được cập nhật trong FacilityHandler.handleTransformEnd
      // Không cần tạo mới, chỉ log để tracking
      // FacilityHandler đã update width và height của entity hiện có
    };
    eventBus.on('stair-resized', handleStairResized);

    // [ADD] Handler cho window-moved event
    const handleWindowMoved = (payload: {
      id: string;
      x: number;
      y: number;
      rotation: number;
      window: any;
      roomId: string | null;
      roomEntity: any | null;
    }) => {
      console.log('[WINDOW] Window moved:', {
        windowId: payload.id,
        newPosition: { x: payload.x, y: payload.y },
        rotation: payload.rotation,
        roomId: payload.roomId,
        windowData: payload.window,
      });
    };
    eventBus.on('window-moved', handleWindowMoved);

    // [ADD] Handler cho window-resized event
    const handleWindowResized = (payload: {
      id: string;
      window: WindowEntity;
      roomEntity: RoomEntity | null;
    }) => {
      console.log('[WINDOW] Window resized:', {
        windowId: payload.id,
        windowData: payload.window,
        roomEntity: payload.roomEntity,
      });
    };
    eventBus.on('window-resized', handleWindowResized);

    // [ADD] Handler cho fitting-moved event (door/opening)
    const handleFittingMoved = (payload: {
      id: string;
      x: number;
      y: number;
      rotation: number;
      fitting: FittingEntity;
      roomId: string | null;
      roomEntity: RoomEntity | null;
    }) => {
      console.log('[FITTING/DOOR] Fitting moved:', {
        fittingId: payload.id,
        newPosition: { x: payload.x, y: payload.y },
        rotation: payload.rotation,
        roomId: payload.roomId,
        fittingData: payload.fitting,
      });
    };
    eventBus.on('fitting-moved', handleFittingMoved);

    // [ADD] Handler cho fitting-resized event (door/opening)
    const handleFittingResized = (payload: {
      id: string;
      fitting: FittingEntity;
      roomEntity: RoomEntity | null;
    }) => {
      console.log('[FITTING/DOOR] Fitting resized:', {
        fittingId: payload.id,
        fittingData: payload.fitting,
        roomEntity: payload.roomEntity,
      });
    };
    eventBus.on('fitting-resized', handleFittingResized);

    // [ADD] (lý do thay đổi: xử lý duplicate opening/door)
    // Chức năng: thêm opening/door đã duplicate vào FloorPlan model
    // Lý do: đảm bảo opening duplicate được lưu vào model để có thể render và quản lý
    // Reload và render lại ngay giống như equipment và stair để đảm bảo door duplicate không bị mất

    const handleOpeningDuplicated = (payload: {
      openingId: string;
      clonedOpening: any;
    }) => {
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !payload.clonedOpening) return;

      // TODO: Tất cả đã được quản lý trong entities, không cần addOpening nữa
      // currentFloorPlan.addOpening(payload.clonedOpening);

      console.log('[DOOR] Duplicated door saved to FloorPlan model:', {
        newId: payload.openingId,
        doorType: payload.clonedOpening.doorType,
        hasDoorType: !!payload.clonedOpening.doorType,
        // totalOpenings: currentFloorPlan.openings.length // TODO: Lấy từ entities
      });

      // Reload and render - giống như equipment và stair
      // Đảm bảo door duplicate được load từ FloorPlan model và không bị mất
      if (viewerRef.current) {
        const flattenedData =
          currentFloorPlan.getFlattenedActiveElementsForViewer();
        const doorCount = flattenedData.furniture.filter(
          (f: any) => f.type === 'door'
        ).length;
        console.log(
          '[DOOR] After reload, furniture list has',
          doorCount,
          'doors'
        );

        viewerRef.current.loadData(
          flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);
      }
    };
    eventBus.on('opening-duplicated', handleOpeningDuplicated); //TODO
    window.addEventListener('click', handleGlobalClick);

    return () => {
      eventBus.off('grid-module-changed', handleGridModuleChanged);
      eventBus.off(
        'merge-selected-rooms-requested',
        handleMergeSelectedRoomsRequested
      );
      eventBus.off('room-selection-changed', handleRoomSelected);
      eventBus.off('room-name-changed', handleRoomNameChanged);
      eventBus.off('room-deleted', handleRoomDeleted);
      eventBus.off('room-duplicated', handleRoomDuplicated);
      eventBus.off('room-merge-failed', handleRoomMergeFailed);
      eventBus.off('room-order-changed', handleRoomOrderChanged);
      eventBus.off('rooms-dragged', handleRoomsDragged);
      eventBus.off('room-resized', handleRoomResized);
      eventBus.off('zoom-changed', handleZoomChanged);
      eventBus.off('wall-clicked', handleWallClicked);
      eventBus.off('room-created', handleRoomCreated);
      eventBus.off('structure-created', handleStructureCreated);
      // eventBus.off('facility-created', handleFacilityCreated);
      // eventBus.off('furniture-created', handleFurnitureCreated);
      eventBus.off('furniture-dragged', handleFurnitureDragged);
      eventBus.off('furniture-resized', handleFurnitureResized);
      eventBus.off('furniture-selected', handleFurnitureSelected);
      eventBus.off('selection-changed', handleSelectionChanged);
      // Remove listener for unified entity-selected event
      eventBus.off('entity-selected', handleEntitySelected);
      eventBus.off('entity-deselected', handleEntityUnselected);
      eventBus.off('entity-double-click', handleEntityDoubleClick);
      eventBus.off('entity-container-detected', handleEntityContainerDetected);
      eventBus.off('room-context-menu', handleRoomContextMenu);
      eventBus.off('rooms-color-changed', handleRoomsColorChanged);
      eventBus.off('clear-all-other-selections', handleClearAllOtherSelections);
      eventBus.off('opening-context-menu', handleDoorContextMenu);
      eventBus.off('fitting-context-menu', handleFittingContextMenu);
      eventBus.off('window-context-menu', handleWindowContextMenu);
      eventBus.off('stair-context-menu', handleStairContextMenu);
      eventBus.off('furniture-context-menu', handleFurnitureContextMenu);
      eventBus.off('equipment-context-menu', handleEquipmentContextMenuDirect);
      eventBus.off(
        'ventilation-equipment-context-menu',
        handleVentilationEquipmentContextMenu
      );
      eventBus.off('electrical-context-menu', handleElectricalContextMenu);
      eventBus.off('equipment-duplicated', handleEquipmentDuplicated);
      eventBus.off('stair-duplicated', handleStairDuplicated);
      eventBus.off('opening-duplicated', handleOpeningDuplicated);
      // Add by Long
      eventBus.off('shape-created', handleShapeCreated);
      eventBus.off('shape-selection-changed', handleShapeSelectionChanged);
      eventBus.off('shape-context-menu', handleShapeContextMenu);
      eventBus.off('shape-update-property', handleShapeUpdateProperty);
      eventBus.off('shape-transformed', handleShapeTransformed);
      eventBus.off('shape-dragged', handleShapeDragged);
      //stair
      // hành động tạo mới
      eventBus.off('stair-created', handleStairCreated);
      eventBus.off('stair-duplicated', handleStairDuplicated);
      // Cleanup merged rooms event listeners
      eventBus.off('room-dragged', handleRoomDragged);
      // hành động cập nhật data
      eventBus.off('stair-moved', handleStairMoved);
      eventBus.off('stair-resized', handleStairResized);
      eventBus.off('stair-rotated', handleStairRotated);
      //window
      eventBus.off('window-moved', handleWindowMoved);
      eventBus.off('window-resized', handleWindowResized);
      //fitting
      eventBus.off('fitting-moved', handleFittingMoved);
      eventBus.off('fitting-resized', handleFittingResized);
      //meger room
      eventBus.off('room-merge-failed', handleRoomMergeFailed);
      // Handler gộp cho tất cả cases
      eventBus.off('room-merged', handleRoomMerged);
      // chu vi phòng
      eventBus.off(
        'room-wall-perimeter-changed',
        handleRoomWallPerimeterChanged
      );
      // eventBus.off('room-floor-perimeter-changed', handleRoomFloorPerimeterChanged);
      // segments wall
      eventBus.off('room-segments-changed', handleRoomSegmentsChanged);
      // Room Node Dragged
      eventBus.off('room-node-dragged', handleRoomNodeDragged);
      // end chu vi phòng
      // End add
      window.removeEventListener('click', handleGlobalClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleRoomClusterMode = () => {
    const newMode = !roomClusterMode;
    setRoomClusterMode(newMode);
    roomClusterModeRef.current = newMode;
    viewerRef.current?.enableRoomClusterMode(newMode);
  };

  /**
   * Save all data back to JSON file
   * Loop through all entities in currentFloorPlan, convert entities back to JSON format, and save to file
   */
  const handleSaveDataToJson = async () => {
    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan) {
      console.warn('[handleSaveDataToJson] No FloorPlan instance found');
      return;
    }

    try {
      // Get all entities from FloorPlan
      const notRemovedEntities = currentFloorPlan.entities.items;
      const removedEntities = currentFloorPlan.removedEntities.items;

      // Convert all entities to JSON format
      // Phòng được merge sẽ có format đặc biệt với roomData và oldRoomData
      const rootItem = FloorPlan.rootItem === null ? [] : [FloorPlan.rootItem];
      const notRemovedItems = convertAllEntitiesToJson(notRemovedEntities);
      const removedItems = convertAllEntitiesToJson(removedEntities);
      const jsonItems = [...rootItem, ...notRemovedItems, ...removedItems];
      // Log tổng kết (có thể comment nếu không cần)
      // console.log('[handleSaveDataToJson] Converted entities to JSON:', {
      //   totalEntities: allEntities.length,
      //   convertedItems: jsonItems.length,
      // });

      // Save to JSON file
      const jsonString = JSON.stringify(jsonItems, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      // Create download link
      const link = document.createElement('a');
      link.href = url;
      // link.download = `floor-plan-${new Date().getTime()}.json`;
      link.download = `floor-plan.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Clean up URL
      URL.revokeObjectURL(url);

      console.log('[handleSaveDataToJson] Data saved successfully');
    } catch (error) {
      console.error('[handleSaveDataToJson] Error saving data:', error);
    }
  };
  const convertAllEntitiesToJson = (allEntities: IEntity[]) => {
    const jsonItems: (
      | NewFormatItem
      | { roomData: NewFormatItem; oldRoomData: NewFormatItem[] }
    )[] = [];

    // Track processed entity identifiers to avoid duplicates
    const processedIds = new Set<string>();

    for (const entity of allEntities) {
      if (processedIds.has(entity.identifier)) continue;

      // Kiểm tra xem có phải room được merge không
      if (entity.category === Category.ROOM) {
        const roomEntity = entity as RoomEntity;

        if (
          roomEntity.attributes?.isMergedRoom &&
          roomEntity.attributes?.oldRoomData
        ) {
          const roomData = convertEntityToJson(entity);
          if (roomData) {
            // Format đặc biệt cho merged room
            jsonItems.push({
              roomData: roomData,
              oldRoomData: roomEntity.attributes.oldRoomData,
            });
            processedIds.add(entity.identifier);

            // Chỉ log khi có merged room để tracking
            console.log('[handleSaveDataToJson] Saved merged room:', {
              roomId: entity.identifier,
              mergeCase: roomEntity.attributes.mergeCase,
              oldRoomCount: roomEntity.attributes.oldRoomData.length,
            });
            continue;
          }
        }
      }

      // Format bình thường cho các entity khác
      const jsonItem = convertEntityToJson(entity);
      if (jsonItem) {
        jsonItems.push(jsonItem);
        processedIds.add(entity.identifier);

        // [NEW] If it's a room, check for attached walls (e.g. user drawn walls stored in RoomEntity.wallEntities)
        // These walls might not be in the top-level allEntities list but need to be saved.
        if (entity.category === Category.ROOM) {
          const roomEntity = entity as RoomEntity;
          if (roomEntity.wallEntities && roomEntity.wallEntities.length > 0) {
            for (const wall of roomEntity.wallEntities) {
              if (!processedIds.has(wall.identifier)) {
                const wallJson = convertEntityToJson(wall);
                if (wallJson) {
                  jsonItems.push(wallJson);
                  processedIds.add(wall.identifier);
                }
              }
            }
          }
        }
      } else {
        // Chỉ log warning cho các entity không convert được (trừ floor_container là bình thường)
        if (entity.category !== 'floor_container') {
          console.warn('[handleSaveDataToJson] Failed to convert entity:', {
            identifier: entity.identifier,
            category: entity.category,
          });
        }
      }
    }
    return jsonItems;
  };

  const handleShowRemovedItems = () => {
    setIsRemovedItemsPanelOpen(true);
  };

  const handleRestoreEntity = (identifier: string) => {
    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan || !viewerRef.current) {
      console.warn(
        '[handleRestoreEntity] No FloorPlan or Viewer instance found'
      );
      return;
    }

    // Find the entity in removedEntities

    viewerRef.current.retoreEntity(identifier);
    // Reload and render to show the restored entity
    const flattenedData =
      currentFloorPlan.getFlattenedActiveElementsForViewer();
    viewerRef.current.loadData(
      flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
    );
    viewerRef.current.render(true);

    console.log('[handleRestoreEntity] Entity restored and viewer updated');
  };

  const renderFloorPlan = () => {
    const container = document.getElementById('2d-container');
    viewerRef.current = new FloorPlanViewer(container as HTMLElement);
    const viewerInstance = viewerRef?.current;
    viewerInstance.setGridUnit(gridUnit);

    // Lấy jsonPath và floorType từ URL query parameters, nếu không có thì dùng default
    const jsonPathFromUrl = searchParams.get('jsonPath');
    const floorTypeFromUrl = searchParams.get('floorType') as FloorType | null;
    const defaultJsonPath = '/assets/Scan_1/DATA_JSON_FORMAT.json'; // Default to F1 (Scan_1)
    const defaultFloorType = FloorType.F1;

    const jsonPath = jsonPathFromUrl || defaultJsonPath;
    const floorType = floorTypeFromUrl || defaultFloorType;

    lastJsonPathRef.current = jsonPath;
    lastFloorTypeRef.current = floorType;

    handleAutoLoad(jsonPath, floorType);
  };
  const handleAutoLoad = async (
    jsonPath?: string,
    floorType: FloorType = FloorType.F1
  ) => {
    if (!viewerRef.current) {
      console.warn('[handleAutoLoad] Viewer not initialized');
      return;
    }

    // Clear entities của FloorPlan hiện tại TRƯỚC KHI load dữ liệu mới
    // Điều này đảm bảo không có dữ liệu cũ sót lại (bao gồm FloorContainer)
    // Lưu ý: Chỉ clear FloorPlan cũ, FloorPlan mới sẽ được tạo từ JSON nên không cần clear
    if (floorPlanRef.current) {
      console.log('[handleAutoLoad] Clearing entities from current FloorPlan');
      // Xóa FloorContainer trước (nếu có) để cleanup Konva group
      const floorContainers =
        floorPlanRef.current.entities.getByCategory(Category.FLOOR_CONTAINER) ||
        [];
      floorContainers.forEach((container) => {
        if ((container as any).group) {
          try {
            (container as any).group.destroy();
          } catch (error) {
            console.warn(
              '[handleAutoLoad] Error destroying FloorContainer group:',
              error
            );
          }
        }
      });
      // Chỉ clear entities của FloorPlan cũ, FloorPlan mới sẽ được tạo từ JSON
      floorPlanRef.current.clearEntities();
    }

    // Clear các handlers (clear Konva containers trong handlers) trước khi load dữ liệu mới
    // Điều này đảm bảo không có artifacts từ dữ liệu cũ khi reload với link khác
    try {
      RoomHandler.getInstance().clear();
      FittingHandler.getInstance().clear();
      StairHandler.getInstance().clear();
      EquipmentHandler.getInstance().clear();
      ElectricalHandler.getInstance().clear();
      VentilationEquipmentHandler.getInstance().clear();
      ObjectHandler.getInstance().clear();
      WallHandler.getInstance().clear();
      FloorContainerHandler.getInstance().clear();
      RoomEntity.resetGlobalCorrectionMatrix();
    } catch (error) {
      console.warn('[handleAutoLoad] Error clearing handlers:', error);
    }

    // Load dữ liệu mới
    const jsonData = jsonPath ? await loadScanData(jsonPath) : null;
    const objectDatas = await ServiceAPI.getInstance().loadObjectJsonData(
      '/assets/object/counting.json',
      sidebarData
    );

    const currentFloorPlan = jsonData
      ? (FloorPlan.fromJson(jsonData) as FloorPlan)
      : new FloorPlan();

    if (floorType !== FloorType.F1) {
      const floorContainers =
        currentFloorPlan.entities.getByCategory(Category.FLOOR_CONTAINER) || [];
      console.log(
        '[handleAutoLoad] Removing FloorContainer for non-F1 floor:',
        floorContainers.length
      );
      floorContainers.forEach((container) => {
        currentFloorPlan.deleteEntity(container);
        // Cleanup Konva group nếu có
        if ((container as any).group) {
          try {
            (container as any).group.destroy();
          } catch (error) {
            console.warn(
              '[handleAutoLoad] Error destroying FloorContainer group:',
              error
            );
          }
        }
      });
      // Đảm bảo FloorContainerHandler không còn entities
      FloorContainerHandler.getInstance().clear();
    }

    floorPlanRef.current = currentFloorPlan;
    viewerRef.current.setFloorPlan(currentFloorPlan);

    // Debug: Kiểm tra rooms trong FloorPlan
    const roomEntities = currentFloorPlan.getRoomEntities();
    console.log('[handleAutoLoad] Room entities count:', roomEntities.length);

    // Tạo FloorContainer (sitemap) chỉ khi load từ JSON và là tầng 1
    if (jsonData && floorType === FloorType.F1) {
      viewerRef.current.createFloorContainer(true);
    }

    // Load data và render (sử dụng updateData để clear groups và render lại)
    // Lưu ý: updateData sẽ gọi render(), và render() sẽ lấy rooms từ this.floorPlan.getRoomEntities()
    const flattenedData =
      currentFloorPlan.getFlattenedActiveElementsForViewer();
    viewerRef.current.updateData(
      flattenedData as Parameters<typeof viewerRef.current.updateData>[0]
    );

    // [ADD] Initialize RoofLayer (always visible)
    try {
      // Destroy previous instance if it exists
      if (roofLayerRef.current) {
        roofLayerRef.current.destroy();
        roofLayerRef.current = null;
      }

      // Create a new RoofLayer attached to the FloorPlan group
      const floorPlanGroup = viewerRef.current.getFloorPlanGroup();
      roofLayerRef.current = new RoofLayer({
        parentGroup: floorPlanGroup,
      });

      // Initialize PointDrawingRoofHelper
      if (viewerRef.current) {
        roofDrawingHelperRef.current = new PointDrawingRoofHelper(
          viewerRef.current.getStage()!,
          viewerRef.current.getMainLayer()!,
          EventBus.getInstance(),
          100, // default scale, the viewer handles zooming differently usually 
          viewerRef.current.getFloorPlanGroup()!
        );
      }

      // Extract roof data from loaded RoofEntities
      const roofEntities = currentFloorPlan.entities.getByCategory(Category.ROOF) || [];
      if (roofEntities.length > 0) {
        const roofDataList = roofEntities.map((entity: any) => ({
          identifier: entity.identifier,
          points: entity.polygon || [],
          style: entity.roofStyle || 'hip',
          overhang: entity.overhang ?? 400,
          eaveOverhang: entity.eaveOverhang ?? 0,    // Hiên
          gableOverhang: entity.gableOverhang ?? 0,  // Hồi
          rise: entity.rise ?? 1000,
          run: entity.run ?? 2000,
          direction: entity.shedDirection,
        }));
        roofLayerRef.current.loadData(roofDataList);
      }

      roofLayerRef.current.render();

      // Place the roof layer on top of the floor plan
      const roofGroup = roofLayerRef.current.getGroup();
      if (roofGroup) {
        roofGroup.moveToTop();
        roofGroup.getLayer()?.batchDraw();
      }
    } catch (error) {
      console.warn('[handleAutoLoad] Failed to initialize RoofLayer:', error);
    }
  };
  const loadScanData = async (jsonPath: string) => {
    try {
      let testurl = '/assets/Scan_1/DATA_JSON_FORMAT.json';
      // nếu muốn test thì đổi jsonPath thành testurl
      const response = await fetch(jsonPath);
      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Error loading scan data:', error);
      return null;
    }
  };

  const handleZoomIn = () => {
    if (viewerRef.current) {
      viewerRef.current.zoomIn();
      const currentZoomData = viewerRef.current.getZoom();
      setCurrentZoom(currentZoomData);
    }
  };

  const handleToggleDrawRoof = () => {
    if (!roofDrawingHelperRef.current || !roofLayerRef.current) return;

    if (isDrawingRoof) {
      roofDrawingHelperRef.current.disable();
      setIsDrawingRoof(false);

      // Chuyển layer về trạng thái view
      const roofGroup = roofLayerRef.current.getGroup();
      if (roofGroup) {
        roofGroup.listening(false);
        roofGroup.getLayer()?.batchDraw();
      }
    } else {
      // Cleanup selection trước khi vẽ
      clearAllSelections();
      setAllHandlersSelection(false);

      // Start drawing
      const config: PointRoofConfig = {
        eventName: 'roof-polygon-drawn',
        minPoints: 3,
        createDataCallback: (points) => {
          return {
            points,
            identifier: `roof-${Date.now()}`
          };
        },
        isOrtho: true
      };

      roofDrawingHelperRef.current.enable(config);
      setIsDrawingRoof(true);

      // Cho phép layer nhận event
      const roofGroup = roofLayerRef.current.getGroup();
      if (roofGroup) {
        roofGroup.listening(true);
      }
    }
  };

  // Lắng nghe event khi vẽ xong
  useEffect(() => {
    const handleRoofDrawn = async (payload: any) => {
      console.log('[Page2D] Roof drawn:', payload);
      const data = payload.element;

      if (roofLayerRef.current) {
        const newPolygon: RoofPolygonData = {
          identifier: data.identifier,
          points: data.points,
          style: 'shed',
          direction: 'right',     // Hướng dốc: 'down' | 'up' | 'left' | 'right'
          overhang: 400,         // default overhang (mm)
          eaveOverhang: 400,     // Hiên: default eave overhang (mm) - long sides
          gableOverhang: 200,    // Hồi: default gable end overhang (mm) - short sides
          rise: 1000,            // default rise
          run: 2000,             // default run
          fillColor: 'rgba(239, 68, 68, 0.25)',
          strokeColor: '#ef4444',
          label: 'Mái mới',
        };

        // Create the logical entity to be persisted
        const { RoofEntity } = require('../../../src/Optiframe/Entity');
        const roofEntity = new RoofEntity();
        roofEntity.identifier = data.identifier;
        roofEntity.setPolygon(data.points);
        roofEntity.roofStyle = newPolygon.style ?? 'shed';
        roofEntity.overhang = newPolygon.overhang ?? 400;
        roofEntity.eaveOverhang = newPolygon.eaveOverhang ?? 400;   // Hiên
        roofEntity.gableOverhang = newPolygon.gableOverhang ?? 200;  // Hồi
        roofEntity.rise = newPolygon.rise ?? 1000;
        roofEntity.run = newPolygon.run ?? 2000;
        roofEntity.shedDirection = newPolygon.direction ?? 'right';   // Hướng dốc
        roofEntity.isScanData = false;

        if (floorPlanRef.current) {
          floorPlanRef.current.entities.add(roofEntity);
          RoofHandler.getInstance().addEntity(roofEntity);
        }

        // Use addPolygon to append without removing existing roofs on canvas
        await roofLayerRef.current.addPolygon(newPolygon);
      }

      setIsDrawingRoof(false);
      setAllHandlersSelection(true);

      if (roofDrawingHelperRef.current) {
        roofDrawingHelperRef.current.disable();
      }
    };

    const eventBus = EventBus.getInstance();
    eventBus.on('roof-polygon-drawn', handleRoofDrawn);
    return () => {
      eventBus.off('roof-polygon-drawn', handleRoofDrawn);
    };
  }, []);

  const handleZoomOut = () => {
    if (viewerRef.current) {
      viewerRef.current.zoomOut();
      const currentZoomData = viewerRef.current.getZoom();
      setCurrentZoom(currentZoomData);
    }
  };

  // Helper to enable/disable selection for all handlers
  const setAllHandlersSelection = (enabled: boolean) => {
    RoomHandler.getInstance().setSelectionEnabled(enabled);
    FittingHandler.getInstance().setSelectionEnabled(enabled);
    StairHandler.getInstance().setSelectionEnabled(enabled);
    EquipmentHandler.getInstance().setSelectionEnabled(enabled);
    ElectricalHandler.getInstance().setSelectionEnabled(enabled);
    VentilationEquipmentHandler.getInstance().setSelectionEnabled(enabled);
    ObjectHandler.getInstance().setSelectionEnabled(enabled);
    WallHandler.getInstance().setSelectionEnabled(enabled);
    PillarHandler.getInstance().setSelectionEnabled(enabled);
    FloorContainerHandler.getInstance().setSelectionEnabled(enabled);
  };

  // Helper to clear selection for all handlers
  const clearAllSelections = () => {
    RoomHandler.getInstance().clearSelection();
    FittingHandler.getInstance().clearSelection();
    StairHandler.getInstance().clearSelection();
    EquipmentHandler.getInstance().clearSelection();
    ElectricalHandler.getInstance().clearSelection();
    VentilationEquipmentHandler.getInstance().clearSelection();
    ObjectHandler.getInstance().clearSelection();
    WallHandler.getInstance().clearSelection();
    PillarHandler.getInstance().clearSelection();
    FloorContainerHandler.getInstance().clearSelection();

    setSelectedRoomId(null);
    setSelectedElementId(null);
    setSelectedElementType(null);
  };

  // Handle room drawing from sidebar
  const handleDrawRoom = (
    roomItem: RoomItem | null,
    drawMode: DrawMode = DrawMode.DRAG
  ) => {
    console.log('Draw room:', roomItem, 'drawMode:', drawMode);
    if (viewerRef.current) {
      if (roomItem) {
        // Disable selection when drawing starts
        setAllHandlersSelection(false);
        // Enable drawing mode with room type object và drawMode đã chọn
        viewerRef.current.enableRoomDrawing(drawMode, roomItem);
      } else {
        // Enable selection when drawing ends
        setAllHandlersSelection(true);
        // Disable drawing mode when deselected
        viewerRef.current.disableRoomDrawing();
      }
    }
  };

  const handleDrawStructure = (structureItem: StructureItem | null) => {
    console.log('Draw structure:', structureItem);
    if (viewerRef.current) {
      if (structureItem) {
        // Disable selection when drawing starts
        setAllHandlersSelection(false);
        // Wall (id = 10023) sử dụng POINT mode (click 2 điểm)
        // Các structure khác (pillar, etc.) sử dụng DRAG mode
        const structureId =
          structureItem?.id?.toString() ||
          structureItem?.type?.toString() ||
          '';
        const isWall =
          structureId === '10023' || structureId === String(Category.WALL);
        const drawMethod = isWall ? DrawMethod.POINTED : DrawMethod.DRAGGABLE;
        viewerRef.current.enableStructureDrawing(drawMethod, structureItem);
      } else {
        // Enable selection when drawing ends
        setAllHandlersSelection(true);
        viewerRef.current.disableStructureDrawing();
      }
    }
  };

  const handleDrawFacility = (facilityItem: FacilityItem | null) => {
    console.log('Draw facility:', facilityItem);
    if (viewerRef.current) {
      if (facilityItem) {
        // Disable selection when drawing starts
        setAllHandlersSelection(false);
        viewerRef.current.enableFacilityDrawing(facilityItem);
      } else {
        // Enable selection when drawing ends
        setAllHandlersSelection(true);
        viewerRef.current.disableFacilityDrawing();
      }
    }
  };

  // Handle duplicate room
  // Updated: 2025-11-21 - Cho phép truyền roomId trực tiếp để tránh vấn đề với async state update
  const handleDuplicate = (roomId?: string) => {
    const currentFloorPlan = floorPlanRef.current;
    // Sử dụng roomId từ tham số hoặc selectedRoomId
    const targetRoomId = roomId || selectedRoomId;

    if (!targetRoomId || !currentFloorPlan) {
      console.warn(
        'Cannot duplicate: No room selected or floorPlan not available',
        {
          targetRoomId,
          selectedRoomId,
          hasFloorPlan: !!currentFloorPlan,
        }
      );
      return;
    }

    // Gọi RoomHandler để duplicate phòng
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler.isContextReady()) {
      // Try to set up context from viewer if available
      if (viewerRef.current) {
        const eventBus = EventBus.getInstance();
        const roomsGroup = viewerRef.current.getRoomsGroup?.();
        const mainLayer = viewerRef.current.getMainLayer?.();
        const scale = viewerRef.current.getScale?.() || 100;

        if (roomsGroup && mainLayer) {
          roomHandler.setRenderingContext(
            eventBus,
            scale,
            roomsGroup,
            mainLayer
          );
        } else {
          console.warn(
            '[handleDuplicate] RoomHandler context not ready and cannot setup from viewer',
            {
              hasRoomsGroup: !!roomsGroup,
              hasMainLayer: !!mainLayer,
            }
          );
          return;
        }
      } else {
        console.warn(
          '[handleDuplicate] RoomHandler context not ready and viewer not available'
        );
        return;
      }
    }

    // Kiểm tra xem phòng có phải JSON room không để quyết định dùng method nào
    const room = currentFloorPlan
      .getRoomEntities()
      .find((r) => r.identifier === targetRoomId);
    if (!room) {
      console.warn(
        '[handleDuplicate] Original room not found for duplication:',
        targetRoomId
      );
      return;
    }

    const isJsonRoom = room.isScanData === true;

    let duplicatedRoom: RoomEntity | null = null;
    let duplicateCommand: DuplicateEntityCommand<RoomEntity> | null = null;

    if (isJsonRoom) {
      // Case1: Duplicate JSON room
      // We use createDuplicateJsonRoom to get the entity WITHOUT adding it to handlers yet
      duplicatedRoom = roomHandler.createDuplicateJsonRoom(targetRoomId);

      if (duplicatedRoom) {
        duplicateCommand = new DuplicateEntityCommand(
          roomHandler,
          duplicatedRoom
        );
      } else {
        console.warn(
          '[handleDuplicate] Failed to create duplicate JSON room:',
          targetRoomId
        );
      }
    } else {
      // Duplicate non-JSON room
      duplicatedRoom = roomHandler.createDuplicateRoom(targetRoomId);
      if (duplicatedRoom) {
        duplicateCommand = new DuplicateEntityCommand(
          roomHandler,
          duplicatedRoom
        );
      } else {
        console.warn(
          '[handleDuplicate] Failed to duplicate room:',
          targetRoomId
        );
      }
    }

    if (duplicateCommand) {
      Invoker.getInstance().setCommand(duplicateCommand);
      Invoker.getInstance().executeCommand();
    }

    if (!duplicatedRoom) {
      console.warn('[handleDuplicate] Failed to duplicate room:', targetRoomId);
      return;
    }

    // Add duplicated room vào FloorPlan model (nếu chưa có)
    const existingRoom = currentFloorPlan
      .getRoomEntities()
      .find((r) => r.identifier === duplicatedRoom!.identifier);
    if (!existingRoom) {
      currentFloorPlan.addEntityFromPayload(duplicatedRoom);
    }

    // Không cần gọi viewer.render(false) vì room đã được render trong duplicateRoomEntity
    // (roomHandler.render() đã được gọi trong FloorPlan.duplicateRoomEntity)
    // Việc render lại tất cả rooms sẽ gây duplicate render không cần thiết
  };

  // Updated: 2025-11-21 - Context menu action handlers using specific roomId
  const handleCtxDuplicate = (roomId: string) => {
    // Truyền roomId trực tiếp vào handleDuplicate để tránh vấn đề với async state update
    setSelectedRoomId(roomId);
    handleDuplicate(roomId);

    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleCtxBringToFront = (roomId: string) => {
    setSelectedRoomId(roomId);
    handleBringToFront();
    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleCtxSendToBack = (roomId: string) => {
    setSelectedRoomId(roomId);
    handleSendToBack();
    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  // ============================================================================
  // Wall Entity Handlers - Add Wall Mode / Remove Wall Mode
  // ============================================================================

  /**
   * Add Wall Mode - Kích hoạt chế độ hiện tường
   * Hover vào tường để thấy tường với màu xanh lá
   * Click vào tường nào thì tường đó mới hiện lại, các tường khác giữ nguyên
   */
  const handlesetTrueWallEntity = (roomId: string) => {
    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan) {
      console.warn('[handlesetTrueWallEntity] No floor plan available');
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    // Tìm room entity
    const roomEntity = currentFloorPlan
      .getRoomEntities()
      .find((r) => r.identifier === roomId);
    if (!roomEntity) {
      console.warn('[handlesetTrueWallEntity] Room not found:', roomId);
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    // Set wall edit mode để xử lý click events
    setWallEditMode(EditMode.ADD);
    wallEditModeRef.current = EditMode.ADD;

    // Setup events cho các walls
    const walls = roomEntity.wallEntities || [];
    walls.forEach((wall) => {
      // Sử dụng konvaLine (được tạo trong RoomEntity.drawWalls)
      if (wall.konvaLine) {
        // Remove existing listeners để tránh duplicate
        wall.konvaLine.off('mouseenter.wallHover');
        wall.konvaLine.off('mouseleave.wallHover');
        wall.konvaLine.off('click.removeWall');
        wall.konvaLine.off('click.addWall');

        // Setup hover events
        wall.konvaLine.on('mouseenter.wallHover', () => {
          wall.onHoverEnter();
        });

        wall.konvaLine.on('mouseleave.wallHover', () => {
          wall.onHoverLeave();
        });

        // Setup click event để hiện wall khi click
        wall.konvaLine.on('click.addWall', () => {
          if (wallEditModeRef.current === EditMode.ADD) {
            wall.setVisible(true);
            console.log(
              '[handlesetTrueWallEntity] Wall shown:',
              wall.identifier
            );
          }
        });
      }
    });

    console.log(
      `[handlesetTrueWallEntity] Add wall mode activated for room:`,
      roomId,
      `with ${walls.length} walls`
    );

    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  /**
   * Remove Wall Mode - Kích hoạt chế độ ẩn tường
   * Khi click vào tường, set isVisible = false cho wall đó
   */
  const handlesetfallWallEntity = (roomId: string) => {
    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan) {
      console.warn('[handlesetfallWallEntity] No floor plan available');
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    // Tìm room entity
    const roomEntity = currentFloorPlan
      .getRoomEntities()
      .find((r) => r.identifier === roomId);
    if (!roomEntity) {
      console.warn('[handlesetfallWallEntity] Room not found:', roomId);
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    // Set wall edit mode để xử lý click events
    setWallEditMode(EditMode.REMOVE);
    wallEditModeRef.current = EditMode.REMOVE;

    // Setup events cho các walls
    // Walls được render trong RoomEntity.drawWalls() nên dùng wall.konvaLine
    const walls = roomEntity.wallEntities || [];
    walls.forEach((wall) => {
      // Sử dụng konvaLine (được tạo trong RoomEntity.drawWalls)
      if (wall.konvaLine) {
        // Remove existing listeners để tránh duplicate
        wall.konvaLine.off('mouseenter.wallHover');
        wall.konvaLine.off('mouseleave.wallHover');
        wall.konvaLine.off('click.removeWall');

        // Setup hover events
        wall.konvaLine.on('mouseenter.wallHover', () => {
          wall.onHoverEnter();
        });

        wall.konvaLine.on('mouseleave.wallHover', () => {
          wall.onHoverLeave();
        });

        // Setup click event để ẩn wall khi click
        wall.konvaLine.on('click.removeWall', () => {
          if (wallEditModeRef.current === EditMode.REMOVE) {
            wall.setVisible(false);
            console.log(
              '[handlesetfallWallEntity] Wall hidden:',
              wall.identifier
            );
          }
        });
      }
    });

    console.log(
      `[handlesetfallWallEntity] Remove wall mode activated for room:`,
      roomId,
      `with ${walls.length} walls`
    );

    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handlesetcreateDotWallEntity = (roomId: string) => {
    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan) {
      console.warn('[handlesetcreateDotWallEntity] No floor plan available');
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    // Tìm room entity
    const roomEntity = currentFloorPlan
      .getRoomEntities()
      .find((r) => r.identifier === roomId);
    if (!roomEntity) {
      console.warn('[handlesetcreateDotWallEntity] Room not found:', roomId);
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }
    // Set wall edit mode để xử lý click events
    setWallEditMode(EditMode.ADD_POINT);
    wallEditModeRef.current = EditMode.ADD_POINT;

    // Setup events cho các walls
    const walls = roomEntity.wallEntities || [];
    walls.forEach((wall) => {
      if (wall.konvaLine) {
        // Remove existing listeners để tránh duplicate
        wall.konvaLine.off('mouseenter.wallHover');
        wall.konvaLine.off('mouseleave.wallHover');
        wall.konvaLine.off('click.removeWall');
        wall.konvaLine.off('click.addWall');
        wall.konvaLine.off('click.addPointWall');

        // Setup hover events
        wall.konvaLine.on('mouseenter.wallHover', () => {
          wall.onHoverEnter();
        });

        wall.konvaLine.on('mouseleave.wallHover', () => {
          wall.onHoverLeave();
        });

        // Setup click event để thêm điểm và chia tường
        wall.konvaLine.on('click.addPointWall', (e) => {
          if (wallEditModeRef.current !== EditMode.ADD_POINT) return;

          // Lấy vị trí click relative to the room group
          // wall.konvaLine nằm trong roomEntity.group, nên cần lấy position trong local coordinates của group
          const group = roomEntity.group;
          if (!group) {
            console.warn(
              '[handlesetcreateDotWallEntity] Cannot get room group'
            );
            return;
          }

          const stage = group.getStage();
          if (!stage) {
            console.warn('[handlesetcreateDotWallEntity] Cannot get stage');
            return;
          }

          // Lấy pointer position trong stage coordinates
          const stagePointerPos = stage.getPointerPosition();
          if (!stagePointerPos) {
            console.warn(
              '[handlesetcreateDotWallEntity] Cannot get pointer position'
            );
            return;
          }

          // Convert từ stage coordinates sang group's local coordinates
          // Group có thể có position, rotation, scale
          const groupTransform = group.getAbsoluteTransform().copy();
          // Invert để convert từ absolute (stage) sang local (group)
          groupTransform.invert();
          const localPos = groupTransform.point(stagePointerPos);

          const clickPoint = {
            x: localPos.x,
            y: localPos.y,
          };
          // Tính điểm gần nhất trên tường (sử dụng MathUtils)
          // Bây giờ clickPoint và wall.startPoint/endPoint đều ở cùng coordinate system (local)
          const { distance, point: closestPoint } =
            MathUtils.pointToLineSegmentDistance(
              clickPoint.x,
              clickPoint.y,
              wall.startPoint.x,
              wall.startPoint.y,
              wall.endPoint.x,
              wall.endPoint.y
            );

          // Kiểm tra xem điểm có quá gần với startPoint hoặc endPoint không
          const MIN_SEGMENT_LENGTH = 0.1; // 10cm
          const distToStart = MathUtils.calculateDistance(
            closestPoint,
            wall.startPoint
          );
          const distToEnd = MathUtils.calculateDistance(
            closestPoint,
            wall.endPoint
          );

          if (
            distToStart < MIN_SEGMENT_LENGTH ||
            distToEnd < MIN_SEGMENT_LENGTH
          ) {
            return;
          }
          const roomHandler = RoomHandler.getInstance();
          roomHandler.createNewPointForPolygon(
            closestPoint,
            wall.identifier,
            roomEntity
          );
          // Reset wall edit mode
          setWallEditMode(EditMode.OFF);
          wallEditModeRef.current = EditMode.OFF;

          // // Sử dụng roomHandler.render để gắn lại đầy đủ các event handlers (drag nodes, click, v.v.)
          // roomHandler.render(roomEntity);

          // Remove all event listeners
          walls.forEach((w) => {
            if (w.konvaLine) {
              w.konvaLine.off('mouseenter.wallHover');
              w.konvaLine.off('mouseleave.wallHover');
              w.konvaLine.off('click.addPointWall');
            }
          });
        });
      }
    });

    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleEditWall = (mode: EditMode, roomId?: string) => {
    const viewer = viewerRef.current;
    if (!viewer) {
      return;
    }
    const isEditHandleActivate = viewer.handleEditWall(mode, roomId);
    if (isEditHandleActivate) {
      setWallEditMode(mode);
      wallEditModeRef.current = mode;
    } else {
      setWallEditMode(EditMode.OFF);
      wallEditModeRef.current = EditMode.OFF;
    }
  };

  const handleCtxMergeRoom = () => {
    if (viewerRef.current) {
      const mergedRoom = viewerRef.current.mergeSelectedRooms();
      if (mergedRoom) {
        console.log(
          '[Page2D] Selected rooms merged successfully from context menu'
        );
        // Update viewer sau khi merge
        const currentFloorPlan = floorPlanRef.current;
        if (currentFloorPlan) {
          const flattenedData =
            currentFloorPlan.getFlattenedActiveElementsForViewer();
          viewerRef.current?.loadData(
            flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
          );
          viewerRef.current?.render(true);
        }
        // Clear selected rooms
        setSelectedRoomsForMerge([]);
        if (viewerRef.current) {
          viewerRef.current.clearSelectedRoomsForMerge();
        }
      } else {
        console.warn(
          '[Page2D] Failed to merge selected rooms (need at least 2 rooms selected)'
        );
      }
    }
    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleBringToFront = () => {
    const currentFloorPlan = floorPlanRef.current;
    if (!selectedRoomId || !currentFloorPlan) {
      console.warn('No room selected for bringing forward');
      return;
    }

    const roomHandler = RoomHandler.getInstance();
    const room = roomHandler.getEntity(selectedRoomId) as RoomEntity;
    if (room) {
      const command = new ChangeOrderCommand(
        roomHandler,
        room,
        currentFloorPlan,
        'bringForward'
      );
      Invoker.getInstance().setCommand(command);
      Invoker.getInstance().executeCommand();

      // Hint: Visual update is handled by command, but any React state updates (if any) need to be here.
      // The current implementation logged success and did flash effect.
      // Command does logging. Flash effect could be preserved here if needed,
      // but strictly speaking, standard Undo/Redo usually doesn't flash.
      // I'll keep it simple for now as Command handles visual changes.
    }
  };

  const handleSendToBack = () => {
    const currentFloorPlan = floorPlanRef.current;
    if (!selectedRoomId || !currentFloorPlan) {
      console.warn('No room selected for sending backward');
      return;
    }

    const roomHandler = RoomHandler.getInstance();
    const room = roomHandler.getEntity(selectedRoomId) as RoomEntity;
    if (room) {
      const command = new ChangeOrderCommand(
        roomHandler,
        room,
        currentFloorPlan,
        'sendBackward'
      );
      Invoker.getInstance().setCommand(command);
      Invoker.getInstance().executeCommand();
    }
  };

  // [COMMAND PATTERN] Undo/Redo Handlers
  const handleUndo = () => {
    console.log('[Page2D] Undo triggered');
    Invoker.getInstance().undo();
  };

  const handleRedo = () => {
    console.log('[Page2D] Redo triggered');
    Invoker.getInstance().redo();
  };

  // Handle delete room
  const handleDeleteElement = () => {
    if (!selectedElementId || !selectedElementType) {
      console.warn('No element selected');
      return;
    }

    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan || !viewerRef.current) return;

    let success = false;
    success = viewerRef.current.deleteElement(
      selectedElementId || roofCtxMenu.roofId || '',
      selectedElementType || (roofCtxMenu.roofId ? 'roof' : null)
    );
    if (success) {
      setSelectedElementId(null);
      setSelectedElementType(null);
      setSelectedRoomId(null);
      setElementCtxMenu({ visible: false, x: 0, y: 0, elementId: null, elementType: null });
      setRoofCtxMenu({ visible: false, x: 0, y: 0, roofId: null });

      if (viewerRef.current) {
        viewerRef.current.setSelectedElementId(null);
      }
    }
  };

  // [ADD] Dedicated handler for deleting a Roof — uses roofCtxMenu.roofId directly
  // (avoids depending on async selectedElementId state updates)
  const handleDeleteRoof = () => {
    const roofId = roofCtxMenu.roofId;
    if (!roofId) {
      console.warn('[ROOF] No roof ID for deletion');
      return;
    }

    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan) {
      console.warn('[ROOF] No floor plan available');
      return;
    }

    console.log('[ROOF] Deleting roof entity:', roofId);
    // Step 1: Delete from the data model (FloorPlan entity store)
    const success = currentFloorPlan.deleteRoof(roofId);
    console.log('[ROOF] Delete result:', success);

    if (success) {
      // Step 2: Remove the visual from RoofLayer (no full re-render needed)
      if (roofLayerRef.current) {
        roofLayerRef.current.removePolygonById(roofId);
        console.log('[ROOF] RoofLayer: removed polygon', roofId);
      }

      // Step 3: Hide context menu and clear selection state
      setRoofCtxMenu({ visible: false, x: 0, y: 0, roofId: null });
      setSelectedElementId(null);
      setSelectedElementType(null);
    } else {
      console.error('[ROOF] Failed to delete roof:', roofId);
    }
  };
  const handleRemoveElement = () => {
    if (!selectedElementId || !selectedElementType) {
      console.warn('No element selected');
      return;
    }

    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan || !viewerRef.current) return;

    let success = false;
    success = viewerRef.current.removeElement(
      selectedElementId,
      selectedElementType
    );

    if (success) {
      setSelectedElementId(null);
      setSelectedElementType(null);
      setSelectedRoomId(null);

      if (viewerRef.current) {
        viewerRef.current.setSelectedElementId(null);
      }
    }
  };
  // Removed unused handleStopDrawing

  // Toggle add wall mode
  const handleAddWall = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (wallEditMode === EditMode.ADD) {
      // Exit add wall mode
      setWallEditMode(EditMode.OFF);
      wallEditModeRef.current = EditMode.OFF;
    } else {
      // Enter add wall mode
      setWallEditMode(EditMode.ADD);
      wallEditModeRef.current = EditMode.ADD;
    }
  };

  // Toggle remove wall mode
  const handleDeleteWall = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    console.log('handleDeleteWall called, current wallEditMode:', wallEditMode);
    if (wallEditMode === EditMode.REMOVE) {
      // Exit remove wall mode
      setWallEditMode(EditMode.OFF);
      wallEditModeRef.current = EditMode.OFF;
    } else {
      // Enter remove wall mode
      setWallEditMode(EditMode.REMOVE);
      wallEditModeRef.current = EditMode.REMOVE;
    }
  };

  // Add by Long
  // Thêm handler
  const handleDrawShape = (shapeType: FloorPlanShapeType | null) => {
    setSelectedShapeType(null);
    setSelectedRoomId(null);
    setSelectedElementId(null);
    setSelectedElementType(null);
    setWallEditMode(EditMode.OFF);

    viewerRef.current?.enableShapeDrawing(shapeType);
  };

  // End add

  // Handler để thay đổi floor từ Header component
  const handleFloorChange = (floorValue: string) => {
    console.log('[Page2D] handleFloorChange called with:', floorValue);
    // Convert '1F', '2F', '3F' sang FloorType
    const floorTypeMap: { [key: string]: FloorType } = {
      '1F': FloorType.F1,
      '2F': FloorType.F2,
      '3F': FloorType.F3,
    };
    const floorType = floorTypeMap[floorValue] || FloorType.F1;
    console.log('[Page2D] Converted to FloorType:', floorType);

    // Map mỗi floor với jsonPath tương ứng
    const jsonPathMap: { [key: string]: string } = {
      '1F': '/assets/Scan_1/DATA_JSON_FORMAT.json',
      '2F': '/assets/Scan_2/DATA_JSON_FORMAT.json',
      '3F': '/assets/Scan_3/DATA_JSON_FORMAT.json',
    };
    const jsonPath =
      jsonPathMap[floorValue] || '/assets/Scan_1/DATA_JSON_FORMAT.json';
    console.log('[Page2D] JSON path for floor:', jsonPath);

    // Cập nhật URL với floorType và jsonPath tương ứng
    const params = new URLSearchParams();
    params.set('jsonPath', jsonPath);
    params.set('floorType', floorType);
    const newUrl = `${pathname}?${params.toString()}`;
    console.log('[Page2D] Updating URL to:', newUrl);
    router.push(newUrl);
  };

  // Listen for Auto Dimension Toggle
  useEffect(() => {
    const eventBus = EventBus.getInstance();
    const handleToggleAutoDimension = (payload: { isActive: boolean }) => {
      console.log('[Page2D] Toggling Auto Dimension...', payload);
      if (viewerRef.current?.handleToggleAutoDimension) {
        viewerRef.current.handleToggleAutoDimension(payload.isActive);
      } else {
        console.warn(
          '[Page2D] handleToggleAutoDimension not found on viewer instance'
        );
      }
    };

    eventBus.on('toggle-auto-dimension', handleToggleAutoDimension);
    return () => {
      eventBus.off('toggle-auto-dimension', handleToggleAutoDimension);
    };
  }, []);

  return (
    <div className='border-light-grey overflow-hidden rounded-xl border bg-[#fff]'>
      <div onClick={clearAllSelections}>
        <Header onFloorChange={handleFloorChange} />
      </div>
      <div
        className={cn(
          'relative grid h-[calc(100dvh-4rem)] min-h-[40rem] overflow-hidden transition-all duration-500 grid-cols-[24rem_1fr]'
        )}
      >
        <div onClick={clearAllSelections}>
          <SidebarLeft
            sidebarData={sidebarData}
            onDrawRoom={handleDrawRoom}
            onDrawFacility={handleDrawFacility}
            onDrawStructure={handleDrawStructure}
            onDrawShape={handleDrawShape}
            onDrawDraft={handleDrawDraft}
            onDraftSubModeChange={(mode) => {
              console.log('Draft sub-mode changed:', mode);
              setIsDraftEditMode(mode === 'edit');
              if (mode === 'edit') {
                viewerRef.current?.disableDraftDrawing();
                viewerRef.current?.setDraftSelectionEnabled(true);
              } else {
                viewerRef.current?.setDraftSelectionEnabled(false);
                if (mode !== 'load') {
                  viewerRef.current?.disableDraftDrawing();
                }
              }
            }}
          />
        </div>
        <div className='relative h-[inherit]'>
          {/* Top Right Floating Toolbar for Roof Drawing */}
          <div className="absolute top-4 right-4 z-[50] flex gap-2">
            <button
              onClick={handleToggleDrawRoof}
              className={`px-4 py-2 rounded-md shadow text-sm font-medium transition-colors ${isDrawingRoof
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                }`}
            >
              {isDrawingRoof ? 'Hủy vẽ Roof' : '✍️ Vẽ Roof mới'}
            </button>
          </div>

          {/* Confirmation Popups */}
          {showDraftReplaceConfirm && (
            <ConfirmationPopup
              title='Replace Existing Draft?'
              message='Loading a new draft image will remove the current one. This action cannot be undone. Do you want to continue?'
              onConfirm={confirmDraftReplace}
              onCancel={() => {
                setPendingDraftItem(null);
                setShowDraftReplaceConfirm(false);
              }}
              confirmLabel='Yes, Replace'
            />
          )}

          {/* Context Menus */}
          {roomCtxMenu.visible &&
            roomCtxMenu.roomId &&
            (() => {
              // Lấy danh sách selected rooms mới nhất từ viewer khi render menu
              const currentSelectedRooms =
                viewerRef.current?.getSelectedRoomsForMerge() ||
                selectedRoomsForMerge;
              // Kiểm tra xem phòng được right-click có trong danh sách selected không
              const isRoomSelected = currentSelectedRooms.includes(
                roomCtxMenu.roomId
              );
              const canMerge =
                currentSelectedRooms.length >= 2 && isRoomSelected;

              return (
                <div
                  className='fixed z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
                  style={{ top: roomCtxMenu.y, left: roomCtxMenu.x }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className='px-3 py-2 text-xs text-gray-500 border-b'>
                    Roof ID: {roomCtxMenu.roomId}
                  </div>
                  <button
                    className='w-full text-left px-3 py-2 hover:bg-gray-100'
                    onClick={() => handleCtxDuplicate(roomCtxMenu.roomId!)}
                  >
                    Duplicate
                  </button>
                  <button
                    className='w-full text-left px-3 py-2 hover:bg-gray-100'
                    onClick={() => handleCtxBringToFront(roomCtxMenu.roomId!)}
                  >
                    Bring to Front
                  </button>
                  <button
                    className='w-full text-left px-3 py-2 hover:bg-gray-100'
                    onClick={() => handleCtxSendToBack(roomCtxMenu.roomId!)}
                  >
                    Send to Back
                  </button>
                  {/* Added wall and delete options */}
                  <button
                    className='w-full text-left px-3 py-2 hover:bg-gray-100'
                    onClick={() => handlesetTrueWallEntity(roomCtxMenu.roomId!)}
                  >
                    Add Wall Mode
                  </button>
                  <button
                    className='w-full text-left px-3 py-2 hover:bg-gray-100'
                    onClick={() => handlesetfallWallEntity(roomCtxMenu.roomId!)}
                  >
                    Remove Wall Mode
                  </button>

                  {isRoomSelected && (
                    <>
                      <div className='border-t my-1'></div>
                      {canMerge && (
                        <button
                          className='w-full text-left px-3 py-2 hover:bg-blue-50 text-blue-600'
                          onClick={handleCtxMergeRoom}
                        >
                          Merge
                        </button>
                      )}
                    </>
                  )}
                  <div className='border-t my-1'></div>
                  <button
                    className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600'
                    onClick={handleDeleteElement}
                  >
                    Delete Roof
                  </button>
                </div>
              );
            })()}
          {/* Unified Element Context Menu for Door/Stair/Equipment/Electrical/Window */}
          {elementCtxMenu.visible &&
            elementCtxMenu.elementId &&
            elementCtxMenu.elementType && (
              <div
                className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
                style={{ top: elementCtxMenu.y, left: elementCtxMenu.x }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className='px-3 py-2 text-xs text-gray-500 border-b'>
                  {getElementDisplayName(elementCtxMenu.elementType)} ID:{' '}
                  {elementCtxMenu.elementId}
                </div>
                <button
                  className='w-full text-left px-3 py-2 hover:bg-gray-100'
                  onClick={handleElementCtxDuplicate}
                >
                  Duplicate {getElementDisplayName(elementCtxMenu.elementType)}
                </button>
                <button
                  className='w-full text-left px-3 py-2 hover:bg-gray-100'
                  onClick={handleElementCtxBringToFront}
                >
                  Bring to Front
                </button>
                <button
                  className='w-full text-left px-3 py-2 hover:bg-gray-100'
                  onClick={handleElementCtxSendToBack}
                >
                  Send to Back
                </button>
                {/* Rotate only for door type */}
                {/* {elementCtxMenu.elementType === 'door' && (
                <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={handleElementCtxRotate}>
                  Rotate
                </button>
              )} */}
              </div>
            )}
          {/* Roof Context Menu */}
          {roofCtxMenu.visible && roofCtxMenu.roofId && (
            <div
              className='fixed z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: roofCtxMenu.y, left: roofCtxMenu.x }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>
                Roof ID: {roofCtxMenu.roofId}
              </div>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600'
                onClick={handleDeleteRoof}
              >
                Delete Roof
              </button>
            </div>
          )}
          {/* Shape Context Menu: Settings for fill, stroke color, fill color, stroke width */}
          {shapeCtxMenu.visible &&
            shapeCtxMenu.shapeId &&
            shapeCtxMenu.shapeData && (
              <div
                className='absolute z-[60] min-w-[280px] rounded-md bg-white shadow-lg border border-gray-200 p-3'
                style={{ top: shapeCtxMenu.y, left: shapeCtxMenu.x }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className='px-2 py-1 text-xs text-gray-500 border-b mb-2'>
                  Shape Settings: {shapeCtxMenu.shapeId.substring(0, 8)}...
                </div>

                {/* Toggle Fill */}
                <div className='mb-3'>
                  <label className='flex items-center gap-2 text-sm'>
                    <input
                      type='checkbox'
                      checked={
                        shapeCtxMenu.shapeData.fill &&
                        shapeCtxMenu.shapeData.fill !== 'transparent'
                      }
                      onChange={(e) => {
                        const currentFloorPlan = floorPlanRef.current;
                        if (!currentFloorPlan || !viewerRef.current) return;

                        const shape = currentFloorPlan.shapes.find(
                          (s) => s.identifier === shapeCtxMenu.shapeId
                        );
                        if (shape) {
                          shape.fill = e.target.checked
                            ? '#e3f2fd'
                            : 'transparent';
                          setShapeCtxMenu((s) => ({
                            ...s,
                            shapeData: { ...s.shapeData, fill: shape.fill },
                          }));
                        }
                      }}
                      className='rounded'
                    />
                    <span>Fill Shape</span>
                  </label>
                </div>

                {/* Stroke Color */}
                <div className='mb-3'>
                  <label className='block text-xs text-gray-600 mb-1'>
                    Stroke Color
                  </label>
                  <div className='flex items-center gap-2'>
                    <input
                      type='color'
                      value={shapeCtxMenu.shapeData.stroke || '#1976d2'}
                      onChange={(e) => {
                        const currentFloorPlan = floorPlanRef.current;
                        if (!currentFloorPlan || !viewerRef.current) return;

                        const shape = currentFloorPlan.shapes.find(
                          (s) => s.identifier === shapeCtxMenu.shapeId
                        );
                        if (shape) {
                          shape.stroke = e.target.value;
                          setShapeCtxMenu((s) => ({
                            ...s,
                            shapeData: { ...s.shapeData, stroke: shape.stroke },
                          }));
                        }
                      }}
                      className='w-10 h-8 rounded border border-gray-300 cursor-pointer'
                    />
                    <input
                      type='text'
                      value={shapeCtxMenu.shapeData.stroke || '#1976d2'}
                      onChange={(e) => {
                        const currentFloorPlan = floorPlanRef.current;
                        if (!currentFloorPlan || !viewerRef.current) return;

                        const shape = currentFloorPlan.shapes.find(
                          (s) => s.identifier === shapeCtxMenu.shapeId
                        );
                        if (shape) {
                          shape.stroke = e.target.value;
                          setShapeCtxMenu((s) => ({
                            ...s,
                            shapeData: { ...s.shapeData, stroke: shape.stroke },
                          }));
                        }
                      }}
                      className='flex-1 px-2 py-1 text-xs border border-gray-300 rounded'
                      placeholder='#1976d2'
                    />
                  </div>
                </div>

                {/* Fill Color */}
                <div className='mb-3'>
                  <label className='block text-xs text-gray-600 mb-1'>
                    Fill Color
                  </label>
                  <div className='flex items-center gap-2'>
                    <input
                      type='color'
                      value={
                        shapeCtxMenu.shapeData.fill &&
                          shapeCtxMenu.shapeData.fill !== 'transparent'
                          ? shapeCtxMenu.shapeData.fill
                          : '#e3f2fd'
                      }
                      onChange={(e) => {
                        const currentFloorPlan = floorPlanRef.current;
                        if (!currentFloorPlan || !viewerRef.current) return;

                        const shape = currentFloorPlan.shapes.find(
                          (s) => s.identifier === shapeCtxMenu.shapeId
                        );
                        if (shape) {
                          shape.fill = e.target.value;
                          setShapeCtxMenu((s) => ({
                            ...s,
                            shapeData: { ...s.shapeData, fill: shape.fill },
                          }));
                        }
                      }}
                      className='w-10 h-8 rounded border border-gray-300 cursor-pointer'
                      disabled={
                        !shapeCtxMenu.shapeData.fill ||
                        shapeCtxMenu.shapeData.fill === 'transparent'
                      }
                    />
                    <input
                      type='text'
                      value={
                        shapeCtxMenu.shapeData.fill &&
                          shapeCtxMenu.shapeData.fill !== 'transparent'
                          ? shapeCtxMenu.shapeData.fill
                          : '#e3f2fd'
                      }
                      onChange={(e) => {
                        const currentFloorPlan = floorPlanRef.current;
                        if (!currentFloorPlan || !viewerRef.current) return;

                        const shape = currentFloorPlan.shapes.find(
                          (s) => s.identifier === shapeCtxMenu.shapeId
                        );
                        if (shape) {
                          shape.fill = e.target.value;
                          setShapeCtxMenu((s) => ({
                            ...s,
                            shapeData: { ...s.shapeData, fill: shape.fill },
                          }));
                        }
                      }}
                      className='flex-1 px-2 py-1 text-xs border border-gray-300 rounded'
                      placeholder='#e3f2fd'
                      disabled={
                        !shapeCtxMenu.shapeData.fill ||
                        shapeCtxMenu.shapeData.fill === 'transparent'
                      }
                    />
                  </div>
                </div>

                {/* Stroke Width */}
                <div className='mb-3'>
                  <label className='block text-xs text-gray-600 mb-1'>
                    Stroke Width: {shapeCtxMenu.shapeData.strokeWidth || 2}
                  </label>
                  <input
                    type='range'
                    min='0.01'
                    max='10'
                    step='0.01'
                    value={shapeCtxMenu.shapeData.strokeWidth || 2}
                    onChange={(e) => {
                      const currentFloorPlan = floorPlanRef.current;
                      if (!currentFloorPlan || !viewerRef.current) return;

                      const newWidth = parseFloat(e.target.value);
                      const shape = currentFloorPlan.shapes.find(
                        (s) => s.identifier === shapeCtxMenu.shapeId
                      );
                      if (shape) {
                        shape.strokeWidth = newWidth;
                        setShapeCtxMenu((s) => ({
                          ...s,
                          shapeData: {
                            ...s.shapeData,
                            strokeWidth: shape.strokeWidth,
                          },
                        }));
                      }
                    }}
                    className='w-full'
                  />
                </div>

                <div className='border-t my-2'></div>
                <button
                  className='w-full text-left px-2 py-2 hover:bg-gray-100 text-red-600 rounded flex items-center gap-2'
                  onClick={() => {
                    handleDeleteElement();
                    setShapeCtxMenu((s) => ({ ...s, visible: false }));
                  }}
                >
                  <span>Delete Shape</span>
                </button>
                {/* Close button */}
                <button
                  className='w-full mt-2 px-3 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded'
                  onClick={() =>
                    setShapeCtxMenu((s) => ({ ...s, visible: false }))
                  }
                >
                  Close
                </button>
              </div>
            )}
          {/* Wall Edit Mode Indicator */}
          {wallEditMode !== EditMode.OFF && (
            <div
              className={cn(
                'absolute top-4 left-1/2 transform -translate-x-1/2 z-50 px-6 py-3 rounded-lg shadow-lg flex items-center gap-3',
                wallEditMode === EditMode.ADD
                  ? 'bg-blue-500 text-white'
                  : 'bg-red-500 text-white'
              )}
            >
              <div className='text-sm opacity-90'>
                {wallEditMode === EditMode.ADD_POINT
                  ? 'Add Point Mode'
                  : wallEditMode === EditMode.ADD
                    ? 'Add Wall Mode'
                    : 'Remove Wall Mode'}
              </div>

              <div className='text-sm opacity-90'>
                {wallEditMode === EditMode.ADD_POINT
                  ? 'Click on walls to add point'
                  : wallEditMode === EditMode.ADD
                    ? 'Click on deleted walls to restore them'
                    : 'Click on walls to delete them'}
              </div>
              <button
                onClick={() => {
                  // Cleanup all wall events trước khi exit
                  // const currentFloorPlan = floorPlanRef.current;
                  // if (currentFloorPlan) {
                  //   const roomEntities = currentFloorPlan.getRoomEntities();
                  //   roomEntities.forEach(room => {
                  //     const walls = room.wallEntities || [];
                  //     walls.forEach(wall => {
                  //       if (wall.konvaLine) {
                  //         wall.konvaLine.off('mouseenter.wallHover');
                  //         wall.konvaLine.off('mouseleave.wallHover');
                  //         wall.konvaLine.off('click.removeWall');
                  //         wall.konvaLine.off('click.addWall');
                  //       }
                  //     });
                  //   });
                  // }
                  // setWallEditMode(null);
                  // wallEditModeRef.current = null;
                  handleEditWall(EditMode.OFF);
                }}
                className='ml-2 px-3 py-1 bg-white/20 hover:bg-white/30 rounded text-sm font-medium'
              >
                Exit
              </button>
            </div>
          )}
          {/* Room Cluster Mode Indicator */}
          {roomClusterMode && (
            <div
              className={cn(
                'absolute top-4 left-1/2 transform -translate-x-1/2 z-50 px-6 py-3 rounded-lg shadow-lg flex items-center gap-3',
                'bg-cyan-500 text-white'
              )}
            >
              <div className='font-semibold'>
                Chế độ chọn cụm phòng đang bật
              </div>
              <button
                onClick={() => {
                  const mergedRoom = viewerRef.current?.createMergedRoom();
                  if (mergedRoom) {
                    console.log(
                      '[RoomCluster] Merged room created successfully'
                    );
                    // Có thể tắt cluster mode sau khi merge thành công
                    // setRoomClusterMode(false);
                    // roomClusterModeRef.current = false;
                  } else {
                    console.warn('[RoomCluster] Failed to create merged room');
                  }
                }}
                className='ml-2 px-3 py-1 bg-green-500 hover:bg-green-600 rounded text-sm font-medium'
              >
                Merge Room
              </button>
              <button
                onClick={() => {
                  setRoomClusterMode(false);
                  roomClusterModeRef.current = false;
                  viewerRef.current?.clearRoomClusterSelection();
                  viewerRef.current?.enableRoomClusterMode(false);
                }}
                className='ml-2 px-3 py-1 bg-white/20 hover:bg-white/30 rounded text-sm font-medium'
              >
                Thoát
              </button>
            </div>
          )}
          <div
            id='2d-container'
            className='absolute top-0 right-0 bottom-0 left-0 h-full bg-[#f1f2f3]'
          ></div>
          <div
            className='absolute bottom-7 flex h-0 w-full items-center justify-between'
            onClick={clearAllSelections}
          >
            <div className='flex flex-1 justify-start gap-2 pl-2'>
              <div className='custom-shadow flex w-fit gap-1 rounded-md bg-white p-1'>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md cursor-pointer'
                      onClick={handleUndo}
                    >
                      <Undo className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side='top'>Undo</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md cursor-pointer'
                      onClick={handleRedo}
                    >
                      <Redo className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side='top'>Redo</TooltipContent>
                </Tooltip>
              </div>
            </div>
            <div className='flex flex-1 justify-center'>
              <div className='custom-shadow flex w-fit gap-1 rounded-md bg-white p-1'>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        selectedRoomId
                          ? 'hover:bg-[#D1DBF0]'
                          : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={() => handleDuplicate()}
                    >
                      <Copy className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Duplicate {!selectedRoomId}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        selectedRoomId
                          ? 'hover:bg-[#D1DBF0]'
                          : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={handleBringToFront}
                    >
                      <BringToFront className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Bring to Front {!selectedRoomId}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        selectedRoomId
                          ? 'hover:bg-[#D1DBF0]'
                          : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={handleSendToBack}
                    >
                      <SendToBack className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Send to Back {!selectedRoomId}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        wallEditMode === EditMode.ADD
                          ? 'bg-blue-500 text-white hover:bg-blue-600'
                          : selectedRoomId
                            ? 'hover:bg-[#D1DBF0]'
                            : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (wallEditMode === EditMode.ADD) {
                          // Exit mode
                          setWallEditMode(EditMode.OFF);
                          wallEditModeRef.current = EditMode.OFF;
                          handleEditWall(EditMode.OFF);
                        } else if (selectedRoomId) {
                          // handlesetTrueWallEntity(selectedRoomId);
                          handleEditWall(EditMode.ADD, selectedRoomId);
                        }
                      }}
                    >
                      <SquarePlus className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    {wallEditMode === EditMode.ADD
                      ? 'Exit Add Wall Mode'
                      : 'Add Wall Mode (Click to activate)'}{' '}
                    {!selectedRoomId &&
                      wallEditMode === EditMode.OFF &&
                      '(Select a room)'}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        wallEditMode === EditMode.REMOVE
                          ? 'bg-red-500 text-white hover:bg-red-600'
                          : selectedRoomId
                            ? 'hover:bg-[#D1DBF0]'
                            : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (wallEditMode === EditMode.REMOVE) {
                          // Exit mode
                          setWallEditMode(EditMode.OFF);
                          wallEditModeRef.current = EditMode.OFF;
                          handleEditWall(EditMode.OFF);
                        } else if (selectedRoomId) {
                          // handlesetfallWallEntity(selectedRoomId);
                          handleEditWall(EditMode.REMOVE, selectedRoomId);
                        }
                      }}
                    >
                      <SquareMinus className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    {wallEditMode === EditMode.REMOVE
                      ? 'Exit Remove Wall Mode'
                      : 'Remove Wall Mode (Click to activate)'}{' '}
                    {!selectedRoomId &&
                      wallEditMode === EditMode.OFF &&
                      '(Select a room)'}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        wallEditMode === EditMode.ADD_POINT
                          ? 'bg-red-500 text-white hover:bg-red-600'
                          : selectedRoomId
                            ? 'hover:bg-[#D1DBF0]'
                            : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (wallEditMode === EditMode.ADD_POINT) {
                          // Exit mode
                          setWallEditMode(EditMode.OFF);
                          wallEditModeRef.current = EditMode.OFF;
                          handleEditWall(EditMode.OFF);
                        } else if (selectedRoomId) {
                          // handlesetcreateDotWallEntity(selectedRoomId);
                          handleEditWall(EditMode.ADD_POINT, selectedRoomId);
                        }
                      }}
                    >
                      <ArrowDownToDot className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    {wallEditMode === EditMode.ADD_POINT
                      ? 'Exit Add Point'
                      : 'Add Point (Click to activate)'}{' '}
                    {!selectedRoomId &&
                      wallEditMode === EditMode.OFF &&
                      '(Select a room)'}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        roomClusterMode
                          ? 'bg-cyan-500 text-white hover:bg-cyan-600'
                          : 'hover:bg-[#D1DBF0]'
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleRoomClusterMode();
                      }}
                    >
                      <Layers className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    {roomClusterMode
                      ? 'Exit Room Cluster Mode'
                      : 'Room Cluster Mode (Click to activate)'}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        selectedElementId
                          ? 'hover:bg-[#D1DBF0]'
                          : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={handleDeleteElement}
                    >
                      <Trash className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Delete{' '}
                    {selectedElementType
                      ? selectedElementType.charAt(0).toUpperCase() +
                      selectedElementType.slice(1)
                      : 'Element'}{' '}
                    {!selectedElementId && '(Select an element)'}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        selectedElementId
                          ? 'hover:bg-[#D1DBF0]'
                          : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={handleRemoveElement}
                    >
                      <Trash2 className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Remove{' '}
                    {selectedElementType
                      ? selectedElementType.charAt(0).toUpperCase() +
                      selectedElementType.slice(1)
                      : 'Element'}{' '}
                    {!selectedElementId && '(Select an element)'}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        selectedElementId
                          ? isElementLocked
                            ? 'bg-amber-100 text-amber-600 hover:bg-amber-200'
                            : 'hover:bg-[#D1DBF0]'
                          : 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={handleToggleLock}
                    >
                      {isElementLocked ? (
                        <Lock className='size-4' />
                      ) : (
                        <Unlock className='size-4' />
                      )}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    {isElementLocked ? 'Unlock Object' : 'Lock Object'}{' '}
                    {!selectedElementId && '(Select an element)'}
                  </TooltipContent>
                </Tooltip>

                <div className='w-px h-6 bg-gray-300 mx-1'></div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className='size-8 flex items-center justify-center rounded-md cursor-pointer hover:bg-[#D1DBF0]'
                      onClick={handleSaveDataToJson}
                    >
                      <Save className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Save to JSON file
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className='size-8 flex items-center justify-center rounded-md cursor-pointer hover:bg-[#D1DBF0]'
                      onClick={handleShowRemovedItems}
                    >
                      <Archive className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Show Removed Items
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
            <div className='flex flex-1 justify-end gap-2 pr-2'>
              <div className='custom-shadow flex w-fit items-center gap-1 rounded-md bg-white p-1'>
                <div
                  className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'
                  onClick={handleZoomOut}
                >
                  <ZoomOut className='size-4' />
                </div>
                <div className='select-auto'>
                  {Math.round(currentZoom * 100)}%
                </div>
                <div
                  className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'
                  onClick={handleZoomIn}
                >
                  <ZoomIn className='size-4' />
                </div>
              </div>
            </div>
            {/* <div className='custom-shadow flex w-fit gap-1 rounded-md bg-white p-1'>
              <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                <Maximize className='size-4' />
              </div>
            </div> */}
          </div>
        </div>
      </div>

      {/* Draft Edit Popup */}
      {isDraftEditMode && (
        <DraftEditPopup
          onClose={() => {
            setIsDraftEditMode(false);
            EventBus.getInstance().emit('drawing-mode-reset');
          }}
        />
      )}

      {/* Draft Calibration Dialog */}
      {calibrationData && (
        <CalibrationPopup
          data={calibrationData}
          onConfirm={(realLength) => {
            EventBus.getInstance().emit('finalize-draft', {
              length: realLength,
            });
            setCalibrationData(null);
          }}
          onCancel={() => setCalibrationData(null)}
        />
      )}

      {/* Merge Error Modal */}
      {mergeErrorModal.visible && (
        <div
          className='fixed inset-0 z-[100] flex items-center justify-center bg-black/50'
          onClick={() => setMergeErrorModal({ visible: false, message: '' })}
        >
          <div
            className='bg-white rounded-lg shadow-lg p-6 max-w-md w-full mx-4'
            onClick={(e) => e.stopPropagation()}
          >
            <div className='mb-4'>
              <h3 className='text-lg font-semibold text-gray-900 mb-2'>
                Thông báo
              </h3>
              <p className='text-sm text-gray-700'>{mergeErrorModal.message}</p>
            </div>
            <div className='flex justify-end'>
              <button
                className='px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 transition-colors'
                onClick={() =>
                  setMergeErrorModal({ visible: false, message: '' })
                }
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Removed Items Panel */}
      <RemovedItemsList
        isOpen={isRemovedItemsPanelOpen}
        onClose={() => setIsRemovedItemsPanelOpen(false)}
        removedItems={floorPlanRef.current?.removedEntities.items || []}
        onRestore={handleRestoreEntity}
        floorPlan={floorPlanRef.current}
      />
    </div>
  );
};

const Page2DWithSuspense = () => (
  <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>Loading...</div>}>
    <Page2D />
  </Suspense>
);

export default Page2DWithSuspense;
