'use client';
import { useEffect, useRef, useState } from 'react';
import Header from './components/Header';
import SidebarLeft from './components/SidebarLeft';
import RoofStyleSelector, { RoofStyle } from './components/RoofStyleSelector';
import ShedRoofDirectionSelector, { ShedRoofDirection } from './components/ShedRoofDirectionSelector';
import Konva from 'konva';
import {
  Copy,
  BringToFront,
  SendToBack,
  SquarePlus,
  SquareMinus,
  Trash,
  ZoomIn,
  ZoomOut,
  Undo,
  Redo,
  Layers,
  Save,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import {
  FloorPlanViewer,
  DrawMode,
  FloorPlan,
  EventBus,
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
  Element,
  BaseItem,
  RoomItem,
  StairItem,
  FittingItem,
  FacilityItem,
  StructureItem,
  ShapeItem,
  removeService,
  RoofHandler, // [ADD]
  RoofEntity, // [ADD]
} from '../../../src';

type FurnitureType = FittingType | StairType | EquipmentType;
import { cn } from '../../lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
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
  // DEFAULT_LEFT_SIDEBAR_ELECTRICAL_LIGHTING_DATA,
  // DEFAULT_LEFT_SIDEBAR_ELECTRICAL_SWITCH_DATA
} from './constants/LeftSidebarData';
import RoofViewer3D from '../3d/components/RoofViewer3D';


const Page2D = () => {
  const viewerRef = useRef<FloorPlanViewer | null>(null);
  const floorPlanRef = useRef<FloorPlan>(new FloorPlan());
  const [gridUnit, setGridUnit] = useState<number>(900); // Changed to match Header default
  // Removed unused scanData state
  const [currentZoom, setCurrentZoom] = useState<number>(1);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  // Removed unused isDrawing state
  const [wallEditMode, setWallEditMode] = useState<'add' | 'remove' | null>(null);
  const wallEditModeRef = useRef<'add' | 'remove' | null>(null);
  const [roomClusterMode, setRoomClusterMode] = useState<boolean>(false);
  const roomClusterModeRef = useRef<boolean>(false);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedElementType, setSelectedElementType] = useState<string | null>(null);
  const roomHandlerInitializedRef = useRef<boolean>(false);


  // [ADD] 3D View State
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [view3DData, setView3DData] = useState<any>(null);

  // [ADD] Context menu state for Room right-click
  const [roomCtxMenu, setRoomCtxMenu] = useState<{ visible: boolean; x: number; y: number; roomId: string | null }>({
    visible: false,
    x: 0,
    y: 0,
    roomId: null,
  });
  const [selectedRoomsForMerge, setSelectedRoomsForMerge] = useState<string[]>([]);
  // [ADD] Context menu state for Door right-click
  const [doorCtxMenu, setDoorCtxMenu] = useState<{ visible: boolean; x: number; y: number; doorId: string | null }>({
    visible: false,
    x: 0,
    y: 0,
    doorId: null,
  });
  // [ADD] Context menu state for Stair right-click
  const [stairCtxMenu, setStairCtxMenu] = useState<{ visible: boolean; x: number; y: number; stairId: string | null }>({
    visible: false,
    x: 0,
    y: 0,
    stairId: null,
  });
  // [ADD] Context menu state for Equipment (BIM/Pillar/Wall) right-click
  const [equipmentCtxMenu, setEquipmentCtxMenu] = useState<{ visible: boolean; x: number; y: number; equipmentId: string | null; equipmentType: string | null }>({
    visible: false,
    x: 0,
    y: 0,
    equipmentId: null,
    equipmentType: null,
  });

  const [isRoofVisible, setIsRoofVisible] = useState(true);

  const handleToggleRoofVisibility = (visible: boolean) => {
    setIsRoofVisible(visible);
    if (viewerRef.current) {
      viewerRef.current.toggleRoofVisibility(visible);
    }
  };

  // [ADD] Context menu state for Roof right-click
  const [roofCtxMenu, setRoofCtxMenu] = useState<{ visible: boolean; x: number; y: number; roofId: string | null; roofEntity: any | null }>({
    visible: false,
    x: 0,
    y: 0,
    roofId: null,
    roofEntity: null
  });

  const handleRemoveRoof = async () => {
    if (!roofCtxMenu.roofId || !floorPlanRef.current) return;

    const roofId = roofCtxMenu.roofId;
    console.log('[Page2D] Removing roof:', roofId);

    // 1. Remove from FloorPlan model
    const roofEntity = floorPlanRef.current.getEntitiesByCategory(Category.ROOF).find(e => e.identifier === roofId);
    if (roofEntity) {
      floorPlanRef.current.removeEntity(roofEntity);
    }

    // [ADD] Remove associated RoofBoundaryEntity
    const roofBoundaryEntities = floorPlanRef.current.getEntitiesByCategory(Category.ROOF_BOUNDARY);
    const boundaryEntities = roofBoundaryEntities.filter((e: any) => e.data?.roofId === roofId);

    boundaryEntities.forEach((boundaryEntity: any) => {
      floorPlanRef.current?.removeEntity(boundaryEntity);
      if (boundaryEntity.group) {
        boundaryEntity.group.destroy();
      }
    });

    // 2. Remove from RoofHandler (Visuals)
    const roofHandler = RoofHandler.getInstance();
    const handlerEntity = roofHandler.getEntity(roofId);
    if (handlerEntity) {
      roofHandler.removeEntity(handlerEntity as RoofEntity);
    }

    // 3. Clear selection and re-render
    roofHandler.clearSelection();
    roofHandler.renderAll();

    if (viewerRef.current) {
      viewerRef.current.render(true);
    }

    // Update UI
    setRoofCtxMenu({ ...roofCtxMenu, visible: false });

    // Emit event (optional, consistent with other entities)
    EventBus.getInstance().emit('roof-deleted', {
      roofId,
      timestamp: Date.now()
    });
  };

  const handleRoofContextMenu = (payload: { roofId: string; roofEntity: any; x: number; y: number; originalEvent: any }) => {
    console.log('[Page2D] Roof context menu:', payload);
    // Hide other menus
    setRoomCtxMenu({ ...roomCtxMenu, visible: false });
    setDoorCtxMenu({ ...doorCtxMenu, visible: false });
    setStairCtxMenu({ ...stairCtxMenu, visible: false });
    setEquipmentCtxMenu({ ...equipmentCtxMenu, visible: false });
    setShapeCtxMenu({ ...shapeCtxMenu, visible: false });

    // Show roof menu
    setRoofCtxMenu({
      visible: true,
      x: payload.x,
      y: payload.y,
      roofId: payload.roofId,
      roofEntity: payload.roofEntity
    });
  };

  // [ADD] Global click listener to close context menus
  // This ensures that clicking outside the context menu (and not on another interactive element that stops propagation) will close it.
  useEffect(() => {
    const handleClick = () => {
      if (roofCtxMenu.visible) {
        setRoofCtxMenu(prev => ({ ...prev, visible: false }));
      }
    };

    window.addEventListener('click', handleClick);
    return () => {
      window.removeEventListener('click', handleClick);
    };
  }, [roofCtxMenu.visible]);


  // [ADD] Modal state for merge error
  const [mergeErrorModal, setMergeErrorModal] = useState<{ visible: boolean; message: string }>({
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

      console.log("SIDEBAR DATA (1)", sidebarData)
      // Start with default data
      const updatedData = [...sidebarData];
      console.log("UPDATED DATA (1)", updatedData)
      // Load data for each category
      for (const category of categories) {
        try {
          const fileName = `${category.toLowerCase()}_menu.json`;
          //console.log(`Loading menu data from ${menuDataUrl + fileName} for category ${category}`);
          const element = await ServiceAPI.getInstance().loadJsonmMenuData(menuDataUrl + fileName, category);

          if (element && element.items) {
            const categoryIndex = updatedData.findIndex(cat => cat.category === category);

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
          console.warn(`Failed to load data for category ${category}, using default:`, error);
        }
      }
      console.log("UPDATED DATA", updatedData)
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



  const [selectedShapeType, setSelectedShapeType] = useState<ShapeItem | null>(null);

  // Roof Style Modal State
  const [isRoofStyleModalOpen, setIsRoofStyleModalOpen] = useState(false);
  const [isShedDirectionModalOpen, setIsShedDirectionModalOpen] = useState(false);
  const [currentDrawnRoofId, setCurrentDrawnRoofId] = useState<string | null>(null);
  const [hasSelectedRoofStyle, setHasSelectedRoofStyle] = useState(false); // Track if roof style has been selected
  const [currentRoofPolygon, setCurrentRoofPolygon] = useState<Array<{ x: number, y: number }> | null>(null); // Store roof polygon points
  const [currentRoofStyle, setCurrentRoofStyle] = useState<RoofStyle | null>(null); // Store selected roof style
  const [currentShedDirection, setCurrentShedDirection] = useState<'down' | 'up' | 'right' | 'left' | null>(null); // Store shed direction
  const [roofOverhang, setRoofOverhang] = useState<number>(400); // Overhang value (mm)
  const [roofRise, setRoofRise] = useState<number>(1000); // Rise value (mm)
  const [roofRun, setRoofRun] = useState<number>(2000); // Run value (mm)

  // Refs for roof settings to ensure fresh values in event handlers
  const roofOverhangRef = useRef(roofOverhang);
  const roofRiseRef = useRef(roofRise);
  const roofRunRef = useRef(roofRun);
  const currentRoofStyleRef = useRef(currentRoofStyle);
  const currentShedDirectionRef = useRef(currentShedDirection);
  const roofBoundariesDataRef = useRef<any>(null); // Store roof boundaries data from event

  // Sync refs with state
  useEffect(() => {
    roofOverhangRef.current = roofOverhang;
  }, [roofOverhang]);

  useEffect(() => {
    roofRiseRef.current = roofRise;
  }, [roofRise]);

  useEffect(() => {
    roofRunRef.current = roofRun;
  }, [roofRun]);

  useEffect(() => {
    currentRoofStyleRef.current = currentRoofStyle;
  }, [currentRoofStyle]);

  useEffect(() => {
    currentShedDirectionRef.current = currentShedDirection;
  }, [currentShedDirection]);

  // Chidori State
  const [hasChidori, setHasChidori] = useState<boolean>(false);
  const hasChidoriRef = useRef(hasChidori);
  useEffect(() => { hasChidoriRef.current = hasChidori; }, [hasChidori]);


  // End add
  useEffect(() => {
    if (roomHandlerInitializedRef.current) return;
    roomHandlerInitializedRef.current = true;

    renderFloorPlan();

    const eventBus = EventBus.getInstance();


    // Listen for grid module changes from Header
    const handleGridModuleChanged = (module: number) => {
      setGridUnit(module);
      if (viewerRef.current) {
        viewerRef.current.setGridUnit(module);
      }
    };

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
            const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
            viewerRef.current?.loadData(
              flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
            );
            viewerRef.current?.render(true);
          }
        } else {
          console.warn('[Page2D] Failed to merge selected rooms (need at least 2 rooms selected)');
        }
      } else {
        console.warn('[Page2D] viewerRef.current is null, cannot merge rooms');
      }
    };

    // Listen for merge failed event
    const handleRoomMergeFailed = (payload: { reason: string; message: string; timestamp: number }) => {
      console.log('[Page2D] Room merge failed:', payload);
      setMergeErrorModal({
        visible: true,
        message: payload.message || 'Các phòng không thể được nối lại. Vui lòng kiểm tra phòng bạn đã chọn.',
      });
    };

    // Handler gộp cho tất cả room merge cases (case1, case2, case3)
    const handleRoomMerged = (payload: {
      case: 'case1' | 'case2' | 'case3'; // Phân biệt loại merge
      roomData: any; // NewFormatItem - phòng mới
      oldRoomData: any[]; // Array NewFormatItem - các phòng cũ
    }) => {
      const caseLabels: Record<string, string> = {
        case1: 'Duplicate JSON room',
        case2: 'Merge JSON rooms',
        case3: 'Oversize detected'
      };

      console.log(`[Page2D] Room merged (${caseLabels[payload.case] || payload.case}):`, {
        case: payload.case,
        newRoomId: payload.roomData?.annotation?.identifier,
        newRoomName: payload.roomData?.annotation?.attributes?.name,
        oldRoomCount: payload.oldRoomData?.length || 0,
        oldRoomIds: payload.oldRoomData?.map((r: any) => r?.annotation?.identifier),
        roomData: payload.roomData,
        oldRoomData: payload.oldRoomData
      });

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
            oldRoomCount: payload.oldRoomData.length
          });
        }
      }
    };

    const handleRoomSelected = (selectedRoomIds: string[]) => {
      const roomId = selectedRoomIds.length > 0 ? selectedRoomIds[0] : null;
      setSelectedRoomId(roomId);
      // Also set selectedElementId and selectedElementType for delete button and other features
      setSelectedElementId(roomId);
      setSelectedElementType(roomId ? 'room' : null);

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
            Perimeter: roomEntity.wallPerimeter.toFixed(2) + 'm'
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
      console.log("this is room deleted:", event)
      setSelectedRoomId(null);
    };
    //  originalRoomId: roomEntity.identifier,
    //   originalRoomName: roomEntity.name,
    //   newRoomId: duplicatedRoomEntity.identifier,
    //   newRoomName: duplicatedRoomEntity.name,
    //   offset: { x: 0, y: 0, z: 0 }, 
    //   timestamp: Date.now(),
    //   roomData: convertEntityToJson(duplicatedRoomEntity),
    const handleRoomDuplicated = (event: {
      originalRoomId: string;
      originalRoomName: string;
      newRoomId: string;
      newRoomName: string;
      offset: { x: number, y: number, z: number },
      timestamp: number,
      roomData: NewFormatItem;
    }) => {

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

    const handleRoomsDragged = (payload: Array<{ roomId: string; delta: { x: number; y: number }; roomData: NewFormatItem }>) => {
      console.log("rooms drag payload:", payload)

    };
    const handleRoomDragged = (payload: { roomData: NewFormatItem, wallsData: NewFormatItem[] }) => {
      const roomId = payload.roomData.annotation?.identifier;
      console.log('[Page2D] [ONCHANGE] room-dragged received', {
        roomId: roomId,
      });

      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;

      // Lấy room ID từ annotation.identifier
      if (!roomId) {
        console.warn('[Page2D] No room ID found in dragged payload');
        return;
      }

      // RoomHandler đã cập nhật transform và walls rồi, chỉ cần reload viewer
      // Reload data từ FloorPlan model và render lại
      const updatedFlattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        updatedFlattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);

      console.log('[Page2D] Room dragged and viewer updated');
    };
    const handleRoomResized = (payload: {
      roomId: string;
      newPolygon: { x: number; y: number }[];
      newCenter: { x: number; y: number };
      newTransform: number[];
      data: NewFormatItem;
      floorPerimeter: number;
      wallPerimeter: number;
      area: number;
      edgeLengths: Array<{ polygon1: { x: number; y: number }; polygon2: { x: number; y: number }; length: number }>;
    }) => {
      console.log('[Page2D] [ONCHANGE] room-resized received', {
        roomId: payload.roomId,
        area: payload.area,
        Perimeter: payload.wallPerimeter.toFixed(2) + 'm',
      });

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
        const updatedFlattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          updatedFlattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);

        console.log('[Page2D] Room resized and viewer updated');
      } else {
        console.warn(`[Page2D] Failed to update room geometry for room: ${payload.roomId}`);
      }
    };

    const handleZoomChanged = (event: { scale: number; percentage: number }) => {
      setCurrentZoom(event.scale);
    };

    // Add by Long
    const handleShapeCreated = (payload: any) => {
      console.log('Shape created:', payload);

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
      setSelectedElementType('shape');
      setShapeCtxMenu({
        visible: true,
        x: payload.left,
        y: payload.top,
        shapeId: payload.shapeId,
        shapeData: payload.shapeData,
      });
    };
    const handleShapeUpdateProperty = (payload: { id: string; properties: Record<string, any>; shapeData: NewFormatItem }) => {
      console.log('[SHAPE] Updating property:', payload);
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan) return;

      // 1. Update the Source of Truth (FloorPlan Model)
      // We assume floorPlanRef.current has a 'shapes' array.
      const shape = currentFloorPlan.shapes?.find((s: any) => s.id === payload.id);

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
      shapeData: NewFormatItem
    }) => {
      console.log('[SHAPE] Shape transformed:', payload);
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan) return;

      // Find the shape in the FloorPlan model
      // We assume 'shapes' exists on your FloorPlan class based on previous context
      const shape = currentFloorPlan.shapes?.find((s: any) => s.id === payload.shapeId);

      if (shape) {
        // Update geometric properties
        shape.x = payload.transform.x;
        shape.y = payload.transform.y;
        shape.rotation = payload.transform.rotation;
        shape.scaleX = payload.transform.scaleX;
        shape.scaleY = payload.transform.scaleY;


      } else {
        console.warn('[SHAPE] Shape not found for transform update:', payload.shapeId);
      }
    };
    const handleShapeDragged = (payload: { shapeId: string; newPosition: { x: number; y: number }, shapeData: NewFormatItem }) => {
      console.log('[SHAPE] Shape dragged:', payload);
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan) return;

      const shape = currentFloorPlan.shapes?.find((s: any) => s.id === payload.shapeId);

      if (shape) {
        shape.x = payload.newPosition.x;
        shape.y = payload.newPosition.y;
      }
    };
    eventBus.on('shape-dragged', handleShapeDragged);
    eventBus.on('shape-transformed', handleShapeTransformed);
    eventBus.on('shape-context-menu', handleShapeContextMenu);
    eventBus.on('shape-update-property', handleShapeUpdateProperty);
    // [ADD] Roof context menu listener
    eventBus.on('roof-context-menu', handleRoofContextMenu);

    // Listen for roof boundaries drawn event to capture data for 3D
    const handleRoofBoundariesDrawn = (data: any) => {
      console.log('[Page2D] Roof boundaries data received:', data);
      roofBoundariesDataRef.current = data;
    };
    eventBus.on('roof-boundaries-drawn', handleRoofBoundariesDrawn);

    // Add by Long - 3D view request handler
    const handleRequest3dView = () => {
      console.log('[Page2D] ========== REQUEST 3D VIEW START ==========');
      console.log('[Page2D] floorPlanRef.current exists:', !!floorPlanRef.current);
      console.log('[Page2D] viewerRef.current exists:', !!viewerRef.current);

      if (floorPlanRef.current) {
        // Get flattened data
        // note: getFlattenedActiveElementsForViewer might return complex objects. 
        // For a proper 3D view, we might need to serialize more carefully or use a shared store.
        // For now, we try to grab what we can.

        try {
          // Get flattened data
          const floorPlanData = floorPlanRef.current.getFlattenedActiveElementsForViewer();
          console.log('[Page2D] Floor plan data extracted:', {
            hasRooms: !!floorPlanData?.rooms,
            roomsCount: floorPlanData?.rooms?.length || 0,
            hasWalls: !!floorPlanData?.walls,
            wallsCount: floorPlanData?.walls?.length || 0
          });

          // Extract roof boundary data from FloorPlan model for ALL roofs
          const roofBoundariesArray: any[] = [];

          if (floorPlanRef.current) {
            const roofBoundaries = floorPlanRef.current.getEntitiesByCategory(Category.ROOF_BOUNDARY);
            const roofs = floorPlanRef.current.getEntitiesByCategory(Category.ROOF);

            console.log(`[Page2D] Found ${roofBoundaries.length} roof boundaries and ${roofs.length} roofs`);

            roofBoundaries.forEach((entity: any) => { // Cast to any or RoofBoundaryEntity
              const boundary = entity as any; // RoofBoundaryEntity
              const data = boundary.data;
              if (!data) return;

              // Find corresponding roof entity to get settings
              const roofEntity = roofs.find((r: any) => r.identifier === data.roofId) as any;

              // Helper to format lines
              const formatLines = (lines: any[]) => lines ? lines.map((l: any) => ({
                points: l.points,
                stroke: l.stroke,
                start: { x: l.points[0], y: l.points[1] }, // Helper for 3D
                end: { x: l.points[2], y: l.points[3] }
              })) : [];

              const boundaryPayload = {
                roofId: data.roofId,
                style: roofEntity?.roofStyle || 'flat',
                overhang: roofEntity?.overhang || 400,
                shedDirection: roofEntity?.shedDirection || 'up',
                run: roofEntity?.pitch || roofRunRef.current, // Use global ref (current UI value) if entity missing
                rise: roofEntity?.rise || roofRiseRef.current, // Explicitly add rise with fallback
                hasChidori: roofEntity?.hasChidori || hasChidoriRef.current,
                // Note: RoofEntity has pitch, but previously we used roofRunRef. Default to 300 if missing.
                // Actually, let's use global ref values if entity values are missing (backward compat)
                // or just rely on what we have.
                redLine: data.redLine ? { points: data.redLine.points, stroke: '#FF1744' } : null,
                blueLine: data.blueLine ? { points: data.blueLine.points, stroke: '#00BFFF' } : null,
                ridgeLine: data.ridgeLine ? {
                  points: data.ridgeLine.points,
                  stroke: '#00C853',
                  start: { x: data.ridgeLine.points[0], y: data.ridgeLine.points[1] },
                  end: { x: data.ridgeLine.points[2], y: data.ridgeLine.points[3] }
                } : null,
                hipLines: data.hipLines ? formatLines(data.hipLines) : [],
                faces: data.faces || [],
                offsetPolygon: data.redLine ? chunkPoints(data.redLine.points) : [],
                polygon: data.blueLine ? chunkPoints(data.blueLine.points) : []
              };

              roofBoundariesArray.push(boundaryPayload);
            });
          }

          // Fallback legacy support (keep single logic if array is empty but ref exists)
          if (roofBoundariesArray.length === 0 && roofBoundariesDataRef.current) {
            const legacyData = roofBoundariesDataRef.current;
            // Check if the roof actually exists in the floor plan
            // If the roof was deleted, this ref might still hold stale data
            const roofExists = floorPlanRef.current.getEntitiesByCategory(Category.ROOF).some(r => r.identifier === legacyData.roofId);

            if (roofExists) {
              console.log('[Page2D] Using legacy roofBoundariesDataRef fallback for 3D view');

              // Ensure necessary fields are present or defaulted
              const enrichedLegacyData = {
                ...legacyData,
                roofId: legacyData.roofId || 'legacy-roof-fallback',
                style: legacyData.style || currentRoofStyleRef.current || 'flat',
                overhang: legacyData.overhang || roofOverhangRef.current || 400,
                shedDirection: legacyData.shedDirection || currentShedDirectionRef.current || 'up',
                run: legacyData.run || roofRunRef.current || 300,
                rise: legacyData.rise || roofRiseRef.current || 100,
                hasChidori: legacyData.hasChidori || hasChidoriRef.current || false,
                // Ensure lines are in the expected format for RoofViewer3D if coming from event
                // Event data might have { start, end } but missing points array for ridge/hip
                // We construct points from start/end if missing to prevent 3D viewer crash
                ridgeLine: legacyData.ridgeLine && !legacyData.ridgeLine.points
                  ? { ...legacyData.ridgeLine, points: [legacyData.ridgeLine.start.x, legacyData.ridgeLine.start.y, legacyData.ridgeLine.end.x, legacyData.ridgeLine.end.y] }
                  : legacyData.ridgeLine,
                hipLines: legacyData.hipLines
                  ? legacyData.hipLines.map((l: any) => !l.points && l.start && l.end
                    ? { ...l, points: [l.start.x, l.start.y, l.end.x, l.end.y] }
                    : l)
                  : []
              };

              roofBoundariesArray.push(enrichedLegacyData);
            } else {
              console.warn('[Page2D] Stale legacy roof data detected (roof deleted), ignoring fallback.');
            }
          }

          // Helper for point chunking
          function chunkPoints(flatArray: number[]) {
            const points = [];
            for (let i = 0; i < flatArray.length; i += 2) {
              points.push({ x: flatArray[i], y: flatArray[i + 1] });
            }
            return points;
          }

          let finalFloorPlanData = floorPlanData;
          // Ensure all roofs are in finalFloorPlanData.rooms
          if (roofBoundariesArray.length > 0) {
            if (!finalFloorPlanData.rooms) finalFloorPlanData.rooms = [];

            roofBoundariesArray.forEach(rb => {
              // Check if already exists
              const exists = finalFloorPlanData.rooms.some((r: any) => r.id === rb.roofId);
              if (!exists) {
                finalFloorPlanData.rooms.push({
                  id: rb.roofId,
                  name: 'Roof',
                  polygon: rb.polygon,
                  isRoof: true,
                  attributes: { isRoof: true }
                } as any);
              }
            });
          }

          const exportPayload = {
            floorPlan: finalFloorPlanData,
            roofSettings: {
              overhang: roofOverhangRef.current,
              run: roofRunRef.current,
              rise: roofRiseRef.current,
              style: currentRoofStyleRef.current,
              shedDirection: currentShedDirectionRef.current,
              hasChidori: hasChidoriRef.current,
              gridUnit: gridUnit
            },
            roofBoundaries: roofBoundariesArray.length > 0 ? roofBoundariesArray[0] : null, // Legacy: first one
            roofBoundariesArray: roofBoundariesArray // New: all of them
          };

          console.log('[Page2D] Export payload prepared:', {
            hasFloorPlan: !!exportPayload.floorPlan,
            roofSettings: exportPayload.roofSettings,
            hasRoofBoundaries: !!exportPayload.roofBoundaries
          });

          // Simple cyclic safe stringify
          const json = JSON.stringify(exportPayload, (key, value) => {
            if (key === 'parent' || key === 'children') return undefined; // Avoid some circular deps
            return value;
          });

          console.log('[Page2D] JSON stringified, length:', json.length);

          // console.log('[Page2D] ✅ Saved floor plan and roof data to sessionStorage');
          // console.log('[Page2D] Verify saved data:', sessionStorage.getItem('floorPlanData')?.substring(0, 100));

          // window.location.href = '/3d';

          // [MOD] Toggle View Mode instead of navigation
          setView3DData(exportPayload);
          setViewMode('3d');

        } catch (e) {
          console.error('[Page2D] ❌ Failed to serialize floor plan data:', e);
          console.error('[Page2D] Error stack:', (e as Error).stack);
          // Still navigate but with no data
          // window.location.href = '/3d';
        }
      } else {
        console.warn('[Page2D] ⚠️ No floor plan reference available, navigating without data');
        // window.location.href = '/3d';
        setViewMode('3d'); // Try anyway?
      }
      console.log('[Page2D] ========== REQUEST 3D VIEW END ==========');
    };
    eventBus.on('request-3d-view', handleRequest3dView);

    const handleRequest2dView = () => {
      console.log('[Page2D] Received request-2d-view');
      setViewMode('2d');
      // Optional: Trigger a resize event to ensure 2D canvas is sized correctly if needed
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 100);
    };
    eventBus.on('request-2d-view', handleRequest2dView);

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

      if (currentMode === 'add') {
        // Add/restore the wall
        console.log("add walled")
        const success = currentFloorPlan.addWall(payload.wallId);
        if (success) {
          const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
          viewerRef.current?.loadData(
            flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
          );
          viewerRef.current?.render(true);
        }
      } else if (currentMode === 'remove') {
        // Remove/delete the wall
        console.log("remove walled")
        const success = currentFloorPlan.removeWall(payload.wallId);
        if (success) {
          const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
          viewerRef.current?.loadData(
            flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
          );
          viewerRef.current?.render(true);
        }
      }
    };
    const handleRoomCreated = (payload: any) => {
      console.log('Room created:', payload);

      // Check if created room is actually a roof
      if (payload.isRoof) {
        console.log('[ROOF] Roof created, triggering style selector');
        setCurrentDrawnRoofId(payload.roomId);

        // Extract polygon points from room entity
        if (payload.roomEntity?.polygon) {
          setCurrentRoofPolygon(payload.roomEntity.polygon);
          console.log('[ROOF] Saved polygon points:', payload.roomEntity.polygon);
        }

        setIsRoofStyleModalOpen(true);
      }

      // Select room if roomId is provided
      if (payload.roomId) {
        setSelectedRoomId(payload.roomId);
        console.log('[FLOW MỚI] Room selected:', payload.roomId);
      }

      // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    };

    // Handle structure (wall/pillar) creation
    const handleStructureCreated = (payload: any) => {
      console.log('Structure created:', payload);
      // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    };

    // Handle furniture creation (unified for all furniture types)
    const handleFacilityCreated = (payload: any) => {
      console.log('[FACILITY] Facility created:', payload);

      const category = payload.category;
      const entityId = payload.entityId;
      const entityData = payload.entityData;

      // Xử lý riêng cho stair
      if (category === 'stair' || category === Category.STAIR) {
        // Log giống như Room created để hiển thị đầy đủ object trong console
        console.log('Stair created:', {
          stairEntity: payload.entityData,
          stairId: entityId,
          category: category,
          stairData: entityData,
          payload: payload
        });

        // Log JSON string để kiểm tra format
        console.log('[STAIR] Stair JSON:', JSON.stringify(entityData, null, 2));

        // Reload và render lại để hiển thị stair mới
        const currentFloorPlan = floorPlanRef.current;
        if (currentFloorPlan && viewerRef.current) {
          const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();

          // Kiểm tra stair có trong flattenedData không
          const stairInFurniture = flattenedData.furniture?.find((f: any) =>
            (f.id === entityId || f.identifier === entityId) && f.type === 'stair'
          );
          console.log('[STAIR] Stair in flattenedData:', {
            found: !!stairInFurniture,
            stairData: stairInFurniture,
            totalFurniture: flattenedData.furniture?.length || 0
          });

          viewerRef.current.loadData(
            flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
          );
          viewerRef.current.render(true);
          console.log('[STAIR] Stair created and viewer updated');
        }
      }

      // Xử lý riêng cho door
      if (category === 'door' || category === Category.DOOR) {
        // Log giống như Room created để hiển thị đầy đủ object trong console
        console.log('Door created:', {
          doorEntity: payload.entityData,
          doorId: entityId,
          category: category,
          doorData: entityData,
          payload: payload
        });

        // Log JSON string để kiểm tra format
        console.log('[DOOR] Door JSON:', JSON.stringify(entityData, null, 2));
      }

      // Xử lý riêng cho opening
      if (category === 'opening' || category === Category.OPENING) {
        // Log giống như Room created để hiển thị đầy đủ object trong console
        console.log('Opening created:', {
          openingEntity: payload.entityData,
          openingId: entityId,
          category: category,
          openingData: entityData,
          payload: payload
        });

        // Log JSON string để kiểm tra format
        console.log('[OPENING] Opening JSON:', JSON.stringify(entityData, null, 2));
      }

      // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    };

    const handleFacilityDragged = (payload: any) => {
      console.log('Facility dragged:', payload);
      // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    };
    const handleFacilityResized = (payload: any) => {
      console.log('Facility resized:', payload);
      // Update floor plan state if needed (logic is now handled in FloorPlanViewer)
    };

    const handleFacilityDataChanged = (payload: any) => {
      console.log('Facility data changed:', payload);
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
    const handleFurnitureDragged = (payload: { id: string; x: number; y: number; door?: FurnitureData; roomId?: string | null; rotation?: number; type?: string }) => {
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      console.log("Furniture drag:", payload.door)
      // First, find the furniture item in furniture list to get its type
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      let furnitureItem = null;
      if (!payload.roomId) {
        furnitureItem = flattenedData.furniture.find(
          (item: any) => item.identifier === payload.id || item.id === payload.id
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
        const updatedFlattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          updatedFlattenedData as Parameters<typeof viewerRef.current.loadData>[0]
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
      console.log(furnitureType)
      const category = payload.furnitureData?.category;

      // Categories are stored in different arrays:
      // - equipment, electrical, ventilation_equipment → stairs array
      // - window → openings array (same as door)
      // - structure → walls array (same as wall)
      if (furnitureType === 'stair' ||
        category === 'equipment' ||
        category === 'electrical' ||
        category === 'ventilation_equipment') {
        // TODO: Tất cả đã được quản lý trong entities
        // const stair = currentFloorPlan.stairs.find(...)
        found = true;
      } else if (furnitureType === 'door' || furnitureType === 'opening' || category === 'window') {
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
        console.log('[PAGE RESIZE] Image furniture resized (equipment/electrical/object/etc):', {
          id: payload.id,
          type: furnitureType,
          width: payload.width,
          height: payload.height,
        });
      }

      if (found) {
        // Reload và render lại nếu là stair, door, bim, pillar, wall, hoặc các category khác có trong FloorPlan model
        // Các image furniture khác không cần reload vì chúng không có trong FloorPlan model
        const category = payload.furnitureData?.category;
        if (furnitureType === 'stair' || furnitureType === 'door' || furnitureType === 'opening' ||
          furnitureType === 'bim' || furnitureType === 'pillar' || furnitureType === 'wall' ||
          category === 'equipment' ||
          category === 'electrical' ||
          category === 'ventilation_equipment' ||
          category === 'window' ||
          category === 'structure') {
          console.log('[PAGE RESIZE] Furniture resized - reloading and rendering');
          // Reload data from updated FloorPlan model and render
          const updatedFlattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();

          // Log the door data in flattened furniture array
          const doorInFurniture = updatedFlattenedData.furniture.find(
            (f: any) => (f.id === payload.id || f.identifier === payload.id) && f.type === 'door'
          );
          if (doorInFurniture) {
            console.log('[PAGE RESIZE] Door in flattened furniture array:', {
              id: doorInFurniture.id,
              x: doorInFurniture.x,
              y: doorInFurniture.y,
              width: doorInFurniture.width,
              transform: doorInFurniture.transform ? doorInFurniture.transform.slice(12, 15) : 'none',
            });
          }

          viewerRef.current.loadData(
            updatedFlattenedData as Parameters<typeof viewerRef.current.loadData>[0]
          );
          // Use render without drawAll to avoid recreating everything
          // Just update the data and redraw
          viewerRef.current.render(true);

          console.log('[PAGE RESIZE] Render completed');
        }
      } else {
        console.warn(`Furniture ${payload.id} not found in ${furnitureType} array`);
      }
    };

    // Handle furniture selection (unified for all furniture types)
    // Giống room-selection-changed của room
    const handleFurnitureSelected = (payload: { id: string | null; type: string | null, data: any | null }) => {
      console.log('Furniture selected:', payload);

      // Clear selection if id is null (when clicking outside)
      if (!payload.id || !payload.type) {
        setSelectedElementId(null);
        setSelectedElementType(null);
        setSelectedRoomId(null);
        return;
      }

      setSelectedElementId(payload.id);
      // Type cast payload.type to valid elementType

      setSelectedElementType(payload.type);

      // Update old selectedRoomId for backward compatibility
      setSelectedRoomId(null);

      // Hiển thị context menu khi click/select door
      if (payload.type === 'door' && payload.data) {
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

        setDoorCtxMenu({
          visible: true,
          x: menuX,
          y: menuY,
          doorId: payload.id
        });
      }
    };

    // Handle unified entity-selected event for all entities
    const handleEntitySelected = (payload: {
      entityId: string;
      entityData: NewFormatItem;
      category: Category;
      parentEntity: NewFormatItem | null;
    }) => {
      console.log('Entity selected:', payload);

      // Map category to element type
      let elementType: string | null = null;
      switch (payload.category) {
        case Category.ROOM:
          elementType = 'room';
          setSelectedRoomId(payload.entityId);

          // Log thông tin chu vi khi click vào room (chỉ console.log, không hiển thị alert)
          if (floorPlanRef.current) {
            const roomEntities = floorPlanRef.current.getRoomEntities();
            const roomEntity = roomEntities.find((re) => re.identifier === payload.entityId);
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
                Perimeter: roomEntity.wallPerimeter.toFixed(2) + 'm'
              });

              // Emit/log thông tin segments nếu có edgeLengths
              if (roomEntity.edgeLengths && roomEntity.edgeLengths.length > 0) {
                const segments = roomEntity.edgeLengths.map(edge => ({
                  startPoint: { x: edge.polygon1.x, y: edge.polygon1.y },
                  endPoint: { x: edge.polygon2.x, y: edge.polygon2.y },
                  length: edge.length
                }));
                const totalSegmentsLength = segments.reduce((sum, seg) => sum + seg.length, 0);

                console.log('[ROOM SELECTED] Thông tin segments:', {
                  roomId: payload.entityId,
                  roomName: roomEntity.name,
                  segmentsCount: segments.length,
                  totalSegmentsLength: totalSegmentsLength.toFixed(2) + 'm',
                  segments: segments.map(seg => ({
                    startPoint: seg.startPoint,
                    endPoint: seg.endPoint,
                    length: seg.length.toFixed(2) + 'm'
                  }))
                });

                // Emit event room-segments-changed để handler có thể xử lý
                eventBus.emit('room-segments-changed', {
                  roomId: payload.entityId,
                  roomName: roomEntity.name,
                  segments: segments
                });
              }
            }
          }
          break;
        case Category.FITTING:
        case Category.DOOR:
        case Category.OPENING:
          elementType = 'door';
          // Hiển thị context menu khi click/select door
          if (viewerRef.current) {
            const stage = viewerRef.current.getStage();
            if (stage) {
              const element = stage.findOne(`#${payload.entityId}`);
              let menuX = 0;
              let menuY = 0;

              if (element) {
                const box = element.getClientRect();
                menuX = box.x + box.width / 2;
                menuY = box.y + box.height / 2;
              } else {
                // Nếu không tìm thấy element, sử dụng center của viewport
                const container = document.getElementById('2d-container');
                if (container) {
                  const rect = container.getBoundingClientRect();
                  menuX = rect.left + rect.width / 2;
                  menuY = rect.top + rect.height / 2;
                }
              }

              setDoorCtxMenu({
                visible: true,
                x: menuX,
                y: menuY,
                doorId: payload.entityId
              });
            }
          }
          break;
        case Category.WINDOW:
          elementType = 'window';
          break;
        case Category.STAIR:
          elementType = 'stair';
          break;
        case Category.OBJECT:
          elementType = 'object';
          break;
        case Category.EQUIPMENT:
          elementType = 'equipment';
          break;
        case Category.ELECTRICAL:
          elementType = 'electrical';
          break;
        case Category.VENTILATION_EQUIPMENT:
          elementType = 'ventilation_equipment';
          break;
        case Category.SHAPE:
          elementType = 'shape';
          break;
        case Category.STRUCTURE:
          elementType = 'structure';
          break;
        default:
          elementType = null;
      }

      setSelectedElementId(payload.entityId);
      setSelectedElementType(elementType);

      // Only set selectedRoomId for room, otherwise clear it
      if (payload.category !== Category.ROOM) {
        setSelectedRoomId(null);
      }
    };

    // Listen for selection changes
    type SelectionChangedPayload = { elementId: string | null; elementType: string | null };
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
    const handleRoomContextMenu = (payload: { roomId: string; top: number; left: number, roomData: NewFormatItem }) => {
      const roomEntities = floorPlanRef.current.getRoomEntities();
      const roomEntity = roomEntities.find((re) => re.identifier === payload.roomId);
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
        console.log('[ROOM] Context menu - Selected rooms for merge:', selectedRooms);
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
    const handleRoomsColorChanged = (payload: { roomIds: string[]; color: string; timestamp: number }) => {
      setSelectedRoomsForMerge(payload.roomIds);
    };

    // [ADD] Global click to hide context menu
    const handleGlobalClick = () => {
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      setDoorCtxMenu((s) => ({ ...s, visible: false }));
      setStairCtxMenu((s) => ({ ...s, visible: false }));
      setEquipmentCtxMenu((s) => ({ ...s, visible: false }));
      setShapeCtxMenu((s) => ({ ...s, visible: false })); // Thêm dòng này
    };

    eventBus.on('grid-module-changed', handleGridModuleChanged);
    eventBus.on('merge-selected-rooms-requested', handleMergeSelectedRoomsRequested);
    eventBus.on('room-selection-changed', handleRoomSelected);
    eventBus.on('room-deleted', handleRoomDeleted);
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
      const totalSegmentsLength = payload.segments.reduce((sum, seg) => sum + seg.length, 0);

      console.log('[Page2D] [ONCHANGE] room-wall-perimeter-changed received', {
        roomId: payload.roomId,
        roomName: payload.roomName,
        segmentsCount: payload.segments.length,
        totalSegmentsLength: totalSegmentsLength.toFixed(2) + 'm',
        Perimeter: payload.wallPerimeter.toFixed(2) + 'm',
        segments: payload.segments.map(seg => ({
          startPoint: seg.startPoint,
          endPoint: seg.endPoint,
          length: seg.length.toFixed(2) + 'm'
        }))
      });
    };

    // Handler cho chu vi floor (floorPerimeter)
    const handleRoomFloorPerimeterChanged = (payload: {
      roomId: string;
      roomName: string;
      floorPerimeter: number;
    }) => {
      console.log('[Page2D] [ONCHANGE] room-floor-perimeter-changed received', {
        roomId: payload.roomId,
        roomName: payload.roomName,
        Perimeter: payload.floorPerimeter.toFixed(2) + 'm'
      });
    };

    eventBus.on('room-wall-perimeter-changed', handleRoomWallPerimeterChanged);
    eventBus.on('room-floor-perimeter-changed', handleRoomFloorPerimeterChanged);

    // Handler cho room-segments-changed (nếu có event này được emit)
    const handleRoomSegmentsChanged = (payload: {
      roomId: string;
      roomName: string;
      segments: Array<{
        startPoint: { x: number; y: number };
        endPoint: { x: number; y: number };
        length: number;
      }>;
    }) => {
      // Tính tổng độ dài các segment
      const totalSegmentsLength = payload.segments.reduce((sum, seg) => sum + seg.length, 0);

      console.log('[Page2D] [ONCHANGE] room-segments-changed received', {
        roomId: payload.roomId,
        roomName: payload.roomName,
        segmentsCount: payload.segments.length,
        totalSegmentsLength: totalSegmentsLength.toFixed(2) + 'm',
        segments: payload.segments.map(seg => ({
          startPoint: seg.startPoint,
          endPoint: seg.endPoint,
          length: seg.length.toFixed(2) + 'm'
        }))
      });
    };
    eventBus.on('room-segments-changed', handleRoomSegmentsChanged);

    eventBus.on('structure-created', handleStructureCreated);//TODO
    // eventBus.on('furniture-created', handleFurnitureCreated);
    eventBus.on('facility-data-changed', handleFacilityDataChanged);
    eventBus.on('furniture-dragged', handleFurnitureDragged); //TODO
    eventBus.on('furniture-resized', handleFurnitureResized); //TODO
    eventBus.on('furniture-selected', handleFurnitureSelected); //TODO
    eventBus.on('selection-changed', handleSelectionChanged);
    // Listen for unified entity-selected event (with entityData converted to JSON)
    eventBus.on('entity-selected', handleEntitySelected);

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
        container: payload.container ? {
          roomId: payload.container.identifier,
          roomName: payload.container.name,
          roomArea: payload.container.areaSquareMeters,
        } : null,
      });

      // TODO: Xử lý logic khi detect được container
      // Ví dụ: Update parentIdentifier trong database, update UI, etc.
    };

    eventBus.on('entity-container-detected', handleEntityContainerDetected);
    eventBus.on('room-context-menu', handleRoomContextMenu);
    eventBus.on('rooms-color-changed', handleRoomsColorChanged);

    // Handle clear-all-other-selections event to clear selections from other handlers
    const handleClearAllOtherSelections = (payload: { handlerId: string; excludeHandler: string }) => {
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

      handlers.forEach(handler => {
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
    const handleDoorContextMenu = (payload: { openingId: string; openingData: unknown; top: number; left: number }) => {
      // Log door info to console for debugging/requested output
      console.log('[DOOR] Door context menu:', {
        doorId: payload.openingId,
        data: payload.openingData,
      });

      setSelectedElementId(payload.openingId);
      setSelectedElementType('door');
      setDoorCtxMenu({ visible: true, x: payload.left, y: payload.top, doorId: payload.openingId });
    };
    eventBus.on('opening-context-menu', handleDoorContextMenu);//TODO

    // [ADD] Show fitting (door/window) context menu on right-click
    const handleFittingContextMenu = (payload: { fittingId: string; fittingData: unknown; top: number; left: number }) => {
      const fittingData = payload.fittingData as any;
      const category = fittingData?.category || 'fitting';

      // Determine if it's a door or window based on category
      const isWindow = category === 'window' || category === Category.WINDOW;
      const elementType = isWindow ? 'window' : 'door';

      console.log('[FITTING] Fitting context menu:', {
        fittingId: payload.fittingId,
        category: category,
        elementType: elementType,
        data: fittingData,
      });

      setSelectedElementId(payload.fittingId);
      setSelectedElementType(elementType);
      setDoorCtxMenu({ visible: true, x: payload.left, y: payload.top, doorId: payload.fittingId });
    };
    eventBus.on('fitting-context-menu', handleFittingContextMenu);

    // [ADD] Show stair context menu on right-click
    const handleStairContextMenu = (payload: { stairId: string; stairData: unknown; top: number; left: number }) => {
      console.log('[STAIR] Stair context menu:', {
        stairId: payload.stairId,
        data: payload.stairData,
      });

      setSelectedElementId(payload.stairId);
      setSelectedElementType('stair');
      setStairCtxMenu({ visible: true, x: payload.left, y: payload.top, stairId: payload.stairId });
    };
    eventBus.on('stair-context-menu', handleStairContextMenu);//TODO

    // [ADD] (lý do thay đổi: thêm context menu handler cho equipment - BIM/Pillar/Wall)
    // Chức năng: hiển thị context menu khi right-click vào equipment (bim, pillar, wall)
    // Lý do: cung cấp menu ngữ cảnh để thực hiện các hành động như duplicate, bring/send, delete
    const handleEquipmentContextMenu = (payload: { id: string; type: string; furnitureData: unknown; top: number; left: number }) => {
      // Chỉ xử lý cho bim, pillar, wall
      if (payload.type !== 'bim' && payload.type !== 'pillar' && payload.type !== 'wall') {
        return;
      }

      console.log('[EQUIPMENT] Equipment context menu:', {
        id: payload.id,
        type: payload.type,
        data: payload.furnitureData,
      });

      setSelectedElementId(payload.id);
      setSelectedElementType(payload.type);
      setEquipmentCtxMenu({
        visible: true,
        x: payload.left,
        y: payload.top,
        equipmentId: payload.id,
        equipmentType: payload.type,
      });
    };
    eventBus.on('furniture-context-menu', handleEquipmentContextMenu);//TODO

    // [ADD] (lý do thay đổi: xử lý duplicate equipment - BIM/Pillar/Wall)
    // Chức năng: thêm equipment đã duplicate vào FloorPlan model
    // Lý do: đảm bảo equipment duplicate được lưu vào model để có thể render và quản lý
    const handleEquipmentDuplicated = (payload: { equipmentId: string; equipmentType: string; clonedEquipment: any }) => {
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
        const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);
      }
    };
    eventBus.on('equipment-duplicated', handleEquipmentDuplicated);//TODO

    // [ADD] (lý do thay đổi: xử lý duplicate stair)
    // Chức năng: thêm stair đã duplicate vào FloorPlan model
    // Lý do: đảm bảo stair duplicate được lưu vào model để có thể render và quản lý
    const handleStairDuplicated = (payload: { stairId: string; clonedStair: any }) => {
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !payload.clonedStair) return;

      // TODO: Tất cả đã được quản lý trong entities, không cần addStair nữa
      // currentFloorPlan.addStair(payload.clonedStair);

      // Reload and render
      if (viewerRef.current) {
        const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);
      }
    };
    eventBus.on('stair-duplicated', handleStairDuplicated);//TODO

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
        stairData: payload.stair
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

      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;

      // Log thông tin stair được tạo
      console.log('[STAIR] Stair created details:', {
        stairId: payload.stair?.identifier || payload.stair?.id,
        stairName: payload.stair?.name,
        stairType: payload.stairType,
        width: payload.width,
        height: payload.height,
        stairData: payload.stair
      });

      // Reload và render lại để hiển thị stair mới
      // Stair đã được xử lý trong FloorPlanViewer thông qua unified flow
      // Chỉ cần reload và render lại
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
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
        stairData: payload.stair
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
        roomEntity: payload.roomEntity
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
        windowData: payload.window
      });
    };
    eventBus.on('window-moved', handleWindowMoved);

    // [ADD] Handler cho window-resized event
    const handleWindowResized = (payload: {
      id: string;
      window: any;
      roomEntity: any | null;
    }) => {
      console.log('[WINDOW] Window resized:', {
        windowId: payload.id,
        windowData: payload.window,
        roomEntity: payload.roomEntity
      });
    };
    eventBus.on('window-resized', handleWindowResized);

    // [ADD] Handler cho fitting-moved event (door/opening)
    const handleFittingMoved = (payload: {
      id: string;
      x: number;
      y: number;
      rotation: number;
      fitting: any;
      roomId: string | null;
      roomEntity: any | null;
    }) => {
      console.log('[FITTING/DOOR] Fitting moved:', {
        fittingId: payload.id,
        newPosition: { x: payload.x, y: payload.y },
        rotation: payload.rotation,
        roomId: payload.roomId,
        fittingData: payload.fitting
      });
    };
    eventBus.on('fitting-moved', handleFittingMoved);

    // [ADD] Handler cho fitting-resized event (door/opening)
    const handleFittingResized = (payload: {
      id: string;
      fitting: any;
      roomEntity: any | null;
    }) => {
      console.log('[FITTING/DOOR] Fitting resized:', {
        fittingId: payload.id,
        fittingData: payload.fitting,
        roomEntity: payload.roomEntity
      });
    };
    eventBus.on('fitting-resized', handleFittingResized);

    // [ADD] (lý do thay đổi: xử lý duplicate opening/door)
    // Chức năng: thêm opening/door đã duplicate vào FloorPlan model
    // Lý do: đảm bảo opening duplicate được lưu vào model để có thể render và quản lý
    // Reload và render lại ngay giống như equipment và stair để đảm bảo door duplicate không bị mất

    const handleOpeningDuplicated = (payload: { openingId: string; clonedOpening: any }) => {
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
        const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
        const doorCount = flattenedData.furniture.filter((f: any) => f.type === 'door').length;
        console.log('[DOOR] After reload, furniture list has', doorCount, 'doors');

        viewerRef.current.loadData(
          flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);
      }
    };
    eventBus.on('opening-duplicated', handleOpeningDuplicated);//TODO
    window.addEventListener('click', handleGlobalClick);

    return () => {
      eventBus.off('grid-module-changed', handleGridModuleChanged);
      eventBus.off('merge-selected-rooms-requested', handleMergeSelectedRoomsRequested);
      eventBus.off('room-selection-changed', handleRoomSelected);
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
      eventBus.off('facility-created', handleFacilityCreated);
      // eventBus.off('furniture-created', handleFurnitureCreated);
      eventBus.off('furniture-dragged', handleFurnitureDragged);
      eventBus.off('furniture-resized', handleFurnitureResized);
      eventBus.off('furniture-selected', handleFurnitureSelected);
      eventBus.off('selection-changed', handleSelectionChanged);
      // Remove listener for unified entity-selected event
      eventBus.off('entity-selected', handleEntitySelected);
      eventBus.off('entity-container-detected', handleEntityContainerDetected);
      eventBus.off('room-context-menu', handleRoomContextMenu);
      eventBus.off('rooms-color-changed', handleRoomsColorChanged);
      eventBus.off('clear-all-other-selections', handleClearAllOtherSelections);
      eventBus.off('opening-context-menu', handleDoorContextMenu);
      eventBus.off('fitting-context-menu', handleFittingContextMenu);
      eventBus.off('stair-context-menu', handleStairContextMenu);
      eventBus.off('furniture-context-menu', handleEquipmentContextMenu);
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
      // hành động cập nhật data
      eventBus.off('stair-moved', handleStairMoved);
      eventBus.off('stair-resized', handleStairResized);
      eventBus.off('stair-rotated', handleStairRotated);
      //window
      eventBus.off('window-moved', handleWindowMoved);
      eventBus.off('window-resized', handleWindowResized);
      //fitting
      eventBus.off('fitting-moved', handleFittingMoved);
      eventBus.off('fitting-resized', handleFittingResized)
      //meger room
      eventBus.off('room-merge-failed', handleRoomMergeFailed);
      // Handler gộp cho tất cả cases
      eventBus.off('room-merged', handleRoomMerged);
      // chu vi phòng
      eventBus.off('room-wall-perimeter-changed', handleRoomWallPerimeterChanged);
      // eventBus.off('room-floor-perimeter-changed', handleRoomFloorPerimeterChanged);
      // segments wall
      eventBus.off('room-segments-changed', handleRoomSegmentsChanged);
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
      const allEntities = currentFloorPlan.entities.items;

      if (!allEntities || allEntities.length === 0) {
        console.warn('[handleSaveDataToJson] No entities found to save');
        return;
      }

      // Convert all entities to JSON format
      // Phòng được merge sẽ có format đặc biệt với roomData và oldRoomData
      const jsonItems: (NewFormatItem | { roomData: NewFormatItem; oldRoomData: NewFormatItem[] })[] = [];

      for (const entity of allEntities) {
        // Kiểm tra xem có phải room được merge không
        if (entity.category === Category.ROOM) {
          const roomEntity = entity as RoomEntity;

          if (roomEntity.attributes?.isMergedRoom && roomEntity.attributes?.oldRoomData) {
            const roomData = convertEntityToJson(entity);
            if (roomData) {
              // Format đặc biệt cho merged room
              jsonItems.push({
                roomData: roomData,
                oldRoomData: roomEntity.attributes.oldRoomData
              });
              // Chỉ log khi có merged room để tracking
              console.log('[handleSaveDataToJson] Saved merged room:', {
                roomId: entity.identifier,
                mergeCase: roomEntity.attributes.mergeCase,
                oldRoomCount: roomEntity.attributes.oldRoomData.length
              });
              continue;
            }
          }
        }

        // Format bình thường cho các entity khác
        const jsonItem = convertEntityToJson(entity);
        if (jsonItem) {
          jsonItems.push(jsonItem);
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

  const renderFloorPlan = () => {
    const container = document.getElementById('2d-container');
    viewerRef.current = new FloorPlanViewer(container as HTMLElement);
    const viewerInstance = viewerRef?.current;
    viewerInstance.setGridUnit(gridUnit);

    // Set initial roof visibility based on component state
    viewerInstance.toggleRoofVisibility(isRoofVisible);

    handleAutoLoad();
  };
  const handleAutoLoad = async () => {
    const jsonData = await loadScanData();
    const objectDatas = await ServiceAPI.getInstance().loadObjectJsonData('/assets/object/counting.json', sidebarData);

    // if (objectDatas) {
    //   console.log('objectDatas:', objectDatas);
    //   for (const objectData of objectDatas) {
    //     const facilityItem: FacilityItem = {
    //       ...(objectData as BaseItem),
    //       width: (objectData as any).width || 100,
    //       height: (objectData as any).height || 100,
    //     } as FacilityItem;

    //     const objectHandler = ObjectHandler.getInstance();
    //     const objectEntity = objectHandler.createFromPosition({x: objectData.attributes.x, y: objectData.attributes.y}, facilityItem);
    //     objectEntity.identifier = uuidv4();
    //     objectEntity.name = objectData.name_ja;
    //     if (!objectHandler.isContextReady()) {
    //       // Dùng facility group cho stairs - chung với door (fitting)
    //       const facilityGroup = viewerRef.current?.getFacilityGroup();
    //       const mainLayer = viewerRef.current?.getMainLayer();
    //       const eventBus = EventBus.getInstance();
    //       const scale = viewerRef.current?.getScale();

    //       if (facilityGroup && mainLayer) {
    //         objectHandler.setRenderingContext(
    //           eventBus,
    //           scale || 100,
    //           facilityGroup,
    //           mainLayer
    //         );
    //       } else {
    //         console.warn('[OBJECT] Cannot setup context: missing facilityGroup or mainLayer');
    //       }
    //     }
    //     objectHandler.addEntity(objectEntity);
    //     objectHandler.render(objectEntity);
    //   }
    // }

    if (jsonData) {
      const loadedFloorPlan = FloorPlan.fromJson(jsonData) as FloorPlan;

      floorPlanRef.current = loadedFloorPlan;

      viewerRef.current?.setFloorPlan(loadedFloorPlan);

      // Tạo FloorContainer (sitemap) khi load JSON
      viewerRef.current?.createFloorContainer(true);

      const flattenedData = loadedFloorPlan?.getFlattenedActiveElementsForViewer();
      viewerRef.current?.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
    }
    viewerRef.current?.render();
  };
  const loadScanData = async () => {
    try {
      const response = await fetch('/assets/Scan_3/DATA_JSON_FORMAT.json');
      // const response = await fetch('/saved_json/floor-plan-1766500178024.json');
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

  const handleZoomOut = () => {
    if (viewerRef.current) {
      viewerRef.current.zoomOut();
      const currentZoomData = viewerRef.current.getZoom();
      setCurrentZoom(currentZoomData);
    }
  };

  // Handle room drawing from sidebar
  const handleDrawRoom = (roomItem: RoomItem | null, drawMode: DrawMode = DrawMode.DRAG) => {
    if (roomItem) {
      console.log('Draw room:', roomItem, 'drawMode:', drawMode);
    } else {
      console.log('Draw room: null (Clearing room selection)');
    }
    if (viewerRef.current) {
      if (roomItem) {
        // Enable drawing mode with room type object và drawMode đã chọn
        viewerRef.current.enableRoomDrawing(drawMode, roomItem);
      } else {
        // Disable drawing mode when deselected
        viewerRef.current.disableRoomDrawing();
      }
    }
  };

  const handleDrawStructure = (structureItem: StructureItem | null) => {
    console.log('Draw structure:', structureItem);
    if (viewerRef.current) {
      if (structureItem) {
        // Wall (id = 10023) sử dụng POINT mode (click 2 điểm)
        // Các structure khác (pillar, etc.) sử dụng DRAG mode
        const structureId = structureItem?.id?.toString() || structureItem?.type?.toString() || '';
        const isWall = structureId === '10023' || structureId === String(Category.WALL);
        const drawMode = isWall ? DrawMode.POINT : DrawMode.DRAG;
        viewerRef.current.enableStructureDrawing(drawMode, structureItem);
      } else {
        viewerRef.current.disableStructureDrawing();
      }
    }
  };

  const handleDrawFacility = (facilityItem: FacilityItem | null) => {
    console.log('Draw facility:', facilityItem);
    if (viewerRef.current) {
      if (facilityItem) {
        viewerRef.current.enableFacilityDrawing(facilityItem);
      } else {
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
      console.warn('Cannot duplicate: No room selected or floorPlan not available', {
        targetRoomId,
        selectedRoomId,
        hasFloorPlan: !!currentFloorPlan,
      });
      return;
    }

    console.log('Duplicating room:', targetRoomId);

    // Gọi RoomHandler để duplicate phòng
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler.isContextReady()) {
      console.warn('[handleDuplicate] RoomHandler context not ready');
      return;
    }

    // Kiểm tra xem phòng có phải JSON room không để quyết định dùng method nào
    const room = currentFloorPlan.getRoomEntities().find(r => r.identifier === targetRoomId);
    if (!room) {
      console.warn('[handleDuplicate] Original room not found for duplication:', targetRoomId);
      return;
    }

    const isJsonRoom = room.isScanData === true;
    console.log('[handleDuplicate] Room info:', {
      roomId: targetRoomId,
      isScanData: room.isScanData,
      isJsonRoom: isJsonRoom,
      backgroundColor: room.backgroundColor,
    });

    let duplicatedRoom: RoomEntity | null = null;

    if (isJsonRoom) {
      // Case1: Duplicate JSON room với output item
      const duplicateResult = roomHandler.duplicateJsonRoom(targetRoomId);
      if (duplicateResult) {
        duplicatedRoom = duplicateResult.newRoom;
        console.log('[handleDuplicate] JSON room duplicated successfully (Case1):', {
          oldRoomId: duplicateResult.oldRoom.identifier,
          newRoomId: duplicateResult.newRoom.identifier,
          newRoom: {
            identifier: duplicateResult.newRoom.identifier,
            id: duplicateResult.newRoom.id,
            category: duplicateResult.newRoom.category,
            key: duplicateResult.newRoom.attributes?.key || '',
            name_en: duplicateResult.newRoom.attributes?.name_en || duplicateResult.newRoom.name,
            name_ja: duplicateResult.newRoom.attributes?.name_ja || duplicateResult.newRoom.name,
            file_url: duplicateResult.newRoom.attributes?.file_url || duplicateResult.newRoom.imagePath || '',
            wall_color: duplicateResult.newRoom.attributes?.wall_color || duplicateResult.newRoom.wallColor || '#B4B4B4',
            background_color: duplicateResult.newRoom.attributes?.background_color || duplicateResult.newRoom.backgroundColor || '#E8E8E8',
            polygon: duplicateResult.newRoom.polygon || [],
            polygonPoints: duplicateResult.newRoom.polygon?.length || 0,
          },
        });
      } else {
        console.warn('[handleDuplicate] Failed to duplicate JSON room:', targetRoomId);
      }
    } else {
      // Duplicate phòng không phải JSON room
      duplicatedRoom = roomHandler.duplicateRoom(targetRoomId);
      if (duplicatedRoom) {
        console.log('[handleDuplicate] Room duplicated successfully:', {
          oldRoomId: targetRoomId,
          newRoomId: duplicatedRoom.identifier,
          newRoom: {
            identifier: duplicatedRoom.identifier,
            id: duplicatedRoom.id,
            category: duplicatedRoom.category,
            key: duplicatedRoom.attributes?.key || '',
            name_en: duplicatedRoom.attributes?.name_en || duplicatedRoom.name,
            name_ja: duplicatedRoom.attributes?.name_ja || duplicatedRoom.name,
            file_url: duplicatedRoom.attributes?.file_url || duplicatedRoom.imagePath || '',
            wall_color: duplicatedRoom.attributes?.wall_color || duplicatedRoom.wallColor || '#B4B4B4',
            background_color: duplicatedRoom.attributes?.background_color || duplicatedRoom.backgroundColor || '#E8E8E8',
            polygon: duplicatedRoom.polygon || [],
            polygonPoints: duplicatedRoom.polygon?.length || 0,
          },
        });
      } else {
        console.warn('[handleDuplicate] Failed to duplicate room:', targetRoomId);
      }
    }

    if (!duplicatedRoom) {
      console.warn('[handleDuplicate] Failed to duplicate room:', targetRoomId);
      return;
    }

    // Add duplicated room vào FloorPlan model (nếu chưa có)
    const existingRoom = currentFloorPlan.getRoomEntities().find(r => r.identifier === duplicatedRoom!.identifier);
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


  // Helper: Handle delete door/stair/equipment
  const handleDeleteElement = (id: string, type: 'door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window', closeMenu: () => void) => {
    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan || !viewerRef.current) {
      closeMenu();
      return;
    }

    removeService.removeElement(id, type, currentFloorPlan, viewerRef.current);
    closeMenu();
  };

  const handleCtxRemove = (roomId: string) => {
    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan || !viewerRef.current) {
      console.warn('No floor plan or viewer available');
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    const success = removeService.removeRoom(
      roomId,
      currentFloorPlan,
      viewerRef.current,
      EventBus.getInstance()
    );

    if (success) {
      setSelectedElementId(null);
      setSelectedElementType(null);
      setSelectedRoomId(null);
    }

    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleCtxMergeRoom = () => {
    if (viewerRef.current) {
      const mergedRoom = viewerRef.current.mergeSelectedRooms();
      if (mergedRoom) {
        console.log('[Page2D] Selected rooms merged successfully from context menu');
        // Update viewer sau khi merge
        const currentFloorPlan = floorPlanRef.current;
        if (currentFloorPlan) {
          const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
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
        console.warn('[Page2D] Failed to merge selected rooms (need at least 2 rooms selected)');
      }
    }
    setRoomCtxMenu((s) => ({ ...s, visible: false }));
  };

  const handleCtxRemoveRoom = () => {
    // Remove tất cả các phòng đã được chọn
    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan || !viewerRef.current) {
      console.warn('No floor plan or viewer available');
      setRoomCtxMenu((s) => ({ ...s, visible: false }));
      return;
    }

    const roomsToRemove = [...selectedRoomsForMerge];
    let successCount = 0;

    roomsToRemove.forEach(roomId => {
      const success = removeService.removeRoom(
        roomId,
        currentFloorPlan,
        viewerRef.current!,
        EventBus.getInstance()
      );
      if (success) {
        successCount++;
      }
    });

    if (successCount > 0) {
      setSelectedElementId(null);
      setSelectedElementType(null);
      setSelectedRoomId(null);
      setSelectedRoomsForMerge([]);
      if (viewerRef.current) {
        viewerRef.current.clearSelectedRoomsForMerge();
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

    // 1. Update logical order (swap in FloorPlan entities array)
    const success = currentFloorPlan.bringForward(selectedRoomId);

    if (success) {
      // 2. Update visual order directly (don't wait for event)
      const viewer = viewerRef.current;
      const stage = viewer?.getStage();
      const roomGroup = stage?.findOne(`#${selectedRoomId}`) as Konva.Group;

      if (roomGroup) {
        roomGroup.moveUp();
        roomGroup.getLayer()?.batchDraw();
        console.log('[UI] Room visually moved up one layer');

        // Optional: Flash highlight
        const roomShape = roomGroup.findOne('.room_shape') as Konva.Line;
        if (roomShape) {
          const originalStroke = roomShape.stroke();
          const originalWidth = roomShape.strokeWidth();

          roomShape.stroke('#22c55e');
          roomShape.strokeWidth(4);

          setTimeout(() => {
            roomShape.stroke(originalStroke);
            roomShape.strokeWidth(originalWidth);
            roomGroup.getLayer()?.batchDraw();
          }, 300);
        }
      }
    }
  };

  const handleSendToBack = () => {
    const currentFloorPlan = floorPlanRef.current;
    if (!selectedRoomId || !currentFloorPlan) {
      console.warn('No room selected for sending backward');
      return;
    }

    // 1. Update logical order (swap in FloorPlan entities array)
    const success = currentFloorPlan.sendBackward(selectedRoomId);

    if (success) {
      // 2. Update visual order directly
      const viewer = viewerRef.current;
      const stage = viewer?.getStage();
      const roomGroup = stage?.findOne(`#${selectedRoomId}`) as Konva.Group;

      if (roomGroup) {
        roomGroup.moveDown();
        roomGroup.getLayer()?.batchDraw();
        console.log('[UI] Room visually moved down one layer');

        // Optional: Flash highlight
        const roomShape = roomGroup.findOne('.room_shape') as Konva.Line;
        if (roomShape) {
          const originalStroke = roomShape.stroke();
          const originalWidth = roomShape.strokeWidth();

          roomShape.stroke('#f59e0b');
          roomShape.strokeWidth(4);

          setTimeout(() => {
            roomShape.stroke(originalStroke);
            roomShape.strokeWidth(originalWidth);
            roomGroup.getLayer()?.batchDraw();
          }, 300);
        }
      }
    }
  };

  // Handle delete room
  const handleDeleteRoom = () => {
    if (!selectedElementId || !selectedElementType) {
      console.warn('No element selected');
      return;
    }

    const currentFloorPlan = floorPlanRef.current;
    if (!currentFloorPlan || !viewerRef.current) return;

    let success = false;

    // Delete based on element type
    if (selectedElementType === 'room') {
      success = removeService.removeRoom(
        selectedElementId,
        currentFloorPlan,
        viewerRef.current,
        EventBus.getInstance()
      );
    } else {
      // Use removeService for other elements
      success = removeService.removeElement(
        selectedElementId,
        selectedElementType as 'door' | 'stair' | 'bim' | 'pillar' | 'wall',
        currentFloorPlan,
        viewerRef.current
      );
    }

    if (success) {
      setSelectedElementId(null);
      setSelectedElementType(null);
      setSelectedRoomId(null);
    }
  };

  // Removed unused handleStopDrawing

  // Toggle add wall mode
  const handleAddWall = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (wallEditMode === 'add') {
      // Exit add wall mode
      setWallEditMode(null);
      wallEditModeRef.current = null;
    } else {
      // Enter add wall mode
      setWallEditMode('add');
      wallEditModeRef.current = 'add';
    }
  };

  // Toggle remove wall mode
  const handleDeleteWall = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    console.log('handleDeleteWall called, current wallEditMode:', wallEditMode);
    if (wallEditMode === 'remove') {
      // Exit remove wall mode
      setWallEditMode(null);
      wallEditModeRef.current = null;
    } else {
      // Enter remove wall mode
      setWallEditMode('remove');
      wallEditModeRef.current = 'remove';
    }
  };

  // Add by Long
  // Thêm handler
  const handleDrawShape = (shapeType: FloorPlanShapeType | null) => {
    setSelectedShapeType(null);
    setSelectedRoomId(null);
    setSelectedElementId(null);
    setSelectedElementType(null);
    setWallEditMode(null);

    viewerRef.current?.enableShapeDrawing(shapeType);
  };

  // Handle roof drawing
  // Handle roof drawing
  const handleDrawRoof = (mode: DrawMode | null) => {
    console.log('Draw roof mode toggled:', mode);

    if (!mode) {
      // If mode is null, just return (maybe disable roof drawing if explicitly needed, 
      // but Sidebar usually handles 'disabling' by switching to another tool or just unsetting state. 
      // However here we might want to ensure viewer disables roof drawing if it was active.
      // But based on current logic, if mode is null, we might not need to do anything or just disable.
      // Let's assume null means "stop drawing roof"
      // viewerRef.current?.disableRoofDrawing(); // if such method existed
      return;
    }

    // Disable tất cả các drawing mode khác
    if (viewerRef.current) {
      // Disable room drawing
      viewerRef.current.disableRoomDrawing();
      // Disable structure drawing
      viewerRef.current.disableStructureDrawing();
      // Disable facility drawing
      viewerRef.current.disableFacilityDrawing();
      // Disable shape drawing
      viewerRef.current.enableShapeDrawing(null);

      // Clear selections
      setSelectedRoomId(null);
      setSelectedElementId(null);
      setSelectedElementType(null);
      setSelectedShapeType(null);
      setWallEditMode(null);
    }

    // Pass the mode to viewer
    setHasSelectedRoofStyle(false); // Reset overhang visibility when starting new roof
    viewerRef.current?.enableRoofDrawing(mode);
    console.log(`[ROOF] Roof drawing mode activated (${mode}) - all other modes disabled`);
  };

  // End add

  const handleRoofStyleSelect = (style: RoofStyle) => {
    console.log('[ROOF] Selected style:', style);
    setCurrentRoofStyle(style);
    setIsRoofStyleModalOpen(false);

    // If flat roof is selected, set Run to 0
    if (style === 'flat') {
      console.log('[ROOF] Flat style selected, setting Run to 0');
      setRoofRun(0);

      // Update the run property on the current roof if it exists
      if (currentDrawnRoofId) {
        EventBus.getInstance().emit('shape-update-property', {
          id: currentDrawnRoofId,
          properties: { run: 0 },
          shapeData: {} as any
        });
      }
    }

    // If shed roof is selected, show direction selector
    if (style === 'shed') {
      setIsShedDirectionModalOpen(true);
    } else {
      // For other roof types, apply immediately
      applyRoofStyle(style, null);
    }
  };

  const handleShedDirectionSelect = (direction: ShedRoofDirection) => {
    console.log('[ROOF] Selected shed direction:', direction);
    setIsShedDirectionModalOpen(false);
    if (currentRoofStyle) {
      applyRoofStyle(currentRoofStyle, direction);
    }
  };

  const applyRoofStyle = (style: RoofStyle, shedDirection: ShedRoofDirection | null) => {
    console.log('[ROOF] Applying roof style:', style, 'with direction:', shedDirection);

    // Save shed direction to state
    setCurrentShedDirection(shedDirection);

    if (currentDrawnRoofId) {
      const eventBus = EventBus.getInstance();
      eventBus.emit('shape-update-property', {
        id: currentDrawnRoofId,
        properties: {
          roofType: style,
          roofStyle: style,
          shedDirection: shedDirection // Add direction for shed roofs
        },
        shapeData: {} as any
      });

      // Draw boundary lines if polygon is available
      if (currentRoofPolygon && currentRoofPolygon.length > 0) {
        console.log('[ROOF] Drawing boundary lines with overhang:', roofOverhang);
        eventBus.emit('draw-roof-boundaries', {
          roofId: currentDrawnRoofId,
          polygon: currentRoofPolygon,
          overhang: roofOverhang || 400, // Use current overhang or default
          style: style,
          shedDirection: shedDirection
        });
      }
    }
    // Don't reset currentDrawnRoofId - we need it for overhang updates
    // setCurrentDrawnRoofId(null);
    setHasSelectedRoofStyle(true); // Set flag to show overhang input
  };

  return (
    <div className='border-light-grey overflow-hidden rounded-xl border bg-[#fff]'>
      <Header viewMode={viewMode} />
      <div
        className={cn(
          'relative grid h-[calc(100dvh-4rem)] min-h-[40rem] overflow-hidden transition-all duration-500 grid-cols-[24rem_1fr]'
        )}
      >
        <SidebarLeft
          sidebarData={sidebarData}
          onDrawRoom={handleDrawRoom}
          onDrawFacility={handleDrawFacility}
          onDrawStructure={handleDrawStructure}
          onDrawShape={handleDrawShape}
          onDrawRoof={handleDrawRoof}
          hasSelectedRoofStyle={hasSelectedRoofStyle}
          onOverhangChange={(newOverhang) => {
            console.log('[ROOF] Overhang change triggered:', {
              newOverhang,
              currentDrawnRoofId,
              currentRoofPolygon,
              hasPolygon: currentRoofPolygon && currentRoofPolygon.length > 0
            });

            setRoofOverhang(newOverhang);

            // Redraw boundaries with new overhang if we have current roof data
            if (currentDrawnRoofId && currentRoofPolygon && currentRoofPolygon.length > 0) {
              const eventBus = EventBus.getInstance();
              console.log('[ROOF] Updating boundaries with new overhang:', newOverhang);
              eventBus.emit('draw-roof-boundaries', {
                roofId: currentDrawnRoofId,
                polygon: currentRoofPolygon,
                overhang: newOverhang,
                style: currentRoofStyleRef.current || 'hip',
                shedDirection: currentShedDirectionRef.current
              });
            } else {
              console.warn('[ROOF] Cannot update boundaries - missing roofId or polygon');
            }
          }}
          onRiseChange={(newRise) => {
            console.log('[ROOF] Rise change triggered:', newRise);
            setRoofRise(newRise);
            if (currentDrawnRoofId) {
              EventBus.getInstance().emit('shape-update-property', {
                id: currentDrawnRoofId,
                properties: { rise: newRise },
                shapeData: {} as any
              });
            }
          }}
          onSlopeChange={(newRun) => {
            console.log('[ROOF] Run change triggered:', newRun);
            setRoofRun(newRun);
            if (currentDrawnRoofId) {
              EventBus.getInstance().emit('shape-update-property', {
                id: currentDrawnRoofId,
                properties: { run: newRun },
                shapeData: {} as any
              });
            }
          }}
          currentRun={roofRun}
          currentRise={roofRise}
          currentOverhang={roofOverhang}
          isRoofVisible={isRoofVisible}
          onToggleRoofVisibility={handleToggleRoofVisibility}
          isChidoriEnabled={hasChidori}
          onToggleChidori={setHasChidori}
        />
        <div className='relative h-[inherit]'>
          {/* Context Menus */}
          {roomCtxMenu.visible && roomCtxMenu.roomId && (() => {
            // Lấy danh sách selected rooms mới nhất từ viewer khi render menu
            const currentSelectedRooms = viewerRef.current?.getSelectedRoomsForMerge() || selectedRoomsForMerge;
            // Kiểm tra xem phòng được right-click có trong danh sách selected không
            const isRoomSelected = currentSelectedRooms.includes(roomCtxMenu.roomId);
            const canMerge = currentSelectedRooms.length >= 2 && isRoomSelected;

            return (
              <div className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
                style={{ top: roomCtxMenu.y, left: roomCtxMenu.x }} onClick={(e) => e.stopPropagation()}>
                <div className='px-3 py-2 text-xs text-gray-500 border-b'>Room ID: {roomCtxMenu.roomId}</div>
                <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => handleCtxDuplicate(roomCtxMenu.roomId!)}>Duplicate</button>
                <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => handleCtxBringToFront(roomCtxMenu.roomId!)}>Bring to Front</button>
                <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => handleCtxSendToBack(roomCtxMenu.roomId!)}>Send to Back</button>
                {isRoomSelected && (
                  <>
                    <div className='border-t my-1'></div>
                    {canMerge && (
                      <button className='w-full text-left px-3 py-2 hover:bg-blue-50 text-blue-600' onClick={handleCtxMergeRoom}>Merge</button>
                    )}
                  </>
                )}
                <div className='border-t my-1'></div>
                <button className='w-full text-left px-3 py-2 hover:bg-red-50 text-red-600' onClick={() => handleCtxRemove(roomCtxMenu.roomId!)}>Remove</button>
              </div>
            );
          })()}
          {/* Roof Context Menu */}
          {roofCtxMenu.visible && roofCtxMenu.roofId && (
            <div className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: roofCtxMenu.y, left: roofCtxMenu.x }} onClick={(e) => e.stopPropagation()}>
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>Roof ID: {roofCtxMenu.roofId.substring(0, 8)}...</div>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600' onClick={handleRemoveRoof}>Delete Roof</button>
            </div>
          )}
          {doorCtxMenu.visible && doorCtxMenu.doorId && (
            <div className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: doorCtxMenu.y, left: doorCtxMenu.x }} onClick={(e) => e.stopPropagation()}>
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>Door ID: {doorCtxMenu.doorId}</div>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => { EventBus.getInstance().emit('opening-duplicate', { openingId: doorCtxMenu.doorId! }); setDoorCtxMenu((s) => ({ ...s, visible: false })); }}>Duplicate Door</button>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => { EventBus.getInstance().emit('opening-bring-to-front', { openingId: doorCtxMenu.doorId! }); setDoorCtxMenu((s) => ({ ...s, visible: false })); }}>Bring to Front</button>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => { EventBus.getInstance().emit('opening-send-to-back', { openingId: doorCtxMenu.doorId! }); setDoorCtxMenu((s) => ({ ...s, visible: false })); }}>Send to Back</button>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => { EventBus.getInstance().emit('opening-rotate', { openingId: doorCtxMenu.doorId! }); setDoorCtxMenu((s) => ({ ...s, visible: false })); }}>Rotate</button>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600' onClick={() => handleDeleteElement(doorCtxMenu.doorId!, 'door', () => setDoorCtxMenu((s) => ({ ...s, visible: false })))}>Delete Door</button>
            </div>
          )}
          {stairCtxMenu.visible && stairCtxMenu.stairId && (
            <div className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: stairCtxMenu.y, left: stairCtxMenu.x }} onClick={(e) => e.stopPropagation()}>
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>Stair ID: {stairCtxMenu.stairId}</div>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => { EventBus.getInstance().emit('stair-duplicate', { stairId: stairCtxMenu.stairId! }); setStairCtxMenu((s) => ({ ...s, visible: false })); }}>Duplicate Stair</button>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => { EventBus.getInstance().emit('stair-bring-to-front', { stairId: stairCtxMenu.stairId! }); setStairCtxMenu((s) => ({ ...s, visible: false })); }}>Bring to Front</button>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600' onClick={() => handleDeleteElement(stairCtxMenu.stairId!, 'stair', () => setStairCtxMenu((s) => ({ ...s, visible: false })))}>Delete Stair</button>
            </div>
          )}
          {equipmentCtxMenu.visible && equipmentCtxMenu.equipmentId && equipmentCtxMenu.equipmentType && (
            <div className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: equipmentCtxMenu.y, left: equipmentCtxMenu.x }} onClick={(e) => e.stopPropagation()}>
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>
                {equipmentCtxMenu.equipmentType.charAt(0).toUpperCase() + equipmentCtxMenu.equipmentType.slice(1)} ID: {equipmentCtxMenu.equipmentId}
              </div>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => { EventBus.getInstance().emit('equipment-duplicate', { equipmentId: equipmentCtxMenu.equipmentId!, equipmentType: equipmentCtxMenu.equipmentType! }); setEquipmentCtxMenu((s) => ({ ...s, visible: false })); }}>
                Duplicate {equipmentCtxMenu.equipmentType.charAt(0).toUpperCase() + equipmentCtxMenu.equipmentType.slice(1)}
              </button>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100' onClick={() => { EventBus.getInstance().emit('equipment-bring-to-front', { equipmentId: equipmentCtxMenu.equipmentId!, equipmentType: equipmentCtxMenu.equipmentType! }); setEquipmentCtxMenu((s) => ({ ...s, visible: false })); }}>Bring to Front</button>
              <button className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600' onClick={() => handleDeleteElement(equipmentCtxMenu.equipmentId!, equipmentCtxMenu.equipmentType as 'door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window', () => setEquipmentCtxMenu((s) => ({ ...s, visible: false })))}>
                Delete {equipmentCtxMenu.equipmentType.charAt(0).toUpperCase() + equipmentCtxMenu.equipmentType.slice(1)}
              </button>
            </div>
          )}
          {/* Shape Context Menu: Settings for fill, stroke color, fill color, stroke width */}
          {shapeCtxMenu.visible && shapeCtxMenu.shapeId && shapeCtxMenu.shapeData && (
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
                    checked={shapeCtxMenu.shapeData.fill && shapeCtxMenu.shapeData.fill !== 'transparent'}
                    onChange={(e) => {
                      const currentFloorPlan = floorPlanRef.current;
                      if (!currentFloorPlan || !viewerRef.current) return;

                      const shape = currentFloorPlan.shapes.find(s => s.identifier === shapeCtxMenu.shapeId);
                      if (shape) {
                        shape.fill = e.target.checked ? '#e3f2fd' : 'transparent';
                        setShapeCtxMenu(s => ({ ...s, shapeData: { ...s.shapeData, fill: shape.fill } }));
                      }
                    }}
                    className='rounded'
                  />
                  <span>Fill Shape</span>
                </label>
              </div>

              {/* Stroke Color */}
              <div className='mb-3'>
                <label className='block text-xs text-gray-600 mb-1'>Stroke Color</label>
                <div className='flex items-center gap-2'>
                  <input
                    type='color'
                    value={shapeCtxMenu.shapeData.stroke || '#1976d2'}
                    onChange={(e) => {
                      const currentFloorPlan = floorPlanRef.current;
                      if (!currentFloorPlan || !viewerRef.current) return;

                      const shape = currentFloorPlan.shapes.find(s => s.identifier === shapeCtxMenu.shapeId);
                      if (shape) {
                        shape.stroke = e.target.value;
                        setShapeCtxMenu(s => ({ ...s, shapeData: { ...s.shapeData, stroke: shape.stroke } }));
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

                      const shape = currentFloorPlan.shapes.find(s => s.identifier === shapeCtxMenu.shapeId);
                      if (shape) {
                        shape.stroke = e.target.value;
                        setShapeCtxMenu(s => ({ ...s, shapeData: { ...s.shapeData, stroke: shape.stroke } }));
                      }
                    }}
                    className='flex-1 px-2 py-1 text-xs border border-gray-300 rounded'
                    placeholder='#1976d2'
                  />
                </div>
              </div>

              {/* Fill Color */}
              <div className='mb-3'>
                <label className='block text-xs text-gray-600 mb-1'>Fill Color</label>
                <div className='flex items-center gap-2'>
                  <input
                    type='color'
                    value={shapeCtxMenu.shapeData.fill && shapeCtxMenu.shapeData.fill !== 'transparent'
                      ? shapeCtxMenu.shapeData.fill
                      : '#e3f2fd'}
                    onChange={(e) => {
                      const currentFloorPlan = floorPlanRef.current;
                      if (!currentFloorPlan || !viewerRef.current) return;

                      const shape = currentFloorPlan.shapes.find(s => s.identifier === shapeCtxMenu.shapeId);
                      if (shape) {
                        shape.fill = e.target.value;
                        setShapeCtxMenu(s => ({ ...s, shapeData: { ...s.shapeData, fill: shape.fill } }));
                      }
                    }}
                    className='w-10 h-8 rounded border border-gray-300 cursor-pointer'
                    disabled={!shapeCtxMenu.shapeData.fill || shapeCtxMenu.shapeData.fill === 'transparent'}
                  />
                  <input
                    type='text'
                    value={shapeCtxMenu.shapeData.fill && shapeCtxMenu.shapeData.fill !== 'transparent'
                      ? shapeCtxMenu.shapeData.fill
                      : '#e3f2fd'}
                    onChange={(e) => {
                      const currentFloorPlan = floorPlanRef.current;
                      if (!currentFloorPlan || !viewerRef.current) return;

                      const shape = currentFloorPlan.shapes.find(s => s.identifier === shapeCtxMenu.shapeId);
                      if (shape) {
                        shape.fill = e.target.value;
                        setShapeCtxMenu(s => ({ ...s, shapeData: { ...s.shapeData, fill: shape.fill } }));
                      }
                    }}
                    className='flex-1 px-2 py-1 text-xs border border-gray-300 rounded'
                    placeholder='#e3f2fd'
                    disabled={!shapeCtxMenu.shapeData.fill || shapeCtxMenu.shapeData.fill === 'transparent'}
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
                    const shape = currentFloorPlan.shapes.find(s => s.identifier === shapeCtxMenu.shapeId);
                    if (shape) {
                      shape.strokeWidth = newWidth;
                      setShapeCtxMenu(s => ({ ...s, shapeData: { ...s.shapeData, strokeWidth: shape.strokeWidth } }));
                    }
                  }}
                  className='w-full'
                />
              </div>

              {/* Close button */}
              <button
                className='w-full mt-2 px-3 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded'
                onClick={() => setShapeCtxMenu((s) => ({ ...s, visible: false }))}
              >
                Close
              </button>
            </div>
          )}
          {/* Wall Edit Mode Indicator */}
          {wallEditMode && (
            <div className={cn(
              'absolute top-4 left-1/2 transform -translate-x-1/2 z-50 px-6 py-3 rounded-lg shadow-lg flex items-center gap-3',
              wallEditMode === 'add' ? 'bg-blue-500 text-white' : 'bg-red-500 text-white'
            )}>
              <div className='font-semibold'>
                {wallEditMode === 'add' ? 'Add Wall Mode' : 'Remove Wall Mode'}
              </div>
              <div className='text-sm opacity-90'>
                {wallEditMode === 'add'
                  ? 'Click on deleted walls to restore them'
                  : 'Click on walls to delete them'}
              </div>
              <button
                onClick={() => {
                  setWallEditMode(null);
                  wallEditModeRef.current = null;
                }}
                className='ml-2 px-3 py-1 bg-white/20 hover:bg-white/30 rounded text-sm font-medium'
              >
                Exit
              </button>
            </div>
          )}
          {/* Room Cluster Mode Indicator */}
          {roomClusterMode && (
            <div className={cn(
              'absolute top-4 left-1/2 transform -translate-x-1/2 z-50 px-6 py-3 rounded-lg shadow-lg flex items-center gap-3',
              'bg-cyan-500 text-white'
            )}>
              <div className='font-semibold'>
                Chế độ chọn cụm phòng đang bật
              </div>
              <button
                onClick={() => {
                  const mergedRoom = viewerRef.current?.createMergedRoom();
                  if (mergedRoom) {
                    console.log('[RoomCluster] Merged room created successfully');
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

          {/* Always keep 2D container mounted to preserve Canvas/Konva state */}
          <div
            id='2d-container'
            className={cn(
              'absolute top-0 right-0 bottom-0 left-0 h-full bg-[#f1f2f3]',
              viewMode === '3d' ? 'invisible pointer-events-none' : 'visible'
            )}
          ></div>

          {viewMode === '3d' && (
            <div className="absolute top-0 right-0 bottom-0 left-0 h-full bg-[#f1f2f3] z-40 transition-opacity duration-300">
              <RoofViewer3D
                data={view3DData}
                onBack={() => {
                  setViewMode('2d');
                  // Optional: Trigger a resize event to ensure 2D canvas is sized correctly if needed
                  setTimeout(() => {
                    window.dispatchEvent(new Event('resize'));
                  }, 100);
                }}
              />
            </div>
          )}
          <div className='absolute bottom-7 flex h-0 w-full items-center justify-between'>
            <div className='flex flex-1 justify-start gap-2 pl-2'>
              <div className='custom-shadow flex w-fit gap-1 rounded-md bg-white p-1'>
                <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                  <Undo className='size-4' />
                </div>
                <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                  <Redo className='size-4' />
                </div>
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
                        wallEditMode === 'add'
                          ? 'bg-blue-500 text-white hover:bg-blue-600'
                          : 'hover:bg-[#D1DBF0]'
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddWall(e);
                      }}
                    >
                      <SquarePlus className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    {wallEditMode === 'add' ? 'Exit Add Wall Mode' : 'Add Wall Mode (Click to activate)'}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        'size-8 flex items-center justify-center rounded-md cursor-pointer',
                        wallEditMode === 'remove'
                          ? 'bg-red-500 text-white hover:bg-red-600'
                          : 'hover:bg-[#D1DBF0]'
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteWall(e);
                      }}
                    >
                      <SquareMinus className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    {wallEditMode === 'remove' ? 'Exit Remove Wall Mode' : 'Remove Wall Mode (Click to activate)'}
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
                    {roomClusterMode ? 'Exit Room Cluster Mode' : 'Room Cluster Mode (Click to activate)'}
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
                      onClick={handleDeleteRoom}
                    >
                      <Trash className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Delete {selectedElementType ? selectedElementType.charAt(0).toUpperCase() + selectedElementType.slice(1) : 'Element'} {!selectedElementId && '(Select an element)'}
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

      {/* Merge Error Modal */}
      {mergeErrorModal.visible && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50" onClick={() => setMergeErrorModal({ visible: false, message: '' })}>
          <div className="bg-white rounded-lg shadow-lg p-6 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Thông báo</h3>
              <p className="text-sm text-gray-700">{mergeErrorModal.message}</p>
            </div>
            <div className="flex justify-end">
              <button
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 transition-colors"
                onClick={() => setMergeErrorModal({ visible: false, message: '' })}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      <RoofStyleSelector
        isOpen={isRoofStyleModalOpen}
        onClose={() => setIsRoofStyleModalOpen(false)}
        onSelect={handleRoofStyleSelect}
      />

      <ShedRoofDirectionSelector
        isOpen={isShedDirectionModalOpen}
        onClose={() => setIsShedDirectionModalOpen(false)}
        onSelect={handleShedDirectionSelect}
      />
    </div>
  );
};

export default Page2D;
