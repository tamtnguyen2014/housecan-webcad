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
import { useState } from 'react';
import { EquipmentType, FittingType, StairType, RoomType } from '../../../../src/FloorPlan/types';
import { Element, Item, StairItem, RoomItem, FittingItem, FacilityItem } from '../../../../src/Services';
import { Category } from '../constants/DataTypes';

interface SidebarLeftProps {
  sidebarData: Element<Item>[];
  onDrawRoom?: (roomItem: RoomItem | null) => void;
  onDrawFacility?: (facilityItem: FacilityItem | null) => void;
}
// Unified furniture type: Door, Stair, and Equipment all use this type
type FurnitureType = EquipmentType | StairType | FittingType;

const SidebarLeft = ({ sidebarData, onDrawRoom, onDrawFacility }: SidebarLeftProps) => {
  const [selectedRoomItem, setSelectedRoomItem] = useState<RoomItem | null>(null);
  // const [selectedFurnitureItem, setSelectedFurnitureItem] = useState<FurnitureItem | null>(null);
  const [selectedFacilityItem, setSelectedFacilityItem] = useState<FacilityItem | null>(null);
  const sidebarLeftData = sidebarData;

  const handleRoomClick = (roomItem: RoomItem) => {
    console.log('Room clicked:', roomItem);
    // Toggle: if already selected, deselect it
    const newRoomItem = selectedRoomItem?.id === roomItem.id ? null : roomItem;
    setSelectedRoomItem(newRoomItem);
    setSelectedFacilityItem(null); // Clear furniture selection
    // Always call callback to notify parent of state change (including deselection)
    if (onDrawRoom) {
      onDrawRoom(newRoomItem);
    }
  };
  
  const handleFacilityClick = (facilityItem: FacilityItem) => {
    console.log('Facility clicked:', facilityItem);
    // Toggle: if already selected, deselect it
    const newFacilityItem = selectedFacilityItem?.id === facilityItem.id ? null : facilityItem;
    setSelectedFacilityItem(newFacilityItem);
    setSelectedRoomItem(null); // Clear room selection
    
    // Call callback to notify parent
    if (onDrawFacility) {
      onDrawFacility(newFacilityItem);
    }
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
                <AccordionTrigger className='data-[state=open]:bg-primary hover:bg-primary flex h-10 items-center py-0 pr-4 pl-2 text-base hover:text-white hover:no-underline data-[state=open]:text-white'>
                  <div className='flex items-center'>
                    <span className='ml-2'>{menu.name_en}</span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className='flex flex-col gap-2 pt-1 pb-0 text-balance'>
                  <div className='grid grid-cols-2 gap-0.5'>
                    {menu.items.map((item) => {
                      // Type-safe item handling based on category
                      let itemKey: string;
                      let itemName: string;
                      let itemFileUrl: string | undefined;
                      console.log('menu.id', menu.id);
                      if (menu.id.toString() === Category.room) {
                        const roomItem = item as RoomItem;
                        itemKey = roomItem.key;
                        itemName = roomItem.name_ja || roomItem.name_en;
                        itemFileUrl = roomItem.file_url;
                      } else if (menu.id.toString() === Category.stair) {
                        const stairItem = item as StairItem;
                        itemKey = stairItem.key;
                        itemName = stairItem.name_ja || stairItem.name_en;
                        itemFileUrl = stairItem.file_url;
                      } else {
                        const regularItem = item as Item;
                        itemKey = regularItem.key;
                        itemName = regularItem.name_ja || regularItem.name_en;
                        itemFileUrl = regularItem.file_url;
                      }
                      
                      // Room selection: compare by key for rooms
                      const isRoomSelected = menu.id.toString() === Category.room && selectedRoomItem?.id === (item as RoomItem).id;

                      // Door selection: compare by id for doors
                      const isDoorSelected = menu.id.toString() === Category.fitting && selectedFacilityItem && 'id' in selectedFacilityItem && 'id' in item && selectedFacilityItem.id === (item as any).id;

                      // Stair selection: compare by id for stairs
                      const isStairSelected = menu.id.toString() === Category.stair && selectedFacilityItem?.id === (item as StairItem).id;
                      
                      // Equipment selection: compare by id for equipment
                      const isEquipmentSelected = menu.id.toString() === Category.equipment && selectedFacilityItem?.id === (item as Item).id;
                      
                      const isSelected = menu.id.toString() === Category.room ? isRoomSelected : 
                                        menu.id.toString() === Category.fitting ? isDoorSelected : 
                                        menu.id.toString() === Category.stair ? isStairSelected :
                                        isEquipmentSelected;
                      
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
                            if (menu.id.toString() === Category.room) {
                              handleRoomClick(item as RoomItem);
                            } else if (menu.id.toString() === Category.fitting) {
                              handleFacilityClick(item as FittingItem);
                            } else if (menu.id.toString() === Category.stair) {
                              handleFacilityClick(item as StairItem);
                            } else if (menu.id.toString() === Category.equipment) {                              
                              handleFacilityClick(item as FacilityItem);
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
    </div>
  );
};
export default SidebarLeft;
