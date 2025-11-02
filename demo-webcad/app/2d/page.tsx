'use client';
import { useEffect, useRef, useState } from 'react';
import Header from './components/Header';
import SidebarLeft from './components/SidebarLeft';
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
} from 'lucide-react';
import { FloorPlanViewer, DrawMode, FloorPlan, Room, EventBus, CreatedRoomPayload } from '../../../src';
import { StairType } from '../../../src/FloorPlan/types/StairType';
import { EquipmentType } from '../../../src/FloorPlan/types';
import { cn } from '../../lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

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
    
    const handleRoomSelected = (selectedRoomIds: string[]) => {
      setSelectedRoomId(selectedRoomIds.length > 0 ? selectedRoomIds[0] : null);
    };

    const handleRoomDeleted = (_e: { 
      roomId: string; 
      roomName: string;
      roomsRemaining: number;
    }) => {
      setSelectedRoomId(null);
    };
    
    const handleRoomDuplicated = (event: { 
      originalRoomId: string;
      newRoomId: string;
      newRoomName: string;
    }) => {
      setSelectedRoomId(event.newRoomId);
    };
    
    const handleRoomOrderChanged = (event: {
      roomId: string;
      roomName: string;
      action: string;
    }) => {
      console.log('Room order changed:', event);
    };
    
    const handleRoomsDragged = (payload: Array<{ roomId: string; delta: { x: number; y: number } }>) => {
      payload.forEach(({ roomId, delta }) => {
        const room = floorPlanRef.current.getRoomById(roomId);
        if (room && room.floors.length > 0) {
          const transform = room.floors[0].transform;
          const currentTransform = transform.toArray();
          currentTransform[12] += delta.x;
          currentTransform[14] += delta.y;
          transform.fromArray(currentTransform);
        }
      });
    };
    
    const handleRoomResized = (payload: { 
      roomId: string; 
      newPolygon: { x: number; y: number }[];
      newCenter: { x: number; y: number };
      newTransform: number[];
    }) => {
      console.log('Room resized:', payload);
      floorPlanRef.current.updateRoomGeometry(
        payload.roomId,
        payload.newPolygon,
        payload.newCenter,
        payload.newTransform
      );
    };
    
    const handleZoomChanged = (event: { scale: number; percentage: number }) => {
      setCurrentZoom(event.scale);
    };
    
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
        const success = currentFloorPlan.addWall(payload.roomId, payload.wallId);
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
        const success = currentFloorPlan.removeWall(payload.roomId, payload.wallId);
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
      console.log('Room created:', payload);
      const currentFloorPlan = floorPlanRef.current;
      
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Create new room from raw data
      const newRoom = new Room(payload.rawRoomData, 0);
      
      // Add the new room to the floor plan
      currentFloorPlan.rooms.push(newRoom);
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);
      
      // Optionally select the new room
      setSelectedRoomId(newRoom.id);
    };

    const handleStairCreated = (payload: any) => {
      console.log('🪜 Stair created:', payload);
      
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Extract stair data from payload
      const stairData = payload.element;
      if (!stairData) return;
      console.log('stairData', stairData);
      // Add stair to FloorPlan model
      currentFloorPlan.addStair(stairData);
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);
    };

    const handleDoorCreated = (payload: any) => {
      console.log('🚪 Door created:', payload);
      
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Extract door data from payload
      const doorData = payload.element;
      if (!doorData) return;
      console.log('doorData', doorData);
      
      // Add door to FloorPlan model (adds to openings array)
      currentFloorPlan.addOpening(doorData);
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);
    };

    const handleBimCreated = (payload: any) => {
      console.log('🏗️ BIM created:', payload);
      
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Extract bim data from payload
      const bimData = payload.element;
      if (!bimData) return;
      console.log('bimData', bimData);
      
      // Add bim to FloorPlan model
      currentFloorPlan.addBim(bimData);
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);
    };

    const handlePillarCreated = (payload: any) => {
      console.log('🏛️ Pillar created:', payload);
      
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Extract pillar data from payload
      const pillarData = payload.element;
      if (!pillarData) return;
      console.log('pillarData', pillarData);
      
      // Add pillar to FloorPlan model
      currentFloorPlan.addPillar(pillarData);
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);
    };

    const handleWallCreated = (payload: any) => {
      console.log('🧱 Wall created:', payload);
      
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // Extract wall data from payload
      const wallData = payload.element;
      if (!wallData) return;
      console.log('wallData', wallData);
      
      // Add wall to FloorPlan model
      currentFloorPlan.addStandaloneWall(wallData);
      
      // Reload and render
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current.render(true);
    };

    // Handle furniture drag events - update position in FloorPlan model
    // Unified handler for all furniture types (stair, door, bim, pillar, wall)
    const handleEquipmentDragged = (payload: { id: string; x: number; y: number }) => {
      console.log('🔧 Furniture dragged:', payload);
      const currentFloorPlan = floorPlanRef.current;
      if (!currentFloorPlan || !viewerRef.current) return;
      
      // First, find the furniture item in furniture list to get its type
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      const furnitureItem = flattenedData.furniture.find(
        (item: any) => item.identifier === payload.id || item.id === payload.id
      );
      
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
      } else if (furnitureType === 'door') {
        const opening = currentFloorPlan.openings.find(
          (o: any) => o.id === payload.id || o.identifier === payload.id
        );
        if (opening) {
          // Update position for user-drawn doors (have x, y properties)
          (opening as any).x = payload.x;
          (opening as any).y = payload.y;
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

    // Handle furniture selection (unified for all furniture types)
    const handleFurnitureSelected = (payload: { id: string; type: string }) => {
      console.log('🔧 Furniture selected:', payload);
      setSelectedElementId(payload.id);
      // Type cast payload.type to valid elementType
      const validTypes = ['door', 'stair', 'bim', 'pillar', 'wall'] as const;
      const elementType = validTypes.includes(payload.type as any) 
        ? (payload.type as 'door' | 'stair' | 'bim' | 'pillar' | 'wall')
        : null;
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
    const handleRoomContextMenu = (payload: { roomId: string; top: number; left: number }) => {
      // Log room info to console for debugging/requested output
      const room = floorPlanRef.current?.getRoomById(payload.roomId);
      console.log('🖱️ Room context menu:', {
        roomId: payload.roomId,
        roomName: room?.name,
        center: room?.getCenter?.(),
        // Display polygon points length to avoid dumping huge arrays
        displayPolygonPoints: room?.displayPolygon?.length,
        floors: room?.floors?.length,
      });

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
    };
    
    eventBus.on('grid-module-changed', handleGridModuleChanged);
    eventBus.on('room-selection-changed', handleRoomSelected);
    eventBus.on('room-deleted', handleRoomDeleted);
    eventBus.on('room-duplicated', handleRoomDuplicated);
    eventBus.on('room-order-changed', handleRoomOrderChanged);
    eventBus.on('rooms-dragged', handleRoomsDragged);
    eventBus.on('room-resized', handleRoomResized);
    eventBus.on('zoom-changed', handleZoomChanged);
    eventBus.on('wall-clicked', handleWallClicked);
    eventBus.on('room-created', handleRoomCreated);
    eventBus.on('stair-created', handleStairCreated);
    eventBus.on('door-created', handleDoorCreated);
    eventBus.on('bim-created', handleBimCreated);
    eventBus.on('pillar-created', handlePillarCreated);
    eventBus.on('wall-created', handleWallCreated);
    eventBus.on('equipment-dragged', handleEquipmentDragged);
    eventBus.on('furniture-selected', handleFurnitureSelected);
    eventBus.on('selection-changed', handleSelectionChanged);
    eventBus.on('room-context-menu', handleRoomContextMenu);
    
    // [ADD] Show door context menu on right-click
    const handleDoorContextMenu = (payload: { openingId: string; openingData: unknown; top: number; left: number }) => {
      // Log door info to console for debugging/requested output
      console.log('🖱️ Door context menu:', {
        doorId: payload.openingId,
        data: payload.openingData,
      });

      setSelectedElementId(payload.openingId);
      setSelectedElementType('door');
      setDoorCtxMenu({ visible: true, x: payload.left, y: payload.top, doorId: payload.openingId });
    };
    eventBus.on('opening-context-menu', handleDoorContextMenu);
    window.addEventListener('click', handleGlobalClick);
    
    return () => {
      eventBus.off('grid-module-changed', handleGridModuleChanged);
      eventBus.off('room-selection-changed', handleRoomSelected);
      eventBus.off('room-deleted', handleRoomDeleted);
      eventBus.off('room-duplicated', handleRoomDuplicated);
      eventBus.off('room-order-changed', handleRoomOrderChanged);
      eventBus.off('rooms-dragged', handleRoomsDragged);
      eventBus.off('room-resized', handleRoomResized);
      eventBus.off('zoom-changed', handleZoomChanged);
      eventBus.off('wall-clicked', handleWallClicked);
      eventBus.off('room-created', handleRoomCreated);
      eventBus.off('stair-created', handleStairCreated);
      eventBus.off('door-created', handleDoorCreated);
      eventBus.off('bim-created', handleBimCreated);
      eventBus.off('pillar-created', handlePillarCreated);
      eventBus.off('wall-created', handleWallCreated);
      eventBus.off('equipment-dragged', handleEquipmentDragged);
      eventBus.off('furniture-selected', handleFurnitureSelected);
      eventBus.off('selection-changed', handleSelectionChanged);
      eventBus.off('room-context-menu', handleRoomContextMenu);
      eventBus.off('opening-context-menu', handleDoorContextMenu);
      window.removeEventListener('click', handleGlobalClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderFloorPlan = () => {
    const container = document.getElementById('2d-container');
    viewerRef.current = new FloorPlanViewer(container as HTMLElement);
    const viewerInstance = viewerRef?.current;
    viewerInstance.setGridUnit(gridUnit);
    handleAutoLoad();
  };
  const handleAutoLoad = async () => {
    const jsonData = await loadScanData();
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
      const response = await fetch('/assets/BIM2.json');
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
  const handleDrawRoom = (roomType: { id: number; key: string; name: string; image: string } | null) => {
    console.log('Draw room:', roomType);
    if (viewerRef.current) {
      if (roomType) {
        // Enable drawing mode with room type object
        viewerRef.current.enableRoomDrawing(DrawMode.DRAG, roomType);
      } else {
        // Disable drawing mode when deselected
        viewerRef.current.disableRoomDrawing();
      }
    }
  };

  // Handle door drawing from sidebar
  const handleDrawDoor = (doorType: { id: number; key: string; name: string; image: string } | null) => {
    console.log('Draw door:', doorType);
    if (viewerRef.current) {
      if (doorType) {
        // Enable drawing mode with door type object
        viewerRef.current.enableDoorDrawing(doorType);
      } else {
        // Disable drawing mode when deselected
        viewerRef.current.disableDoorDrawing();
      }
    }
  };

  // Handle stair drawing from sidebar
  const handleDrawStair = (stairType: StairType | null) => {
    console.log('Draw stair:', stairType);
    if (viewerRef.current) {
      if (stairType) {
        // Enable stair drawing mode
        viewerRef.current.enableStairDrawing(stairType);
      } else {
        // Disable drawing mode when deselected
        viewerRef.current.disableStairDrawing();
      }
    }
  };

  // Handle equipment drawing from sidebar
  const handleDrawEquipment = (equipmentType: EquipmentType | null) => {
    console.log('Draw equipment:', equipmentType);
    if (viewerRef.current) {
      if (equipmentType) {
        // Enable equipment drawing mode
        viewerRef.current.enableEquipmentDrawing(equipmentType);
      } else {
        // Disable drawing mode when deselected
        viewerRef.current.disableEquipmentDrawing();
      }
    }
  };

  // Handle duplicate room
  const handleDuplicate = () => {
    const currentFloorPlan = floorPlanRef.current;
    if (!selectedRoomId || !currentFloorPlan) {
      return;
    }
    // Use smaller offset - project uses meters as unit, so 0.5m = 50cm offset
    const duplicatedRoom = currentFloorPlan.duplicateRoom(selectedRoomId, {
      x: 0.5,  // 0.5 meters (50 cm) to the right
      y: 0.5,  // 0.5 meters (50 cm) up
      z: 0,
    });

    if (duplicatedRoom) {
      
      
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      
      viewerRef.current?.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current?.render(true);
      
    }
  };

  // [ADD] Context menu action handlers using specific roomId
  const handleCtxDuplicate = (roomId: string) => {
    setSelectedRoomId(roomId);
    handleDuplicate();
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

  // Handle bring to front
  const handleBringToFront = () => {
    const currentFloorPlan = floorPlanRef.current;
    if (!selectedRoomId || !currentFloorPlan) {
      console.warn('No room selected for bringing to front');
      return;
    }

    const success = currentFloorPlan.bringtofont(selectedRoomId);

    if (success) {
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current?.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current?.render(true);
    }
  };

  // Handle send to back
  const handleSendToBack = () => {
    const currentFloorPlan = floorPlanRef.current;
    if (!selectedRoomId || !currentFloorPlan) {
      console.warn('No room selected for sending to back');
      return;
    }

    const success = currentFloorPlan.sendtoback(selectedRoomId);

    if (success) {
      const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
      viewerRef.current?.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
      viewerRef.current?.render(true);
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
      success = currentFloorPlan.deleteRoom(selectedElementId);
    } else if (selectedElementType === 'door') {
      success = currentFloorPlan.deleteOpening(selectedElementId);
    } else if (selectedElementType === 'stair') {
      success = currentFloorPlan.deleteStair(selectedElementId);
    } else if (selectedElementType === 'bim') {
      // Delete BIM from bims array
      const bimIndex = currentFloorPlan.bims.findIndex(
        (b: any) => b.identifier === selectedElementId || b.id === selectedElementId
      );
      if (bimIndex > -1) {
        currentFloorPlan.bims.splice(bimIndex, 1);
        success = true;
      }
    } else if (selectedElementType === 'pillar') {
      // Delete pillar from pillars array
      const pillarIndex = currentFloorPlan.pillars.findIndex(
        (p: any) => p.identifier === selectedElementId || p.id === selectedElementId
      );
      if (pillarIndex > -1) {
        currentFloorPlan.pillars.splice(pillarIndex, 1);
        success = true;
      }
    } else if (selectedElementType === 'wall') {
      // Delete wall from walls array
      const wallIndex = currentFloorPlan.walls.findIndex(
        (w: any) => w.identifier === selectedElementId || w.id === selectedElementId
      );
      if (wallIndex > -1) {
        currentFloorPlan.walls.splice(wallIndex, 1);
        success = true;
      }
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

  return (
    <div className='border-light-grey overflow-hidden rounded-xl border bg-[#fff]'>
      <Header />
      <div
        className={cn(
          'relative grid h-[calc(100dvh-4rem)] min-h-[40rem] overflow-hidden transition-all duration-500 grid-cols-[24rem_1fr]'
        )}
      >
        <SidebarLeft 
          onDrawRoom={handleDrawRoom} 
          onDrawDoor={handleDrawDoor}
          onDrawStair={handleDrawStair}
          onDrawEquipment={handleDrawEquipment}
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
                  console.log('🗒️ Door info requested:', doorCtxMenu.doorId);
                  setDoorCtxMenu((s) => ({ ...s, visible: false }));
                }}
              >
                Log Door Info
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
                    console.log('🚪 Door deleted:', doorCtxMenu.doorId);
                    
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
          {/* Wall Edit Mode Indicator */}
          {wallEditMode && (
            <div className={cn(
              'absolute top-4 left-1/2 transform -translate-x-1/2 z-50 px-6 py-3 rounded-lg shadow-lg flex items-center gap-3',
              wallEditMode === 'add' ? 'bg-blue-500 text-white' : 'bg-red-500 text-white'
            )}>
              <div className='font-semibold'>
                {wallEditMode === 'add' ? '🔧 Add Wall Mode' : '✂️ Remove Wall Mode'}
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
                      onClick={handleDuplicate}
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
    </div>
  );
};

export default Page2D;
