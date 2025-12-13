'use client';
import { useEffect, useRef, useState } from 'react';
import Header from './components/Header';
import SidebarLeft from './components/SidebarLeft';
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
} from 'lucide-react';
import { FloorPlanViewer, DrawMode, FloorPlan, Room, EventBus, CreatedRoomPayload } from '../../../src';
import * as THREE from 'three';
import { RoomHandler } from '../../../src/Optiframe/Handler/RoomHandler';
import { FacilityHandler } from '../../../src/Optiframe/Handler/FacilityHandler';
import { StairType } from '../../../src/FloorPlan/types/StairType';
import { EquipmentType, FittingType } from '../../../src/FloorPlan/types';

// Add 09/11/2025
import { FurnitureData, NewFormatItem } from '../../../src/FloorPlan/types/Data';
import { v4 as uuidv4 } from 'uuid';
// End of Add 09/11/2025
import { ShapeType as FloorPlanShapeType } from '../../../src/FloorPlan/types/ShapeData';
import {FittingHandler} from '../../../src/Optiframe/Handler/FittingHandler';
import {StairHandler} from '../../../src/Optiframe/Handler/StairHandler';
import {ObjectHandler} from '../../../src/Optiframe/Handler/ObjectHandler';

import {ServiceAPI} from '../../../src/Services';
import { Category } from '../../../src/Services/DataTypes/Category';
import { StructureType } from './constants/DataEnum';
import { Element, BaseItem, RoomItem, StairItem, FittingItem, FacilityItem, StructureItem, ShapeItem } from './constants/DataTypes';
import { RoomType } from '../../../src/FloorPlan/types';
import { StructureKey } from '../../../src/Services/DataTypes/Category';
// Unified furniture type: Door, Stair, and Equipment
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
import { RoomEntity } from '../../../src/Optiframe/Entity/RoomEntity';
import { convertEntityToJson } from '../../../src/Optiframe/Utils/TypeUtils';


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


  // [ADD] Context menu state for Room right-click
  const [roomCtxMenu, setRoomCtxMenu] = useState<{ visible: boolean; x: number; y: number; roomId: string | null }>({
    visible: false,
    x: 0,
    y: 0,
    roomId: null,
  });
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
  
  
  // End add
  useEffect(() => {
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
    
    const handleRoomSelected = (selectedRoomIds: string[]) => {
      const roomId = selectedRoomIds.length > 0 ? selectedRoomIds[0] : null;
      setSelectedRoomId(roomId);
      // Also set selectedElementId and selectedElementType for delete button and other features
      setSelectedElementId(roomId);
      setSelectedElementType(roomId ? 'room' : null);
    };

    const handleRoomDeleted = (event: { 
      roomId: string; 
      roomName: string;
      roomsRemaining: number;
      roomData: NewFormatItem;
    }) => {
      console.log("this is room deleted:",event)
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
    
    const handleRoomsDragged = (payload: Array<{ roomId: string; delta: { x: number; y: number };roomData: NewFormatItem }>) => {
      console.log("rooms drag payload:",payload)
      payload.forEach(({ roomId, delta, roomData }) => {
        const room = floorPlanRef.current.getEntityByIdentifier(roomId) as RoomEntity;
        if (room) {
          const transform = room.transform;
          const currentTransform = transform.toArray();
          currentTransform[12] += delta.x;
          currentTransform[14] -= delta.y;
          transform.fromArray(currentTransform);
        }
      });
    };
    const handleRoomDragged = (payload: {roomData: NewFormatItem,wallsData: NewFormatItem[] }) => {

      console.log("room dragged")
    };
    const handleRoomResized = (payload: { 
      roomId: string; 
      newPolygon: { x: number; y: number }[];
      newCenter: { x: number; y: number };
      newTransform: number[];
      roomData: NewFormatItem;
      wallsData: NewFormatItem[];
    }) => {
      console.log("room resized onChange");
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
    const handleShapeUpdateProperty = (payload: { id: string; properties: Record<string, any> ;shapeData:NewFormatItem}) => {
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
      shapeData:NewFormatItem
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
        const success = currentFloorPlan.addWall( payload.wallId);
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
    const handleRoomCreated = (payload: CreatedRoomPayload) => {
      const currentFloorPlan = floorPlanRef.current;
      
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Call method in FloorPlan to handle logic
      const result = currentFloorPlan.addRoomFromPayload(
        payload.roomEntity,
        payload.rawRoomData
      );
      
      // Log một lần duy nhất với kết quả
      console.log('[handleRoomCreated] Room added:', {
        mode: payload.mode,
        hasRoomEntity: !!result.roomEntity,
        hasRoom: !!result.room,
        roomEntityIdentifier: result.roomEntity?.identifier,
        roomEntityName: result.roomEntity?.name,
        roomId: result.room?.id,
      });
      
      // Render based on result
      if (result.roomEntity) {
        const jsonFormatData=convertEntityToJson(result.roomEntity);
        // Setup RoomHandler context (chỉ setup một lần nếu chưa có)
        const roomHandler = RoomHandler.getInstance();
        if (!roomHandler.isContextReady()) {
          const roomsGroup = viewerRef.current.getRoomsGroup();
          const mainLayer = viewerRef.current.getMainLayer();
          const eventBus = EventBus.getInstance();
          const scale = viewerRef.current.getScale();
          
          roomHandler.setRenderingContext(
            eventBus,
            scale,
            roomsGroup,
            mainLayer
          );
          console.log('[FLOW MỚI] RoomHandler context initialized');
        }
        
        // ✅ Sync TẤT CẢ entities từ FloorPlan vào RoomHandler để đảm bảo tất cả rooms được render
        const roomEntities = currentFloorPlan.getRoomEntities();
        const handlerEntities = (roomHandler as any).entities;
        if (handlerEntities) {
          // Sync tất cả rooms từ floorPlan vào handler (không chỉ room mới)
          roomEntities.forEach((roomEntity) => {
            const existingRoom = handlerEntities.items?.find(
              (r: any) => r.identifier === roomEntity.identifier
            );
            if (!existingRoom) {
              roomHandler.addEntity(roomEntity);
              console.log('[FLOW MỚI] Synced room to RoomHandler:', roomEntity.identifier);
            }
          });
        }
        
        // Render tất cả room entities (bao gồm cả rooms cũ và mới)
        roomHandler.renderAll();
        console.log('[FLOW MỚI] RoomHandler.renderAll() called');
        
        // Select room
        setSelectedRoomId(result.roomEntity.identifier);
        console.log('[FLOW MỚI] Room selected:', result.roomEntity.identifier);
        
      } 
      // FALLBACK: Flow cũ với rawRoomData
      else if (result.room) {
        console.log('[FLOW CŨ] Room added (fallback), rendering...');
        
        // Reload and render (flow cũ)
        const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        viewerRef.current.render(true);
        console.log('[FLOW CŨ] RoomRenderer.drawAll() called');
        
        // Select room
        setSelectedRoomId(result.room.id);
        console.log('[FLOW CŨ] Room selected:', result.room.id);
      } else {
        console.error('[ERROR] No roomEntity or room was added');
      }
    };

    // Handle structure (wall/pillar) creation
    const handleStructureCreated = (payload: any) => {
      console.log('[STRUCTURE] Structure created:', payload);
      const currentFloorPlan = floorPlanRef.current;
      
      if (!currentFloorPlan || !viewerRef.current) return;
      
      const structureData = payload.structureData || payload.element || payload.wallData; // Support both new and old format
      if (!structureData) return;
      
      // Check structure type using StructureKey enum
      const structureId = structureData.id?.toString() || structureData.identifier?.toString() || '';
      const structureIdNum = Number(structureId) || structureData.id || structureData.identifier;
      const isPillar = 
        structureId === StructureKey.PILLAR || 
        structureIdNum === StructureKey["10022_structure"] ||
        structureId.includes('pillar');
      const isWall = 
        structureId === StructureKey.WALL || 
        structureIdNum === StructureKey["10023_structure"] ||
        (!isPillar && structureId);
      
      console.log('[STRUCTURE] Adding structure:', structureData, 'type:', isPillar ? 'pillar' : 'wall');
      
      if (isPillar) {
        currentFloorPlan.addPillar(structureData);
      } else {
        currentFloorPlan.addStandaloneWall(structureData);
      }
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      console.log('[STRUCTURE] Flattened data:', {
        furniture: flattenedData.furniture?.length,
        walls: flattenedData.walls?.length,
        pillars: currentFloorPlan.pillars?.length,
      });
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);
      viewerRef.current.disableStructureDrawing();
    };

    // Handle furniture creation (unified for all furniture types)
    const handleFacilityCreated = (payload: any) => {
      console.log('Furniture created:', payload);
      
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Extract từ payload.element (có thể là object chứa entity và rawFacilityData)
      const element = payload.element;
      const entity = element?.entity as any;
      const rawFacilityData = element?.rawFacilityData || (element?.entity ? undefined : element);
      
      // Determine furniture type from data
      const category = entity?.category || rawFacilityData?.category;
      
      console.log('[FACILITY] handleFacilityCreated: category=', category, {
        hasEntity: !!entity,
        hasRawFacilityData: !!rawFacilityData
      });
      // Add furniture to FloorPlan model based on type
      switch (category) {
        case Category.STAIR:
          // ✅ ƯU TIÊN: Flow mới với entity
          if (entity) {
            console.log('[✅ FLOW MỚI] Adding stair entity:', {
              identifier: entity.identifier,
              center: entity.center
            });
            
            // Entity đã được add vào StairHandler.entities khi tạo
            // Chỉ cần add vào floorPlan.entities (không duplicate)
            currentFloorPlan.addEntityFromPayload(
              entity,
              rawFacilityData
            );
            
            // ✅ Setup StairHandler context (chỉ setup một lần nếu chưa có)
            const stairHandler = StairHandler.getInstance();
            if (!stairHandler.isContextReady()) {
              // Dùng facility group cho stairs - chung với door (fitting)
              const facilityGroup = viewerRef.current?.getFacilityGroup();
              const mainLayer = viewerRef.current.getMainLayer();
              const eventBus = EventBus.getInstance();
              const scale = viewerRef.current.getScale();
              
              if (facilityGroup && mainLayer) {
                stairHandler.setRenderingContext(
                  eventBus,
                  scale,
                  facilityGroup,
                  mainLayer
                );
                console.log('[✅ FLOW MỚI] StairHandler context initialized');
              } else {
                console.warn('[STAIR] Cannot setup context: missing facilityGroup or mainLayer');
              }
            }
            
            // Render tất cả stair entities (chỉ render một lần)
            stairHandler.renderAll();
            console.log('[✅ FLOW MỚI] StairHandler.renderAll() called');
          }
          // ⚠️ FALLBACK: Flow cũ với rawFacilityData
          else if (rawFacilityData) {
            console.log('[⚠️ FLOW CŨ] Adding stair (fallback):', rawFacilityData);
            currentFloorPlan.addStair(rawFacilityData);
            // Reload and render (flow cũ)
            const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
            viewerRef.current?.loadData(
              flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
            );
            viewerRef.current?.render(true);
          }
          break;
        case Category.FITTING:
          // ✅ ƯU TIÊN: Flow mới với entity
          if (entity) {
            console.log('[✅ FLOW MỚI] Adding fitting entity:', {
              identifier: entity.identifier,
              center: entity.center
            });
            
            // Entity đã được add vào FittingHandler.entities khi tạo
            // Chỉ cần add vào floorPlan.entities (không duplicate)
            currentFloorPlan.addEntityFromPayload(
              entity,
              rawFacilityData
            );
            
            // ✅ Setup FittingHandler context (chỉ setup một lần nếu chưa có)
            const fittingHandler = FittingHandler.getInstance();
            if (!fittingHandler.isContextReady()) {
              // Dùng facility group cho fittings (doors, windows) - chung với stair
              const facilityGroup = viewerRef.current?.getFacilityGroup();
              const mainLayer = viewerRef.current.getMainLayer();
              const eventBus = EventBus.getInstance();
              const scale = viewerRef.current.getScale();
              
              if (facilityGroup && mainLayer) {
                fittingHandler.setRenderingContext(
                  eventBus,
                  scale,
                  facilityGroup,
                  mainLayer
                );
                console.log('[✅ FLOW MỚI] FittingHandler context initialized');
              } else {
                console.warn('[FITTING] Cannot setup context: missing facilityGroup or mainLayer');
              }
            }
            
            // Render tất cả fitting entities (chỉ render một lần)
            fittingHandler.renderAll();
            console.log('[✅ FLOW MỚI] FittingHandler.renderAll() called');
          }
          // ⚠️ FALLBACK: Flow cũ với rawFacilityData
          else if (rawFacilityData) {
            console.log('[⚠️ FLOW CŨ] Adding opening (fallback):', rawFacilityData);
            currentFloorPlan.addOpening(rawFacilityData);
            // Reload and render (flow cũ)
            const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
            viewerRef.current?.loadData(
              flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
            );
            viewerRef.current?.render(true);
          }
          break;
        case Category.STRUCTURE:
          console.log('[FACILITY] Adding structure (wall):', rawFacilityData);
          currentFloorPlan.addStandaloneWall(rawFacilityData);
          break;
        case Category.EQUIPMENT:
          console.log('[FACILITY] Adding equipment:', rawFacilityData);
          // Treat equipment similar to stair (as standalone furniture)
          currentFloorPlan.addStair(rawFacilityData);
          break;
        case Category.VENTILATION_EQUIPMENT:
          console.log('[FACILITY] Adding ventilation equipment:', rawFacilityData);
          // Treat ventilation equipment similar to stair (as standalone furniture)
          currentFloorPlan.addStair(rawFacilityData);
          break;
        case Category.ELECTRICAL:
          console.log('[FACILITY] Adding electrical:', rawFacilityData);
          // Treat electrical similar to stair (as standalone furniture)
          currentFloorPlan.addStair(rawFacilityData);
          break;
        case Category.WINDOW:
          console.log('[FACILITY] Adding window:', rawFacilityData);
          // Windows are handled as openings
          currentFloorPlan.addOpening(rawFacilityData);
          break;
        case Category.SHAPE:
          console.log('[FACILITY] Adding shape:', rawFacilityData);
          // Shapes might need special handling
          console.warn('[FACILITY] Shape handling not implemented yet');
          break;
        case Category.OBJECT:
          console.log('[FACILITY] Adding object:', rawFacilityData);
          // Objects might need special handling
          console.warn('[FACILITY] Object handling not implemented yet');
          break;
        default:
          console.warn(`[FACILITY] Unknown furniture type: category=${category}`);
          return;
      }
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      console.log('[FACILITY] Flattened data:', {
        furniture: flattenedData.furniture?.length,
        openings: flattenedData.openings?.length,
      });
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);
      viewerRef.current.disableFacilityDrawing();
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
    const handleFurnitureDragged = (payload: { id: string; x: number; y: number; door?: FurnitureData; roomId?: string | null ; rotation?: number; type?: string }) => {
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
      // Find and update position in the corresponding FloorPlan model array
      const furnitureType = furnitureItem.type;
      let found = false;
      if (furnitureType === 'stair') {
        const stair = currentFloorPlan.stairs.find(
          (s: any) => s.identifier === payload.id || s.id === payload.id
        );
        if (stair) {
          stair.x = payload.x;
          stair.y = payload.y;
          found = true;
        }
      } else if (furnitureType === 'door' || furnitureType === 'opening' ) {
        if (currentFloorPlan && viewerRef.current) {
          const door = payload.door
          const doorId = payload.id
          const roomId = payload.roomId
          let opening = null
          if (!door?.roomId) {
            opening = currentFloorPlan.openings.find(o => o.id === doorId)
          }
          if (opening) {
            (opening as any).x = payload.x;
            (opening as any).y = payload.y;
          }

          if (payload.rotation !== undefined) {
            // Tìm opening để lấy rotation hiện tại
            let currentOpening = null
            
            if (!roomId) {
               currentOpening = currentFloorPlan.openings.find(o => o.id === doorId)
            } 
            if (currentOpening) {
              // Tính rotation hiện tại từ transform matrix
              const currentRotation = Math.atan2(
                currentOpening.transform.elements[8], 
                currentOpening.transform.elements[10]
              ) * 180 / Math.PI
              
              // Tính incremental rotation (góc thay đổi)
              const incrementalRotation = payload.rotation - currentRotation
              
              // Cập nhật rotation cho opening với incremental rotation
              const success = currentFloorPlan.updateOpeningRotation(
                roomId || null,
                doorId,
                incrementalRotation
              )
              
              if (success) {
                console.log(`Opening ${doorId} rotation updated by ${incrementalRotation}° (from ${currentRotation}° to ${payload.rotation}°)`)
              }
            }
          }
          found = true;
        }
      } else if (furnitureType === 'bim') {
        const bim = currentFloorPlan.bims.find(
          (b: any) => b.identifier === payload.id || b.id === payload.id
        );
        if (bim) {
          bim.x = payload.x;
          bim.y = payload.y;
          found = true;
        }
      } else if (furnitureType === 'pillar') {
        const pillar = currentFloorPlan.pillars.find(
          (p: any) => p.identifier === payload.id || p.id === payload.id
        );
        if (pillar) {
          pillar.x = payload.x;
          pillar.y = payload.y;
          found = true;
        }
      } else if (furnitureType === 'wall') {
        const wall = currentFloorPlan.walls.find(
          (w: any) => w.identifier === payload.id || w.id === payload.id
        );
        if (wall) {
          wall.x = payload.x;
          wall.y = payload.y;
          found = true;
        }
      }
      if (found) {
        // Reload data from updated FloorPlan model and render
        const updatedFlattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
        viewerRef.current.loadData(
          updatedFlattenedData as Parameters<typeof viewerRef.current.loadData>[0]
        );
        
        viewerRef.current.render(true);
      } else {
        console.warn(`Furniture ${payload.id} not found in ${furnitureType} array`);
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
        // Tìm trong stairs array (có thể là stair hoặc các category khác với type='stair')
        const stair = currentFloorPlan.stairs.find(
          (s: any) => s.identifier === payload.id || s.id === payload.id
        );
        if (stair) {
          if (payload.width !== undefined) {
            stair.width = payload.width;
            // Update dimensions if they exist
            if ((stair as any).dimensions) {
              (stair as any).dimensions[0] = payload.width;
            }
            if ((stair as any).dimensions && payload.height !== undefined) {
              (stair as any).dimensions[1] = payload.height;
            }
          }
          if (payload.height !== undefined) stair.height = payload.height;
          found = true;
          console.log('Stair resized:', { 
            id: payload.id, 
            width: stair.width, 
            height: stair.height,
            payloadWidth: payload.width,
            payloadHeight: payload.height,
            furnitureDataWidth: payload.furnitureData?.width,
            furnitureDataHeight: payload.furnitureData?.height,
          });
          
          // Update furniture data in renderer to ensure drawAll() uses new size
          // furnitureData.width and furnitureData.height are in pixels, keep for renderer
          // stair.width and stair.height in FloorPlan model are in meters
          // Don't reload immediately, only update renderer to avoid double conversion
          if (viewerRef.current) {
            const furnitureRenderer = viewerRef.current.getFurnitureRenderer();
            if (furnitureRenderer) {
              const furnitureItem = furnitureRenderer['furniture'].find(
                (f: any) => (f.identifier || f.id) === payload.id
              );
              if (furnitureItem && payload.furnitureData) {
                // Giữ nguyên pixels từ furnitureData (đã được cập nhật trong handleFurnitureResizeEnd)
                furnitureItem.width = payload.furnitureData.width;
                furnitureItem.height = payload.furnitureData.height;
                console.log('Updated furniture renderer data (pixels):', {
                  id: payload.id,
                  width: furnitureItem.width,
                  height: furnitureItem.height,
                });
                // Chỉ batchDraw để hiển thị thay đổi, không reload để tránh nhân đôi
                const konvaGroup = (furnitureRenderer as any).getGroup();
                if (konvaGroup) {
                  konvaGroup.getLayer()?.batchDraw();
                }
                // Ensure FloorPlan model is updated correctly before returning
                // Don't reload, just return to avoid reload below
                console.log('[RESIZE] Stair resized - updated renderer only, no reload. FloorPlan model updated:', {
                  id: payload.id,
                  stairWidth: stair.width,
                  stairHeight: stair.height,
                  furnitureItemWidth: furnitureItem.width,
                  furnitureItemHeight: furnitureItem.height,
                });
                return;
              }
            }
          }
        } else {
          console.warn('Stair not found:', payload.id, 'in stairs array:', currentFloorPlan.stairs.map((s: any) => ({ id: s.id, identifier: s.identifier })));
        }
      } else if (furnitureType === 'door' || furnitureType === 'opening' || category === 'window') {
        // Window được lưu trong openings array, giống door
        // Search in standalone openings first
        
        let opening = currentFloorPlan.openings.find(
          (o: any) => o.id === payload.id || o.identifier === payload.id
        );
        
        // // If not found in standalone openings, search in room openings
        
        if (opening) {
          console.log('[PAGE RESIZE] BEFORE update - opening in FloorPlan:', {
            id: payload.id,
            x: (opening as any).x,
            y: (opening as any).y,
            width: (opening as any).width,
            transform: opening.transform ? opening.transform.toArray().slice(12, 15) : 'none',
            _rawDimensions: (opening as any)._rawDimensions,
            dimensions: (opening as any).dimensions,
          });

          if (payload.width !== undefined) {
            (opening as any).width = payload.width; // Store in meters for FloorPlan model
            // Update raw dimensions if they exist - _rawDimensions.d1 must be in pixels, not meters
            if ((opening as any)._rawDimensions && payload.furnitureData) {
              // Sử dụng pixels từ furnitureData thay vì meters từ payload.width
              (opening as any)._rawDimensions.d1 = payload.furnitureData.width || payload.width * 100;
            }
            // Update dimensions array if it exists - cũng cần pixels
            if ((opening as any).dimensions && payload.furnitureData) {
              (opening as any).dimensions[0] = payload.furnitureData.width || payload.width * 100;
            }
          }
          if (payload.furnitureData) {
            (opening as any).x = payload.furnitureData.x;
            (opening as any).y = payload.furnitureData.y;
            // Update width and height in pixels to opening for getFlattenedActiveElementsForViewer
            if (payload.furnitureData.width !== undefined) {
              (opening as any).widthPixels = payload.furnitureData.width;
            }
            if (payload.furnitureData.height !== undefined) {
              (opening as any).heightPixels = payload.furnitureData.height;
            }
          }

          console.log('[PAGE RESIZE] AFTER width update - opening in FloorPlan:', {
            id: payload.id,
            x: (opening as any).x,
            y: (opening as any).y,
            width: (opening as any).width,
            transform: opening.transform ? opening.transform.toArray().slice(12, 15) : 'none',
            _rawDimensions: (opening as any)._rawDimensions,
            dimensions: (opening as any).dimensions,
          });
          
          found = true;
        }
      } else if (furnitureType === 'bim') {
        const bim = currentFloorPlan.bims.find(
          (b: any) => b.identifier === payload.id || b.id === payload.id
        );
        if (bim) {
          if (payload.width !== undefined) bim.width = payload.width;
          if (payload.height !== undefined) bim.height = payload.height;
          found = true;
        }
      } else if (furnitureType === 'pillar') {
        const pillar = currentFloorPlan.pillars.find(
          (p: any) => p.identifier === payload.id || p.id === payload.id
        );
        if (pillar) {
          if (payload.size !== undefined) {
            pillar.size = payload.size;
            pillar.width = payload.size;
            pillar.height = payload.size;
          }
          found = true;
        }
      } else if (furnitureType === 'wall' || category === 'structure') {
        // Structure được lưu trong walls array, giống wall
        const wall = currentFloorPlan.walls.find(
          (w: any) => w.identifier === payload.id || w.id === payload.id
        );
        if (wall) {
          if (payload.width !== undefined) wall.width = payload.width;
          if (payload.height !== undefined) wall.height = payload.height;
          found = true;
        }
      } else {
        // Xử lý cho các image furniture khác (equipment, electrical, object, ventilation, structure, shape)
        // Các furniture này không có trong FloorPlan model riêng biệt, chỉ có trong furniture array của renderer
        // Nên chỉ cần cập nhật trong renderer, không cần reload
        found = true;
        console.log('[PAGE RESIZE] Image furniture resized (equipment/electrical/object/etc):', {
          id: payload.id,
          type: furnitureType,
          width: payload.width,
          height: payload.height,
        });
      }
      
      if (found) {
        // Update furniture data in renderer to ensure drawAll() uses new size
        if (viewerRef.current) {
          const furnitureRenderer = viewerRef.current.getFurnitureRenderer();
          if (furnitureRenderer && payload.furnitureData) {
            const furnitureItem = (furnitureRenderer as any)['furniture'].find(
              (f: any) => (f.identifier || f.id) === payload.id
            );
            if (furnitureItem) {
              // Giữ nguyên pixels từ furnitureData (đã được cập nhật trong handleFurnitureResizeEnd)
              furnitureItem.width = payload.furnitureData.width;
              furnitureItem.height = payload.furnitureData.height;
              console.log('[PAGE RESIZE] Updated furniture renderer data (pixels):', {
                id: payload.id,
                width: furnitureItem.width,
                height: furnitureItem.height,
              });
            }
          }
        }
        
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
        } else {
          // Đối với image furniture, chỉ cần batchDraw để hiển thị thay đổi
          // Không cần reload vì chúng không có trong FloorPlan model
          console.log('[PAGE RESIZE] Image furniture resized - only batchDraw, no reload');
          if (viewerRef.current) {
            const furnitureRenderer = viewerRef.current.getFurnitureRenderer();
            if (furnitureRenderer) {
              const konvaGroup = (furnitureRenderer as any).getGroup();
              if (konvaGroup) {
                konvaGroup.getLayer()?.batchDraw();
              }
            }
          }
        }
      } else {
        console.warn(`Furniture ${payload.id} not found in ${furnitureType} array`);
      }
    };

    // Handle furniture selection (unified for all furniture types)
    // Giống room-selection-changed của room
    const handleFurnitureSelected = (payload: { id: string | null; type: string | null , data: any | null}) => {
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
    const handleRoomContextMenu = (payload: { roomId: string; top: number; left: number ,roomData: NewFormatItem}) => {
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
      setRoomCtxMenu({
        visible: true,
        x: payload.left,
        y: payload.top,
        roomId: payload.roomId,
      });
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
    eventBus.on('room-order-changed', handleRoomOrderChanged);
    eventBus.on('rooms-dragged', handleRoomsDragged);
    eventBus.on('room-dragged', handleRoomDragged);
    eventBus.on('room-resized', handleRoomResized);
    eventBus.on('zoom-changed', handleZoomChanged);
    eventBus.on('wall-clicked', handleWallClicked);
    eventBus.on('room-created', handleRoomCreated);
    eventBus.on('structure-created', handleStructureCreated);//TODO
    eventBus.on('facility-created', handleFacilityCreated);//TODO
    // eventBus.on('furniture-created', handleFurnitureCreated);
    eventBus.on('furniture-dragged', handleFurnitureDragged); //TODO
    eventBus.on('furniture-resized', handleFurnitureResized); //TODO
    eventBus.on('furniture-selected', handleFurnitureSelected); //TODO
    eventBus.on('selection-changed', handleSelectionChanged);
    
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
    // Add 09/11/2025
    //eventBus.on('furniture-rotated', handleFurnitureRotated);
    // End of Add 09/11/2025
    // Add room rotate handler
    const handleRoomRotate = (payload: { roomId: string }) => {
      console.log(`[ROTATION] handleRoomRotate called with roomId: ${payload.roomId}`);
      if (viewerRef.current) {
        const roomRenderer = viewerRef.current.getRoomRenderer();
        if (roomRenderer) {
          const currentFloorPlan = floorPlanRef.current;
          
          // Ưu tiên tìm trong RoomEntity (flow mới) trước
          if (currentFloorPlan) {
            const roomEntities = currentFloorPlan.getRoomEntities();
            const roomEntity = roomEntities.find(
              (re) => re.identifier === payload.roomId || String(re.id) === payload.roomId
            );
            
            if (roomEntity) {
              console.log(`[ROTATION] Found RoomEntity with identifier: ${roomEntity.identifier}, calling drawRotationControl`);
              // Sử dụng identifier của RoomEntity
              roomRenderer.drawRotationControl(roomEntity.identifier);
              return;
            }
          }
          
          // Fallback: Tìm trong rooms cũ (flow cũ)
          // const room = currentFloorPlan?.getRoomById(payload.roomId);
          // if (room) {
          //   console.log(`[ROTATION] Found room (flow cũ) with id: ${room.id}, calling drawRotationControl`);
          //   // Sử dụng room.id thay vì payload.roomId vì có thể khác nhau
          //   roomRenderer.drawRotationControl(room.id);
          // } else {
          //   console.log(`[ROTATION] Room not found in both flows, trying with payload.roomId directly`);
          //   // Fallback cuối cùng: thử với payload.roomId trực tiếp
          //   roomRenderer.drawRotationControl(payload.roomId);
          // }
        } else {
          console.error(`[ROTATION] RoomRenderer not found`);
        }
      } else {
        console.error(`[ROTATION] viewerRef.current is null`);
      }
    };
    eventBus.on('room-rotate', handleRoomRotate);
    
    // Add room rotated handler
    const handleRoomRotated = (payload: { roomId: string; angle: number; center: { x: number; y: number; z: number } }) => {
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Tìm room trong flow cũ (this.rooms)
      // const room = currentFloorPlan.getRoomById(payload.roomId);
      
      // Nếu không tìm thấy, tìm trong flow mới (RoomEntity)
      
        const roomEntities = currentFloorPlan.getRoomEntities();
        console.log(`[ROTATE] Searching for RoomEntity with id: ${payload.roomId}, found ${roomEntities.length} entities`);
        if (roomEntities.length > 0) {
          console.log(`[ROTATE] RoomEntity identifiers:`, roomEntities.map(re => re.identifier));
        }
        const roomEntity = roomEntities.find((re) => re.identifier === payload.roomId);
        
        if (roomEntity) {
          console.log(`[ROTATE] Found RoomEntity: ${roomEntity.identifier}, name: ${roomEntity.name}`);
          // Cập nhật rotation cho RoomEntity
          const angleDegrees = payload.angle * (180 / Math.PI);
          
          // Lấy rotation hiện tại từ transform hoặc từ roomEntity.rotation
          const currentRotation = roomEntity.rotation || 0;
          const newRotation = currentRotation + angleDegrees;
          
          // Cập nhật rotation trong RoomEntity
          roomEntity.rotation = newRotation;
          
          // Sử dụng referenceOriginTransform để giữ vị trí gốc khi rotate
          // Nếu không có, tạo từ center hiện tại
          let referenceOriginTransform = roomEntity.attributes?.referenceOriginTransform;
          if (!referenceOriginTransform || !Array.isArray(referenceOriginTransform) || referenceOriginTransform.length < 16) {
            // Tạo referenceOriginTransform từ center
            const centerX = roomEntity.center.x;
            const centerY = roomEntity.center.y;
            const refTransform = new THREE.Matrix4();
            refTransform.setPosition(centerX, 0, centerY); // X, Y (Z trong 3D = Y trong 2D)
            referenceOriginTransform = new Array(16);
            refTransform.toArray(referenceOriginTransform);
            
            // Lưu vào attributes
            if (!roomEntity.attributes) {
              roomEntity.attributes = {};
            }
            roomEntity.attributes.referenceOriginTransform = referenceOriginTransform;
            console.log(`[ROTATE] Created referenceOriginTransform from center:`, { centerX, centerY });
          }
          
          // Lấy vị trí gốc từ referenceOriginTransform (không dùng position từ decompose)
          const refTransformMatrix = new THREE.Matrix4().fromArray(referenceOriginTransform);
          const originPosition = new THREE.Vector3();
          refTransformMatrix.decompose(originPosition, new THREE.Quaternion(), new THREE.Vector3());
          
          // Lấy scale từ transform hiện tại
          const scale = new THREE.Vector3();
          roomEntity.transform.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
          
          // Tạo rotation matrix mới (quay quanh center từ referenceOriginTransform)
          const centerVector = new THREE.Vector3(originPosition.x, originPosition.y, originPosition.z);
          const rotationRad = (newRotation * Math.PI) / 180;
          
          // Tạo transform mới: Translation to center -> Rotation -> Translation back
          const transformToCenter = new THREE.Matrix4().makeTranslation(
            -centerVector.x,
            -centerVector.y,
            -centerVector.z
          );
          const rotationMatrix = new THREE.Matrix4().makeRotationY(rotationRad);
          const transformFromCenter = new THREE.Matrix4().makeTranslation(
            centerVector.x,
            centerVector.y,
            centerVector.z
          );
          
          // Combine: T(center) * R * T(-center)
          // Tính từ trong ra ngoài: T(-center) -> R -> T(center)
          const tempTransform = new THREE.Matrix4()
            .multiplyMatrices(rotationMatrix, transformToCenter);
          const newTransform = new THREE.Matrix4()
            .multiplyMatrices(transformFromCenter, tempTransform);
          
          // Apply scale và giữ vị trí gốc từ referenceOriginTransform
          newTransform.scale(scale);
          newTransform.setPosition(originPosition.x, originPosition.y, originPosition.z);
          
          // Cập nhật transform
          roomEntity.transform.copy(newTransform);
          
          // Cập nhật Konva group rotation
          if (roomEntity.group) {
            roomEntity.group.rotation(newRotation);
            roomEntity.group.getLayer()?.batchDraw();
          }
          
          console.log(`RoomEntity ${payload.roomId} rotated by ${angleDegrees.toFixed(2)}° (total: ${newRotation.toFixed(2)}°)`);
          
          // Chỉ render lại room đã rotate thay vì renderAll() để tránh tạo room mới
          const roomHandler = RoomHandler.getInstance();
          if (roomHandler.isContextReady()) {
            // Chỉ render lại room đã rotate thay vì tất cả rooms
            roomHandler.render(roomEntity);
          }
          
          return;
        } else {
          console.warn(`Room ${payload.roomId} not found in both this.rooms and this.entities for rotation update`);
          return;
        }
      
      
      // Cập nhật rotation trong model (flow cũ)
      // const angleDegrees = payload.angle * (180 / Math.PI);
      // const centerVector = new THREE.Vector3(payload.center.x, payload.center.y, payload.center.z);
      // room.rotate(angleDegrees, centerVector);
      
      // console.log(`Room ${payload.roomId} rotated by ${angleDegrees.toFixed(2)}°`);
      
      // // Chỉ cập nhật room đã rotate thay vì reload/render lại toàn bộ
      // // Điều này tránh tạo room mới
      // const roomRenderer = viewerRef.current.getRoomRenderer();
      // if (roomRenderer) {
      //   // Tìm room data trong renderer
      //   const roomData = roomRenderer.data.find(
      //     (r) => (r.id === payload.roomId || (r as any).identifier === payload.roomId)
      //   );
      //   if (roomData) {
      //     // Cập nhật polygon và transform từ model
      //     roomData.polygon = room.displayPolygon.map(v => ({ x: v.x, y: v.y }));
      //     if (room.floors[0]?.transform) {
      //       roomData.transform = room.floors[0].transform.toArray();
      //     }
      //     // Chỉ cập nhật rotation trực tiếp trên Konva group để tránh tạo room mới
      //     // Tìm room group và cập nhật trực tiếp
      //     const roomIdentifier = (roomData as any).identifier || roomData.id;
      //     // Sử dụng getRoomRenderer để truy cập konvaGroup
      //     const konvaGroup = (roomRenderer as any).konvaGroup;
      //     if (konvaGroup) {
      //       const roomGroup = konvaGroup.findOne(`#${roomIdentifier}`);
      //       if (roomGroup) {
      //         // Cập nhật rotation từ transform
      //         const transform = room.floors[0]?.transform;
      //         if (transform) {
      //           const euler = new THREE.Euler();
      //           euler.setFromRotationMatrix(transform);
      //           const rotationDegrees = euler.z * (180 / Math.PI);
      //           (roomGroup as any).rotation(rotationDegrees);
      //           (roomGroup as any).getLayer()?.batchDraw();
      //         }
      //       }
      //     }
      //   } else {
      //     // Nếu không tìm thấy trong renderer, không làm gì để tránh tạo room mới
      //     console.warn(`[ROTATE] Room ${payload.roomId} not found in renderer, skipping update`);
      //   }
      // } else {
      //   // Nếu không có roomRenderer, không làm gì để tránh tạo room mới
      //   console.warn(`[ROTATE] RoomRenderer not found, skipping update`);
      // }
    };
    eventBus.on('room-rotated', handleRoomRotated);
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

      // Thêm equipment vào FloorPlan model dựa trên type
      if (payload.equipmentType === 'bim') {
        currentFloorPlan.addBim(payload.clonedEquipment);
      } else if (payload.equipmentType === 'pillar') {
        currentFloorPlan.addPillar(payload.clonedEquipment);
      } else if (payload.equipmentType === 'wall') {
        currentFloorPlan.addStandaloneWall(payload.clonedEquipment);
      }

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

      // Thêm stair vào FloorPlan model
      currentFloorPlan.addStair(payload.clonedStair);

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
    
    // [ADD] (lý do thay đổi: xử lý duplicate opening/door)
    // Chức năng: thêm opening/door đã duplicate vào FloorPlan model
    // Lý do: đảm bảo opening duplicate được lưu vào model để có thể render và quản lý
    // Reload và render lại ngay giống như equipment và stair để đảm bảo door duplicate không bị mất

    // Add 09/11/2025
    
    const handleStairRotated = (payload: { stairId: string }) => {
      console.log(`[ROTATION] handleStairRotated called with stairId: ${payload.stairId}`);
      if (viewerRef.current) {
        const furnitureRenderer = viewerRef.current.getFurnitureRenderer();
        if (furnitureRenderer) {
          console.log(`[ROTATION] Calling drawRotationControl for stair: ${payload.stairId}`);
          furnitureRenderer.drawRotationControl(payload.stairId);
        } else {
          console.error(`[ROTATION] FurnitureRenderer not found`);
        }
      } else {
        console.error(`[ROTATION] viewerRef.current is null`);
      }
    };
    eventBus.on('stair-rotate', handleStairRotated);
    // End by Long
    const handleOpeningDuplicated = (payload: { openingId: string; clonedOpening: any }) => {
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !payload.clonedOpening) return;

      // Thêm opening vào FloorPlan model
      currentFloorPlan.addOpening(payload.clonedOpening);
      
      console.log('[DOOR] Duplicated door saved to FloorPlan model:', {
        newId: payload.openingId,
        doorType: payload.clonedOpening.doorType,
        hasDoorType: !!payload.clonedOpening.doorType,
        totalOpenings: currentFloorPlan.openings.length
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
    // Add 09/11/2025
    const handleOpeningRotate = (payload: { openingId: string }) => {
      if (viewerRef.current) {
        viewerRef.current.getFurnitureRenderer()?.drawRotationControl(payload.openingId);
      }
    };
    eventBus.on('opening-rotate', handleOpeningRotate);
    // End of Add 09/11/2025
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
      eventBus.off('entity-container-detected', handleEntityContainerDetected);
      eventBus.off('room-context-menu', handleRoomContextMenu);
      eventBus.off('room-rotate', handleRoomRotate);
      eventBus.off('room-rotated', handleRoomRotated);
      eventBus.off('opening-context-menu', handleDoorContextMenu);
      eventBus.off('stair-context-menu', handleStairContextMenu);
      eventBus.off('furniture-context-menu', handleEquipmentContextMenu);
      eventBus.off('equipment-duplicated', handleEquipmentDuplicated);
      eventBus.off('stair-duplicated', handleStairDuplicated);
      eventBus.off('opening-duplicated', handleOpeningDuplicated);
      eventBus.off('opening-rotate', handleOpeningRotate);
      eventBus.off('stair-rotate', handleStairRotated);
      // Add by Long
      eventBus.off('shape-created', handleShapeCreated);
      eventBus.off('shape-selection-changed', handleShapeSelectionChanged);
      eventBus.off('shape-context-menu', handleShapeContextMenu);
      eventBus.off('shape-update-property', handleShapeUpdateProperty);
      eventBus.off('shape-transformed', handleShapeTransformed);
      eventBus.off('shape-dragged', handleShapeDragged);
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

  const renderFloorPlan = () => {
    const container = document.getElementById('2d-container');
    viewerRef.current = new FloorPlanViewer(container as HTMLElement);
    const viewerInstance = viewerRef?.current;
    viewerInstance.setGridUnit(gridUnit);
    handleAutoLoad();
  };
  const handleAutoLoad = async () => {
    const jsonData = await loadScanData();
    const objectDatas = await ServiceAPI.getInstance().loadObjectJsonData('/assets/object/counting.json', sidebarData);
    
    if (objectDatas) {
      console.log('objectDatas:', objectDatas);
      for (const objectData of objectDatas) {
        const facilityItem: FacilityItem = {
          ...(objectData as BaseItem),
          width: (objectData as any).width || 100,
          height: (objectData as any).height || 100,
        } as FacilityItem;
        
        const objectHandler = ObjectHandler.getInstance();
        const objectEntity = objectHandler.createFromPosition({x: objectData.attributes.x, y: objectData.attributes.y}, facilityItem);
        objectEntity.identifier = uuidv4();
        objectEntity.name = objectData.name_ja;
        if (!objectHandler.isContextReady()) {
          // Dùng facility group cho stairs - chung với door (fitting)
          const facilityGroup = viewerRef.current?.getFacilityGroup();
          const mainLayer = viewerRef.current?.getMainLayer();
          const eventBus = EventBus.getInstance();
          const scale = viewerRef.current?.getScale();
          
          if (facilityGroup && mainLayer) {
            objectHandler.setRenderingContext(
              eventBus,
              scale || 100,
              facilityGroup,
              mainLayer
            );
          } else {
            console.warn('[OBJECT] Cannot setup context: missing facilityGroup or mainLayer');
          }
        }
        objectHandler.addEntity(objectEntity);
        objectHandler.render(objectEntity);
      }
    }

    if (jsonData) {
      const loadedFloorPlan = FloorPlan.fromJson(jsonData) as FloorPlan;
      
      floorPlanRef.current = loadedFloorPlan;
      
      viewerRef.current?.setFloorPlan(loadedFloorPlan);
      
      const flattenedData = loadedFloorPlan?.getFlattenedActiveElementsForViewer();
      viewerRef.current?.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
    }
    viewerRef.current?.render();
  };
  const loadScanData = async () => {
    try {
      const response = await fetch('/assets/data.json');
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
    console.log('Draw room:', roomItem, 'drawMode:', drawMode);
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
          viewerRef.current.enableStructureDrawing(DrawMode.DRAG, structureItem);        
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
    
    // Always update viewer after successful duplication (both Room and RoomEntity)
    // Sử dụng render(false) để đảm bảo rooms được render lại với walls đầy đủ
    const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
    
    viewerRef.current?.loadData(
      flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
    );
    viewerRef.current?.render(false); // render(false) để render lại rooms với walls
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

  const handleCtxRotate = (roomId: string) => {
    console.log(`[ROTATION] handleCtxRotate called with roomId: ${roomId}`);
    setSelectedRoomId(roomId);
    // Emit event để gọi drawRotationControl
    EventBus.getInstance().emit('room-rotate', { roomId });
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

    // Helper function to delete from equipment array
    const deleteFromArray = (array: any[], id: string): boolean => {
      const index = array.findIndex(
        (item: any) => item.identifier === id || item.id === id
      );
      if (index > -1) {
        array.splice(index, 1);
        return true;
      }
      return false;
    };

    // Delete based on element type
    if (selectedElementType === 'room') {
      success = currentFloorPlan.deleteRoom(selectedElementId);
    } else if (selectedElementType === 'door') {
      success = currentFloorPlan.deleteOpening(selectedElementId);
    } else if (selectedElementType === 'stair') {
      success = currentFloorPlan.deleteStair(selectedElementId);
    } else if (selectedElementType === 'bim') {
      success = deleteFromArray(currentFloorPlan.bims, selectedElementId);
    } else if (selectedElementType === 'pillar') {
      success = deleteFromArray(currentFloorPlan.pillars, selectedElementId);
    } else if (selectedElementType === 'wall') {
      success = deleteFromArray(currentFloorPlan.walls, selectedElementId);
    }

    if (success) {
      console.log(`${selectedElementType} deleted successfully`);
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);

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

  
  // End add

  return (
    <div className='border-light-grey overflow-hidden rounded-xl border bg-[#fff]'>
      <Header />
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
        />
        <div className='relative h-[inherit]'>
          {/* [ADD] Room Context Menu: Duplicate / BringToFront / SendToBack */}
          {roomCtxMenu.visible && roomCtxMenu.roomId && (
            <div
              className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: roomCtxMenu.y, left: roomCtxMenu.x }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>Room ID: {roomCtxMenu.roomId}</div>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => roomCtxMenu.roomId && handleCtxDuplicate(roomCtxMenu.roomId)}
              >
                Duplicate
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => roomCtxMenu.roomId && handleCtxBringToFront(roomCtxMenu.roomId)}
              >
                Bring to Front
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => roomCtxMenu.roomId && handleCtxSendToBack(roomCtxMenu.roomId)}
              >
                Send to Back
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => roomCtxMenu.roomId && handleCtxRotate(roomCtxMenu.roomId)}
              >
                Rotate
              </button>
            </div>
          )}
          {/* [ADD] Door Context Menu: Log info / Delete */}
          {doorCtxMenu.visible && doorCtxMenu.doorId && (
            <div
              className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: doorCtxMenu.y, left: doorCtxMenu.x }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>Door ID: {doorCtxMenu.doorId}</div>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  console.log('[UI] Duplicate Door clicked:', doorCtxMenu.doorId);
                  // [ADD] Duplicate door via OpeningRenderer
                  EventBus.getInstance().emit('opening-duplicate', { openingId: doorCtxMenu.doorId! });
                  setDoorCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Duplicate Door
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  // [ADD] Bring door to front in Konva layer
                  EventBus.getInstance().emit('opening-bring-to-front', { openingId: doorCtxMenu.doorId! });
                  setDoorCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Bring to Front
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  // [ADD] Send door to back in Konva layer
                  EventBus.getInstance().emit('opening-send-to-back', { openingId: doorCtxMenu.doorId! });
                  setDoorCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Send to Back
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  // [ADD] Send door to back in Konva layer
                  EventBus.getInstance().emit('opening-rotate', { openingId: doorCtxMenu.doorId! });
                  setDoorCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Rotate
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600'
                onClick={() => {
                  // Delete door via FloorPlan model
                  const currentFloorPlan = floorPlanRef.current;
                  if (!currentFloorPlan || !viewerRef.current) {
                    setDoorCtxMenu((s) => ({ ...s, visible: false }));
                    return;
                  }

                  const success = currentFloorPlan.deleteOpening(doorCtxMenu.doorId!);
                  if (success) {
                    console.log('[DOOR] Door deleted:', doorCtxMenu.doorId);
                    
                    // Reload and render
                    const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
                    viewerRef.current.loadData(
                      flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
                    );
                    viewerRef.current.render(true);
                  }
                  setDoorCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Delete Door
              </button>
            </div>
          )}
          {/* [ADD] Stair Context Menu: Bring to Front / Send to Back */}
          {stairCtxMenu.visible && stairCtxMenu.stairId && (
            <div
              className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: stairCtxMenu.y, left: stairCtxMenu.x }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>Stair ID: {stairCtxMenu.stairId}</div>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  console.log('[UI] Duplicate Stair clicked:', stairCtxMenu.stairId);
                  EventBus.getInstance().emit('stair-duplicate', { stairId: stairCtxMenu.stairId! });
                  setStairCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Duplicate Stair
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  EventBus.getInstance().emit('stair-bring-to-front', { stairId: stairCtxMenu.stairId! });
                  setStairCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Bring to Front
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  EventBus.getInstance().emit('stair-send-to-back', { stairId: stairCtxMenu.stairId! });
                  setStairCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Send to Back
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  // [ADD] Send door to back in Konva layer
                  EventBus.getInstance().emit('stair-rotate', { stairId: stairCtxMenu.stairId! });
                  setStairCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Rotate
              </button>
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600'
                onClick={() => {
                  // Delete stair via FloorPlan model
                  const currentFloorPlan = floorPlanRef.current;
                  if (!currentFloorPlan || !viewerRef.current) {
                    setStairCtxMenu((s) => ({ ...s, visible: false }));
                    return;
                  }

                  const success = currentFloorPlan.deleteStair(stairCtxMenu.stairId!);
                  if (success) {
                    console.log('[STAIR] Stair deleted:', stairCtxMenu.stairId);
                    
                    // Reload and render
                    const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
                    viewerRef.current.loadData(
                      flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
                    );
                    viewerRef.current.render(true);
                  }
                  setStairCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Delete Stair
              </button>
            </div>
          )}
          {/* [ADD] Equipment Context Menu: Duplicate / Bring to Front / Send to Back / Delete */}
          {/* (lý do thay đổi: thêm context menu cho equipment - BIM/Pillar/Wall) */}
          {/* Chức năng: hiển thị menu ngữ cảnh khi right-click vào equipment */}
          {/* Lý do: cung cấp các tùy chọn duplicate, bring/send, delete cho equipment */}
          {equipmentCtxMenu.visible && equipmentCtxMenu.equipmentId && equipmentCtxMenu.equipmentType && (
            <div
              className='absolute z-[60] min-w-[180px] rounded-md bg-white shadow-lg border border-gray-200'
              style={{ top: equipmentCtxMenu.y, left: equipmentCtxMenu.x }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className='px-3 py-2 text-xs text-gray-500 border-b'>
                {equipmentCtxMenu.equipmentType.charAt(0).toUpperCase() + equipmentCtxMenu.equipmentType.slice(1)} ID: {equipmentCtxMenu.equipmentId}
              </div>
              {/* [ADD] Duplicate Equipment button */}
              {/* Chức năng: duplicate equipment (bim/pillar/wall) */}
              {/* Lý do: cho phép người dùng nhanh chóng tạo bản sao của equipment */}
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  console.log('[UI] Duplicate Equipment clicked:', equipmentCtxMenu.equipmentId, equipmentCtxMenu.equipmentType);
                  EventBus.getInstance().emit('equipment-duplicate', { 
                    equipmentId: equipmentCtxMenu.equipmentId!,
                    equipmentType: equipmentCtxMenu.equipmentType!,
                  });
                  setEquipmentCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Duplicate {equipmentCtxMenu.equipmentType.charAt(0).toUpperCase() + equipmentCtxMenu.equipmentType.slice(1)}
              </button>
              {/* [ADD] Bring Equipment to Front button */}
              {/* Chức năng: đưa equipment lên trên cùng */}
              {/* Lý do: cho phép điều chỉnh thứ tự hiển thị của equipment */}
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  EventBus.getInstance().emit('equipment-bring-to-front', { 
                    equipmentId: equipmentCtxMenu.equipmentId!,
                    equipmentType: equipmentCtxMenu.equipmentType!,
                  });
                  setEquipmentCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Bring to Front
              </button>
              {/* [ADD] Send Equipment to Back button */}
              {/* Chức năng: đưa equipment xuống dưới cùng */}
              {/* Lý do: cho phép điều chỉnh thứ tự hiển thị của equipment */}
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100'
                onClick={() => {
                  EventBus.getInstance().emit('equipment-send-to-back', { 
                    equipmentId: equipmentCtxMenu.equipmentId!,
                    equipmentType: equipmentCtxMenu.equipmentType!,
                  });
                  setEquipmentCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Send to Back
              </button>
              {/* [ADD] Delete Equipment button */}
              {/* Chức năng: xóa equipment (bim/pillar/wall) */}
              {/* Lý do: cho phép người dùng xóa equipment đã chọn */}
              <button
                className='w-full text-left px-3 py-2 hover:bg-gray-100 text-red-600'
                onClick={() => {
                  // Delete equipment via FloorPlan model
                  const currentFloorPlan = floorPlanRef.current;
                  if (!currentFloorPlan || !viewerRef.current) {
                    setEquipmentCtxMenu((s) => ({ ...s, visible: false }));
                    return;
                  }

                  const equipmentType = equipmentCtxMenu.equipmentType!;
                  const equipmentId = equipmentCtxMenu.equipmentId!;
                  let success = false;

                  // Helper function to delete from equipment array
                  const deleteFromArray = (array: any[], id: string): boolean => {
                    const index = array.findIndex(
                      (item: any) => item.identifier === id || item.id === id
                    );
                    if (index > -1) {
                      array.splice(index, 1);
                      return true;
                    }
                    return false;
                  };

                  // Delete based on equipment type
                  if (equipmentType === 'bim') {
                    success = deleteFromArray(currentFloorPlan.bims, equipmentId);
                  } else if (equipmentType === 'pillar') {
                    success = deleteFromArray(currentFloorPlan.pillars, equipmentId);
                  } else if (equipmentType === 'wall') {
                    success = deleteFromArray(currentFloorPlan.walls, equipmentId);
                  }

                  if (success) {
                    console.log(`[${equipmentType.toUpperCase()}] ${equipmentType} deleted:`, equipmentId);
                    
                    // Reload and render
                    const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
                    viewerRef.current.loadData(
                      flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
                    );
                    viewerRef.current.render(true);
                  }
                  setEquipmentCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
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
                        viewerRef.current.getShapeRenderer()?.updateShapeProperties(shapeCtxMenu.shapeId!, {
                          fill: shape.fill
                        });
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
                        viewerRef.current.getShapeRenderer()?.updateShapeProperties(shapeCtxMenu.shapeId!, {
                          stroke: shape.stroke
                        });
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
                        viewerRef.current.getShapeRenderer()?.updateShapeProperties(shapeCtxMenu.shapeId!, {
                          stroke: shape.stroke
                        });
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
                        viewerRef.current.getShapeRenderer()?.updateShapeProperties(shapeCtxMenu.shapeId!, {
                          fill: shape.fill
                        });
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
                        viewerRef.current.getShapeRenderer()?.updateShapeProperties(shapeCtxMenu.shapeId!, {
                          fill: shape.fill
                        });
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
                      viewerRef.current.getShapeRenderer()?.updateShapeProperties(shapeCtxMenu.shapeId!, {
                        strokeWidth: shape.strokeWidth
                      });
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
          <div
            id='2d-container'
            className='absolute top-0 right-0 bottom-0 left-0 h-full bg-[#f1f2f3]'
          ></div>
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
                    Duplicate {!selectedRoomId && '(Select a room)'}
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
                    Bring to Front {!selectedRoomId && '(Select a room)'}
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
                    Send to Back {!selectedRoomId && '(Select a room)'}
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
    </div>
  );
};

export default Page2D;
