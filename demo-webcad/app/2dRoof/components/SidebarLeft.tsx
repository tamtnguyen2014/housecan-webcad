import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { Element, BaseItem, RoomItem, StairItem, FittingItem, FacilityItem, StructureItem, ShapeItem } from '../constants/DataTypes';
import { Category } from '../constants/DataEnum';

import { ShapeType as FloorPlanShapeType } from '../../../../src/FloorPlan/types/ShapeData';
import { DrawMode } from '../../../../src/FloorPlan/presentation/helpers/RoomDrawHelper';

interface SidebarLeftProps {
  sidebarData: Element<BaseItem>[];
  onDrawRoom?: (roomItem: RoomItem | null, drawMode?: DrawMode) => void;
  onDrawStructure?: (structureItem: StructureItem | null) => void;
  onDrawFacility?: (facilityItem: FacilityItem | null) => void;
  // Add by Long
  onDrawShape?: (shapeType: FloorPlanShapeType | null) => void;
  // End add
  onDrawRoof?: (mode: DrawMode | null) => void;
  hasSelectedRoofStyle?: boolean; // Flag to show overhang input after selecting roof style
  onOverhangChange?: (value: number) => void; // Callback when overhang value changes
  onRiseChange?: (value: number) => void;
  onSlopeChange?: (value: number) => void;
  currentOverhang?: number;
  currentRise?: number;
  currentRun?: number;
  isRoofVisible?: boolean;
  onToggleRoofVisibility?: (visible: boolean) => void;
  isChidoriEnabled?: boolean;
  onToggleChidori?: (enabled: boolean) => void;
}

const SidebarLeft = ({
  sidebarData,
  onDrawRoom,
  onDrawFacility,
  onDrawStructure,
  onDrawShape,
  onDrawRoof,
  hasSelectedRoofStyle,
  onOverhangChange,
  onRiseChange,
  onSlopeChange,
  currentOverhang,
  currentRise,
  currentRun,
  isRoofVisible = true,
  onToggleRoofVisibility,
  isChidoriEnabled = false,
  onToggleChidori
}: SidebarLeftProps) => {
  const [selectedRoomItem, setSelectedRoomItem] = useState<RoomItem | null>(null);
  const [selectedFacilityItem, setSelectedFacilityItem] = useState<FacilityItem | null>(null);
  const [selectedStructureItem, setSelectedStructureItem] = useState<StructureItem | null>(null);
  const [roomDrawMode, setRoomDrawMode] = useState<DrawMode>(DrawMode.DRAG); // ✅ State để track draw mode
  const [roofDrawMode, setRoofDrawMode] = useState<DrawMode>(DrawMode.DRAG);
  const [isRoofModeActive, setIsRoofModeActive] = useState<boolean>(false);
  const [roofOverhang, setRoofOverhang] = useState<number>(400); // Overhang value in mm
  const [roofRise, setRoofRise] = useState<number>(150); // Rise value in mm - default 150
  const [roofRun, setRoofRun] = useState<number>(300); // Run value in mm - default 300

  // Sync state with props
  useEffect(() => {
    if (currentOverhang !== undefined) {
      setRoofOverhang(currentOverhang);
    }
  }, [currentOverhang]);

  useEffect(() => {
    if (currentRise !== undefined) {
      setRoofRise(currentRise);
    }
  }, [currentRise]);

  useEffect(() => {
    if (currentRun !== undefined) {
      setRoofRun(currentRun);
    }
  }, [currentRun]);

  const sidebarLeftData = sidebarData;
  // Add by Long
  const [selectedShapeType, setSelectedShapeType] = useState<FloorPlanShapeType | null>(null);
  //console.log("SIDE DATA", sidebarLeftData)

  // Thêm handler
  const handleShapeClick = (shape: ShapeItem) => {
    const shapeKey = shape.key as FloorPlanShapeType;
    const newShapeType = selectedShapeType === shapeKey ? null : shapeKey;
    setSelectedShapeType(newShapeType);
    setIsRoofModeActive(false); // Clear roof mode
    // setSelectedRoomType(null);
    // setSelectedFurnitureType(null);

    if (onDrawShape) {
      onDrawShape(newShapeType as FloorPlanShapeType | null);
    }
  };

  const handleRoomClick = (roomItem: RoomItem) => {
    console.log('Room clicked:', roomItem);
    // Toggle: if already selected, deselect it
    const newRoomItem = selectedRoomItem?.id === roomItem.id ? null : roomItem;
    setSelectedRoomItem(newRoomItem);
    setSelectedFacilityItem(null); // Clear furniture selection
    setSelectedStructureItem(null); // Clear structure selection
    setIsRoofModeActive(false); // Clear roof mode
    // Always call callback to notify parent of state change (including deselection)
    // ✅ Pass drawMode khi gọi callback
    if (onDrawRoom) {
      onDrawRoom(newRoomItem, roomDrawMode);
    }
  };

  // ✅ Handler để thay đổi draw mode
  const handleDrawModeChange = (mode: DrawMode) => {
    setRoomDrawMode(mode);
    // Nếu đã có room được chọn, update lại với mode mới
    if (selectedRoomItem && onDrawRoom) {
      onDrawRoom(selectedRoomItem, mode);
    }
  };

  const handleFacilityClick = (facilityItem: FacilityItem) => {
    console.log('Facility clicked:', facilityItem);
    // Toggle: if already selected, deselect it
    const newFacilityItem = selectedFacilityItem?.id === facilityItem.id ? null : facilityItem;
    setSelectedFacilityItem(newFacilityItem);
    setSelectedRoomItem(null); // Clear room selection
    setSelectedStructureItem(null); // Clear structure selection
    setIsRoofModeActive(false); // Clear roof mode
    // Call callback to notify parent
    if (onDrawFacility) {
      onDrawFacility(newFacilityItem);
    }
  };

  const handleStructureClick = (structureItem: StructureItem) => {
    console.log('Structure clicked:', structureItem);
    // Toggle: if already selected, deselect it
    const newStructureItem = selectedStructureItem?.id === structureItem.id ? null : structureItem;
    setSelectedStructureItem(newStructureItem);
    setSelectedFacilityItem(null); // Clear facility selection
    setSelectedRoomItem(null); // Clear room selection
    setIsRoofModeActive(false); // Clear roof mode
    if (onDrawStructure) {
      onDrawStructure(newStructureItem);
    }
  };

  const handleRoofModeChange = (mode: DrawMode) => {
    setIsRoofModeActive(true);
    setRoofDrawMode(mode);

    // Clear other selections
    setSelectedRoomItem(null);
    setSelectedFacilityItem(null);
    setSelectedStructureItem(null);
    setSelectedShapeType(null);

    // Disable other drawing modes
    if (onDrawRoom) onDrawRoom(null);
    if (onDrawFacility) onDrawFacility(null);
    if (onDrawStructure) onDrawStructure(null);
    if (onDrawShape) onDrawShape(null);

    // Call callback with new mode
    if (onDrawRoof) {
      onDrawRoof(mode);
    }
  };
  // ... existing state ...

  return (
    <div className='border-light-grey relative border-r'>
      <div className='border-light-grey flex h-12 items-center overflow-x-hidden overflow-y-auto border-b'>
        <Input
          type='text'
          className={cn(
            'h-10 text-sm placeholder:text-foreground border-background shadow-none border-0 pl-10 rounded-none'
          )}
          placeholder='Search'
        />
      </div>
      {/* Roof Drawing Buttons */}
      <div className='border-light-grey border-b px-2 py-2'>
        <div className='flex items-center justify-between mb-1'>
          <div className="flex items-center gap-2 w-full">
            <span className='text-sm font-medium pl-1 flex-1'>Roof</span>
            {onToggleRoofVisibility && (
              <input
                type="checkbox"
                id="roof-visibility"
                checked={isRoofVisible}
                onChange={(e) => onToggleRoofVisibility(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                style={{ opacity: 1, pointerEvents: 'auto' }}
              />
            )}
          </div>
        </div>
        <div className='flex gap-1'>
          <Button
            size='sm'
            variant={isRoofModeActive && roofDrawMode === DrawMode.DRAG ? 'default' : 'outline'}
            className={cn(
              'flex-1 text-xs',
              isRoofModeActive && roofDrawMode === DrawMode.DRAG
                ? 'bg-primary text-white'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            )}
            onClick={() => handleRoofModeChange(DrawMode.DRAG)}
          >
            Draw
          </Button>
          <Button
            size='sm'
            variant={isRoofModeActive && roofDrawMode === DrawMode.POINT ? 'default' : 'outline'}
            className={cn(
              'flex-1 text-xs',
              isRoofModeActive && roofDrawMode === DrawMode.POINT
                ? 'bg-primary text-white'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            )}
            onClick={() => handleRoofModeChange(DrawMode.POINT)}
          >
            Point
          </Button>
        </div>
        <div className='mt-1'>
          <Button
            size='sm'
            variant={isRoofModeActive && roofDrawMode === DrawMode.CUT ? 'default' : 'outline'}
            className={cn(
              'w-full text-xs',
              isRoofModeActive && roofDrawMode === DrawMode.CUT
                ? 'bg-primary text-white'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            )}
            onClick={() => handleRoofModeChange(DrawMode.CUT)}
          >
            Roof cut
          </Button>
        </div>
        {/* Overhang Input - shows only after selecting roof style */}
        {hasSelectedRoofStyle && (
          <div className='mt-2 space-y-2'>
            <div>
              <label className='text-xs text-gray-600 pl-1 block mb-1'>Overhang (mm)</label>
              <div className='flex gap-2'>
                <Input
                  type='number'
                  min={0}
                  max={1000}
                  value={roofOverhang}
                  onChange={(e) => {
                    const value = parseInt(e.target.value) || 0;
                    const clampedValue = Math.max(0, Math.min(1000, value));
                    setRoofOverhang(clampedValue);
                  }}
                  className='h-8 text-sm flex-1'
                />
                <Button
                  size='sm'
                  onClick={() => {
                    onOverhangChange?.(roofOverhang);
                  }}
                  className='h-8 px-3 text-xs'
                >
                  Change
                </Button>
              </div>
            </div>

            <div>
              <label className='text-xs text-gray-600 pl-1 block mb-1'>Rise (mm)</label>
              <div className='flex gap-2'>
                <Input
                  type='number'
                  min={0}
                  max={10000}
                  value={roofRise}
                  onChange={(e) => {
                    const value = parseInt(e.target.value) || 0;
                    setRoofRise(value);
                  }}
                  className='h-8 text-sm flex-1'
                />
                <Button
                  size='sm'
                  onClick={() => {
                    onRiseChange?.(roofRise);
                  }}
                  className='h-8 px-3 text-xs'
                >
                  Change
                </Button>
              </div>
            </div>

            <div>
              <label className='text-xs text-gray-600 pl-1 block mb-1'>Run (mm)</label>
              <div className='flex gap-2'>
                <Input
                  type='number'
                  min={0}
                  max={1000}
                  value={roofRun}
                  onChange={(e) => {
                    const value = parseInt(e.target.value) || 0;
                    setRoofRun(value);
                  }}
                  className='h-8 text-sm flex-1'
                />
                <Button
                  size='sm'
                  onClick={() => {
                    onSlopeChange?.(roofRun);
                  }}
                  className='h-8 px-3 text-xs'
                >
                  Change
                </Button>
              </div>
            </div>
          </div>
        )}
        {/* Chidori Option */}
        {hasSelectedRoofStyle && onToggleChidori && (
          <div className='mt-2 border-t pt-2'>
            <div className='flex items-center gap-2'>
              <input
                type="checkbox"
                id="chidori-toggle"
                checked={isChidoriEnabled}
                onChange={(e) => onToggleChidori(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
              />
              <label htmlFor="chidori-toggle" className='text-xs text-gray-700 font-medium cursor-pointer'>
                Add Chidori Hafu (Mái phụ)
              </label>
            </div>
          </div>
        )}
      </div>
      <ScrollArea className='h-[calc(100vh-21.6rem)]'>
        <div className='px-1 pt-1 pb-2'>
          <Accordion
            type='single'
            collapsible
            className='w-full'
            defaultValue='item-1'
          >
            {sidebarLeftData.map((menu) => (
              <AccordionItem
                key={`sidebar-left-${menu.id}`}
                value={`item-${menu.id}`}
                className='border-none py-1'
              >
                <AccordionTrigger className='data-[state=open]:bg-primary hover:bg-primary flex h-10 items-center py-0 pr-4 pl-2 text-base text-gray-900 hover:text-white hover:no-underline data-[state=open]:text-white'>
                  <div className='flex items-center'>
                    <span className='ml-2'>{menu.name_ja || menu.name_en}</span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className='flex flex-col gap-2 pt-1 pb-0 text-balance'>
                  {/* ✅ Thêm 2 button Drag/Point cho room menu */}
                  {menu.category === Category.ROOM && (
                    <div className='flex gap-1 mb-1'>
                      <Button
                        size='sm'
                        variant={roomDrawMode === DrawMode.DRAG ? 'default' : 'outline'}
                        className={cn(
                          'flex-1 text-xs',
                          roomDrawMode === DrawMode.DRAG
                            ? 'bg-primary text-white'
                            : 'bg-white text-gray-700'
                        )}
                        onClick={() => handleDrawModeChange(DrawMode.DRAG)}
                      >
                        Drag
                      </Button>
                      <Button
                        size='sm'
                        variant={roomDrawMode === DrawMode.POINT ? 'default' : 'outline'}
                        className={cn(
                          'flex-1 text-xs',
                          roomDrawMode === DrawMode.POINT
                            ? 'bg-primary text-white'
                            : 'bg-white text-gray-700'
                        )}
                        onClick={() => handleDrawModeChange(DrawMode.POINT)}
                      >
                        Point
                      </Button>
                    </div>
                  )}
                  <div className='grid grid-cols-2 gap-0.5'>
                    {menu.items.map((item) => {
                      // Type-safe item handling based on category
                      let itemKey: string;
                      let itemName: string;
                      let itemFileUrl: string | undefined;

                      if (menu.category === Category.ROOM) {
                        const roomItem = item as RoomItem;
                        itemKey = roomItem.key;
                        itemName = roomItem.name_ja || roomItem.name_en;
                        itemFileUrl = roomItem.file_url;
                      } else if (menu.category === Category.STAIR) {
                        const stairItem = item as StairItem;
                        itemKey = stairItem.key;
                        itemName = stairItem.name_ja || stairItem.name_en;
                        itemFileUrl = stairItem.file_url;
                      } else if (menu.category === Category.SHAPE) {
                        const shapeItem = item as ShapeItem;
                        itemKey = shapeItem.key;
                        itemName = shapeItem.name_ja || shapeItem.name_en;
                        itemFileUrl = shapeItem.file_url;
                        // console.log("SHAPE ITEM", shapeItem)
                      } else {
                        const regularItem = item as BaseItem;
                        itemKey = regularItem.key;
                        itemName = regularItem.name_ja || regularItem.name_en;
                        itemFileUrl = regularItem.file_url;
                      }

                      // Room selection: compare by key for rooms
                      const isRoomSelected = menu.category === Category.ROOM && selectedRoomItem?.id === (item as RoomItem).id;

                      // Door selection: compare by id for doors
                      const isDoorSelected = menu.category === Category.FITTING && selectedFacilityItem?.id === (item as FacilityItem).id;

                      // Stair selection: compare by id for stairs
                      const isStairSelected = menu.category === Category.STAIR && selectedFacilityItem?.id === (item as FacilityItem).id;

                      // Equipment selection: compare by id for equipment
                      const isEquipmentSelected = menu.category === Category.EQUIPMENT && selectedFacilityItem?.id === (item as FacilityItem).id;

                      // Structure selection: compare by id for structures
                      const isStructureSelected = menu.category === Category.STRUCTURE && selectedStructureItem?.id === (item as StructureItem).id;

                      // Shape selection: compare by key for shapes
                      const isShapeSelected = menu.category === Category.SHAPE && selectedShapeType === (item as ShapeItem).key;

                      // Determine if item is selected based on category
                      const isSelected =
                        menu.category === Category.ROOM ? isRoomSelected :
                          menu.category === Category.FITTING ? isDoorSelected :
                            menu.category === Category.STAIR ? isStairSelected :
                              menu.category === Category.EQUIPMENT ? isEquipmentSelected :
                                menu.category === Category.STRUCTURE ? isStructureSelected :
                                  menu.category === Category.SHAPE ? isShapeSelected :
                                    false;


                      return (
                        <Button
                          key={`sidebar-left-${item.id}`}
                          className={cn(
                            'flex h-auto w-full border py-2 text-xs shadow-none hover:border',
                            isSelected
                              ? 'border-primary bg-blue-50'
                              : 'border-white bg-white hover:border-primary hover:bg-white'
                          )}
                          variant='default'
                          onClick={() => {
                            switch (menu.category) {
                              case Category.ROOM:
                                handleRoomClick(item as RoomItem);
                                break;
                              case Category.STRUCTURE:
                                handleStructureClick(item as StructureItem);
                                break;
                              case Category.SHAPE:
                                handleShapeClick(item as ShapeItem);
                                break;
                              default:
                                handleFacilityClick(item as FacilityItem);
                                break;
                            }
                            // if (menu.category === Category.ROOM) {
                            //   handleRoomClick(item as RoomItem);
                            // }
                            // } else if (menu.category === Category.FITTING) {
                            //   handleFacilityClick(item as FittingItem);
                            // } else if (menu.category === Category.STAIR) {
                            //   handleFacilityClick(item as StairItem);
                            // } else if (menu.category === Category.EQUIPMENT) {                              
                            //   handleFacilityClick(item as FacilityItem);
                            // }
                            // else {
                            //   handleFacilityClick(item as FacilityItem);
                            // }
                          }}
                        >
                          <div className='flex flex-col items-center justify-center'>
                            {itemFileUrl && (
                              <img
                                src={itemFileUrl}
                                alt=''
                                className='h-[3.8rem]'
                              />
                            )}
                            <span className='text-foreground text-center whitespace-pre-line'>
                              {itemName}
                            </span>
                          </div>
                        </Button>
                      );
                    })}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </ScrollArea>
    </div>
  );
};
export default SidebarLeft;
