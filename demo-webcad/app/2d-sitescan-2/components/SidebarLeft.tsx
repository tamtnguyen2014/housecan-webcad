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
import { Element, BaseItem, RoomItem, StairItem, FittingItem, FacilityItem, StructureItem, ShapeItem, DraftItem } from '../constants/DataTypes';
import { Category } from '../constants/DataEnum';
import { useRef } from 'react';

import { ShapeType as FloorPlanShapeType } from '../../../../src/FloorPlan/types/ShapeData';
import { DrawMode } from '../../../../src/FloorPlan/presentation/helpers/RoomDrawHelper';
import { EventBus } from '../../../../src';
import SiteMapGoogleTutorialDialog from './GoogleMap';

interface SidebarLeftProps {
  sidebarData: Element<BaseItem>[];
  onDrawRoom?: (roomItem: RoomItem | null, drawMode?: DrawMode) => void;
  onDrawStructure?: (structureItem: StructureItem | null) => void;
  onDrawFacility?: (facilityItem: FacilityItem | null) => void;
  // Add by Long
  onDrawShape?: (shapeType: FloorPlanShapeType | null) => void;
  onDrawDraft?: (draftItem: DraftItem | null) => void;
  onDraftSubModeChange?: (mode: 'load' | 'edit' | null) => void;
  onDrawSitescan?: (active: boolean) => void;
  isSitescanDrawing?: boolean;
  onSitescanDragModeChange?: (active: boolean) => void;
  onImportGoogleMap?: (data: any) => void;
  // End add
}

const SidebarLeft = ({
  sidebarData,
  onDrawRoom,
  onDrawFacility,
  onDrawStructure,
  onDrawShape,
  onDrawDraft,
  onDraftSubModeChange,
  onDrawSitescan,
  isSitescanDrawing,
  onSitescanDragModeChange,
  onImportGoogleMap
}: SidebarLeftProps) => {
  const [selectedRoomItem, setSelectedRoomItem] = useState<RoomItem | null>(null);
  const [selectedFacilityItem, setSelectedFacilityItem] = useState<FacilityItem | null>(null);
  const [selectedStructureItem, setSelectedStructureItem] = useState<StructureItem | null>(null);
  const [selectedDraftItem, setSelectedDraftItem] = useState<DraftItem | null>(null);
  const [roomDrawMode, setRoomDrawMode] = useState<DrawMode>(DrawMode.DRAG); // ✅ State để track draw mode
  const sidebarLeftData = sidebarData;
  // Add by Long
  const [selectedShapeType, setSelectedShapeType] = useState<FloorPlanShapeType | null>(null);
  const [draftSubMode, setDraftSubMode] = useState<'load' | 'edit' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isGoogleMapOpen, setIsGoogleMapOpen] = useState(false);
  //console.log("SIDE DATA", sidebarLeftData)

  useEffect(() => {
    const handleDrawingModeReset = () => {
      setSelectedFacilityItem(null);
      setSelectedStructureItem(null);
      setSelectedShapeType(null);
      setSelectedDraftItem(null);
      setDraftSubMode(null);
      setSelectedDraftItem(null);

      if (onDrawRoom) onDrawRoom(null, roomDrawMode);
      if (onDrawFacility) onDrawFacility(null);
      if (onDrawStructure) onDrawStructure(null);
      if (onDrawShape) onDrawShape(null);
      if (onDrawDraft) onDrawDraft(null);
      if (onDraftSubModeChange) onDraftSubModeChange(null);
    };

    const eventBus = EventBus.getInstance();
    eventBus.on('drawing-mode-reset', handleDrawingModeReset);

    return () => {
      eventBus.off('drawing-mode-reset', handleDrawingModeReset);
    };
  }, [onDrawRoom, onDrawFacility, onDrawStructure, onDrawShape, onDrawDraft, roomDrawMode]);

  // Thêm handler
  const handleShapeClick = (shape: ShapeItem) => {
    const shapeKey = shape.key as FloorPlanShapeType;
    const newShapeType = selectedShapeType === shapeKey ? null : shapeKey;
    setSelectedShapeType(newShapeType);
    // setSelectedRoomType(null);
    // setSelectedFurnitureType(null);

    if (onDrawShape) {
      onDrawShape(newShapeType as FloorPlanShapeType | null);
    }
  };

  const handleDraftClick = (draftItem: DraftItem) => {
    const newDraftItem = selectedDraftItem?.id === draftItem.id ? null : draftItem;
    setSelectedDraftItem(newDraftItem);

    if (onDrawDraft) {
      onDrawDraft(newDraftItem);
    }
  };

  const handleRoomClick = (roomItem: RoomItem) => {
    console.log('Room clicked:', roomItem);
    // Toggle: if already selected, deselect it
    const newRoomItem = selectedRoomItem?.id === roomItem.id ? null : roomItem;
    setSelectedRoomItem(newRoomItem);
    setSelectedFacilityItem(null); // Clear furniture selection
    setSelectedStructureItem(null); // Clear structure selection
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
    if (onDrawStructure) {
      onDrawStructure(newStructureItem);
    }
  };

  const handleLoadDraftClick = () => {
    setDraftSubMode('load');
    if (onDraftSubModeChange) onDraftSubModeChange('load');
    fileInputRef.current?.click();
  };

  const handleEditDraftClick = () => {
    setDraftSubMode('edit');
    if (onDraftSubModeChange) onDraftSubModeChange('edit');
    // Logic for edit mode if needed (e.g., enabling selection)
    if (onDrawDraft) onDrawDraft(null); // Clear drawing if edit is clicked
  };

  const handleDraftImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onDrawDraft) {
      const url = URL.createObjectURL(file);
      const dummyDraftItem: DraftItem = {
        id: Date.now(),
        key: 'loaded_draft',
        category: Category.DRAFT,
        name_en: file.name,
        name_ja: file.name,
        file_url: url
      };
      onDrawDraft(dummyDraftItem);
    }
    // Reset file input so same file can be selected again
    e.target.value = '';
  };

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
        <input
          type='file'
          ref={fileInputRef}
          className='hidden'
          accept='image/*'
          onChange={handleDraftImageChange}
        />
      </div>
      <ScrollArea className='h-[calc(100vh-21.6rem)]'>
        <div className='px-1 pt-1 pb-2'>
          <Accordion
            type='single'
            collapsible
            className='w-full'
            defaultValue='item-1'
            onValueChange={(value) => {
              // Item ID for Site Scan is 12
              if (value === 'item-12') {
                if (onSitescanDragModeChange) onSitescanDragModeChange(true);
                if (onDrawSitescan) onDrawSitescan(false);
              } else {
                if (onSitescanDragModeChange) onSitescanDragModeChange(false);
                if (onDrawSitescan) onDrawSitescan(false);
              }
            }}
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

                  {/* Draft sub-mode buttons */}
                  {menu.category === Category.DRAFT && (
                    <div className='flex gap-1 mb-1'>
                      <Button
                        size='sm'
                        variant={draftSubMode === 'load' ? 'default' : 'outline'}
                        className={cn(
                          'flex-1 text-xs',
                          draftSubMode === 'load'
                            ? 'bg-primary text-white'
                            : 'bg-white text-gray-700'
                        )}
                        onClick={handleLoadDraftClick}
                      >
                        Load
                      </Button>
                      <Button
                        size='sm'
                        variant={draftSubMode === 'edit' ? 'default' : 'outline'}
                        className={cn(
                          'flex-1 text-xs',
                          draftSubMode === 'edit'
                            ? 'bg-primary text-white'
                            : 'bg-white text-gray-700'
                        )}
                        onClick={handleEditDraftClick}
                      >
                        Edit
                      </Button>
                    </div>
                  )}

                  {/* Site Scan drawing button */}
                  {menu.category === Category.SITESCAN && (
                    <div className='flex flex-col gap-2 mb-1'>
                      <Button
                        size='sm'
                        variant={isSitescanDrawing ? 'default' : 'outline'}
                        className={cn(
                          'w-full text-xs',
                          isSitescanDrawing
                            ? 'bg-green-500 text-white hover:bg-green-600'
                            : 'bg-white text-gray-700'
                        )}
                        onClick={() => {
                          const newDrawingState = !isSitescanDrawing;
                          if (onDrawSitescan) onDrawSitescan(newDrawingState);
                          // If starting to draw, disable dragging
                          if (newDrawingState && onSitescanDragModeChange) {
                            onSitescanDragModeChange(false);
                          } else if (onSitescanDragModeChange) {
                            onSitescanDragModeChange(true);
                          }
                        }}
                      >
                        {isSitescanDrawing ? 'Finish Site Scan' : 'Draw Site Scan Area'}
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        className={cn(
                          'w-full text-xs bg-white text-gray-700'
                        )}
                        onClick={() => {
                          setIsGoogleMapOpen(true);
                        }}
                      >
                        google map
                      </Button>
                    </div>
                  )}

                  <div className='grid grid-cols-2 gap-0.5'>
                    {menu.items.map((item) => {
                      // Skip rendering individual items for DRAFT and SITESCAN categories
                      if (
                        (menu.category as string) === Category.DRAFT ||
                        (menu.category as string) === Category.SITESCAN
                      )
                        return null;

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
      <SiteMapGoogleTutorialDialog
        open={isGoogleMapOpen}
        setOpen={setIsGoogleMapOpen}
        onImport={(data) => {
          if (onImportGoogleMap) onImportGoogleMap(data);
          setIsGoogleMapOpen(false);
        }}
      />
    </div>
  );
};
export default SidebarLeft;
