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
import { EquipmentType, DoorType, StairType, RoomType } from '../../../../src/FloorPlan/types';
import { Element, Item, StairItem, RoomItem } from '../../../../src/Services';
import { Category } from '../constants/DataTypes';

interface SidebarLeftProps {
  sidebarData: Element<Item>[];
  onDrawRoom?: (roomType: RoomType | null) => void;
  onDrawDoor?: (doorType: DoorType | null) => void; // DEPRECATED: Use onDrawEquipment
  onDrawStair?: (stairType: StairType | null) => void; // DEPRECATED: Use onDrawEquipment
  onDrawEquipment?: (furnitureType: EquipmentType | StairType | DoorType | null) => void;
}
// Unified furniture type: Door, Stair, and Equipment all use this type
type FurnitureType = EquipmentType | StairType | DoorType;

const SidebarLeft = ({ sidebarData, onDrawRoom, onDrawDoor, onDrawStair, onDrawEquipment }: SidebarLeftProps) => {
  const [selectedRoomType, setSelectedRoomType] = useState<RoomType | null>(null);
  const [selectedFurnitureType, setSelectedFurnitureType] = useState<FurnitureType | null>(null);
  const sidebarLeftData = sidebarData;
  // [
  //   {
  //     id: 1,
  //     key: 'ROOM',
  //     icon: 'IconLayerOutline',
  //     name: 'Room',
  //     items: [
  //       {
  //         id: 1,
  //         key: 'bedroom',
  //         name: '洋室',
  //         image: '',
  //       },
  //       {
  //         id: 2,
  //         key: 'japanese',
  //         name: '和室',
  //         image: '',
  //       },
  //       {
  //         id: 3,
  //         key: 'entrance',
  //         name: '玄関',
  //         image: '',
  //       },
  //       {
  //         id: 4,
  //         key: 'porch',
  //         name: 'ポーチ',
  //         image: '',
  //       },
  //       {
  //         id: 5,
  //         key: 'garage',
  //         name: 'ガレージ',
  //         image: '',
  //       },
  //       {
  //         id: 6,
  //         key: 'living',
  //         name: 'リビング',
  //         image: '',
  //       },
  //       {
  //         id: 7,
  //         key: 'dining',
  //         name: 'ダイニング',
  //         image: '',
  //       },
  //       {
  //         id: 8,
  //         key: 'kitchen',
  //         name: 'キッチン',
  //         image: '',
  //       },
  //       {
  //         id: 9,
  //         key: 'living_dining',
  //         name: 'リビングダイニング',
  //         image: '',
  //       },
  //       {
  //         id: 10,
  //         key: 'living_dining_kitchen',
  //         name: 'LDK',
  //         image: '',
  //       },
  //       {
  //         id: 11,
  //         key: 'bathroom',
  //         name: '浴室',
  //         image: '',
  //       },
  //       {
  //         id: 12,
  //         key: 'toilet',
  //         name: 'トイレ',
  //         image: '',
  //       },
  //       {
  //         id: 13,
  //         key: 'washroom',
  //         name: '洗面所',
  //         image: '',
  //       },
  //       {
  //         id: 14,
  //         key: 'corridor',
  //         name: '廊下',
  //         image: '',
  //       },
  //       {
  //         id: 15,
  //         key: 'balcony',
  //         name: 'バルコニー',
  //         image: '',
  //       },
  //       {
  //         id: 16,
  //         key: 'tokonoma',
  //         name: '床の間',
  //         image: '',
  //       },
  //       {
  //         id: 17,
  //         key: 'engawa',
  //         name: '縁側',
  //         image: '',
  //       },
  //       {
  //         id: 18,
  //         key: 'loft',
  //         name: '吹き抜け',
  //         image: '',
  //       },
  //       {
  //         id: 19,
  //         key: 'storage',
  //         name: '収納',
  //         image: '',
  //       },
  //       {
  //         id: 20,
  //         key: 'earth_floor',
  //         name: '土間',
  //         image: '',
  //       },
  //     ],
  //   },
  //   {
  //     id: 2,
  //     key: 'STAIR',
  //     icon: 'IconSwatchesOutline',
  //     name: '階段',
  //     items: [
  //       { id: 1, key: 'stair_straight', name: '直階段', imagePath: '/Icon/Stair_SVG/straight_stair.svg' },
  //       { id: 2, key: 'stair_u_turn', name: '折返し階段', imagePath: '/Icon/Stair_SVG/ushape_stair.svg' },
  //       { id: 3, key: 'stair_l_shaped', name: 'かね折れ階段', imagePath: '/Icon/Stair_SVG/lshape_stair.svg' },
  //       { id: 4, key: 'stair_spiral', name: 'らせん階段', imagePath: '' },
  //       { id: 5, key: 'stair_u_turn_2', name: 'Uターン階段', imagePath: '' },
  //       { id: 6, key: 'stair_l_shaped_2', name: 'L型階段', imagePath: '' },
  //       { id: 7, key: 'stair_curved', name: '曲がり階段', imagePath: '/Icon/Stair_SVG/circle_stair.svg' },
  //       { id: 8, key: 'stair_cantilever', name: '片持ち階段', imagePath: '' },
  //       { id: 9, key: 'stair_split', name: '段違い階段', imagePath: '' },
  //       { id: 10, key: 'stair_landing', name: '踊り場付き階段', imagePath: '' },
  //       { id: 11, key: 'stair_skeleton', name: 'スケルトン階段', imagePath: '' },
  //       { id: 12, key: 'stair_double_direction', name: '二方向階段', imagePath: '' },
  //       { id: 13, key: 'stair_straight_2', name: 'ストレート階段', imagePath: '' },
  //       { id: 14, key: 'stair_box', name: '箱階段', imagePath: '' },
  //       { id: 15, key: 'stair_alternating', name: '交互踏板階段', imagePath: '' },
  //       { id: 16, key: 'stair_single_winding', name: '片廻り階段', imagePath: '' },
  //       { id: 17, key: 'stair_double_height', name: '二層吹抜け階段', imagePath: '' },
  //     ],
  //   },
  //   {
  //     id: 3,
  //     key: 'FITTING',
  //     icon: 'IconPaintRollerOutline',
  //     name: '建具',
  //     items: [
  //       { id: 1, key: 'door_western_single_hinged', name: '洋-片開戸', imagePath: '/Icon/Fitting_SVG/fitting1.svg' },
  //       { id: 2, key: 'door_western_parent_child', name: '洋‐親子戸', imagePath: '/Icon/Fitting_SVG/10044_western_style_parent_child_door.svg' },
  //       { id: 3, key: 'door_western_double_hinged', name: '洋‐両開戸', imagePath: '/Icon/Fitting_SVG/10045_western_style_double_swing_door.svg' },
  //       { id: 4, key: 'door_western_single_sliding', name: '洋‐片引戸', imagePath: '/Icon/Fitting_SVG/10046_western_single_sliding_door.svg' },
  //       { id: 5, key: 'door_western_2_panel_sliding', name: '洋‐2枚片引戸', imagePath: '/Icon/Fitting_SVG/10047_western_style_two_panel_sliding_door.svg' },
  //       { id: 6, key: 'door_western_3_panel_sliding', name: '洋‐3枚片引戸', imagePath: '/Icon/Fitting_SVG/fitting2.svg' },
  //       { id: 7, key: 'door_western_pocket', name: '洋‐引込戸', image: '' },
  //       { id: 8, key: 'door_western_outset_sliding', name: '洋‐アウトセット引戸', image: '/Icon/Fitting_SVG/' },
  //       { id: 9, key: 'door_western_2_bypass', name: '洋‐2枚引違戸', image: '' },
  //       { id: 10, key: 'door_western_3_bypass', name: '洋‐3枚引違戸', image: '' },
  //       { id: 11, key: 'door_western_4_bypass', name: '洋‐4枚引違戸', image: '' },
  //       { id: 12, key: 'door_western_2_folding', name: '洋‐2枚折戸', image: '' },
  //       { id: 13, key: 'door_western_4_folding', name: '洋‐4枚折戸', image: '' },
  //       { id: 14, key: 'door_western_6_folding', name: '洋‐6枚折戸', image: '' },
  //       { id: 15, key: 'door_western_8_folding', name: '洋‐8枚折戸', image: '' },
  //       { id: 16, key: 'door_japanese_single_hinged_fusuma', name: '和-片開戸　襖', image: '' },
  //       { id: 17, key: 'door_japanese_parent_child_fusuma', name: '和‐親子戸　襖', image: '' },
  //       { id: 18, key: 'door_japanese_double_hinged_fusuma', name: '和‐両開戸　襖', image: '' },
  //       { id: 19, key: 'door_japanese_single_sliding_fusuma', name: '和‐片引戸　襖', image: '' },
  //       { id: 20, key: 'door_japanese_2_panel_sliding_fusuma', name: '和‐2枚片引戸　襖', image: '' },
  //       { id: 21, key: 'door_japanese_3_panel_sliding_fusuma', name: '和‐3枚片引戸　襖', image: '' },
  //       { id: 22, key: 'door_japanese_pocket_fusuma', name: '和‐引込戸　襖', image: '' },
  //       { id: 23, key: 'door_japanese_2_bypass_fusuma', name: '和‐2枚引違戸　襖', image: '' },
  //       { id: 24, key: 'door_japanese_3_bypass_fusuma', name: '和‐3枚引違戸　襖', image: '' },
  //       { id: 25, key: 'door_japanese_4_bypass_fusuma', name: '和‐4枚引違戸　襖', image: '' },
  //       { id: 26, key: 'door_japanese_2_bypass_tenbukuro_fusuma', name: '和‐2枚引違天袋　襖', image: '' },
  //       { id: 27, key: 'door_japanese_2_bypass_jibukuro_fusuma', name: '和‐2枚引違地袋　襖', image: '' },
  //       { id: 28, key: 'door_japanese_4_bypass_tenbukuro_fusuma', name: '和‐4枚引違天袋　襖', image: '' },
  //       { id: 29, key: 'door_japanese_4_bypass_jibukuro_fusuma', name: '和‐4枚引違地袋　襖', image: '' },
  //       { id: 30, key: 'door_japanese_2_bypass_shoji', name: '和‐2枚引違戸　障子', image: '' },
  //       { id: 31, key: 'door_japanese_3_bypass_shoji', name: '和‐3枚引違戸　障子', image: '' },
  //       { id: 32, key: 'door_japanese_4_bypass_shoji', name: '和‐4枚引違戸　障子', image: '' },
  //       { id: 33, key: 'door_japanese_2_bypass_ranma_shoji', name: '和‐2枚引違欄間　障子', image: '' },
  //       { id: 34, key: 'door_japanese_2_bypass_shoin_shoji', name: '和‐2枚引違書院　障子', image: '' },
  //       { id: 35, key: 'door_japanese_4_bypass_shoin_shoji', name: '和‐4枚引違書院　障子', image: '' },
  //       { id: 36, key: 'door_japanese_2_center_connected_shoji', name: '和‐2枚中連引違　内障子', image: '' },
  //       { id: 37, key: 'door_japanese_3_center_connected_shoji', name: '和‐3枚中連引違　内障子', image: '' },
  //       { id: 38, key: 'door_japanese_4_center_connected_shoji', name: '和‐4枚中連引違　内障子', image: '' },
  //     ],
  //   },
  //   {
  //     id: 4,
  //     key: 'EQUIPMENT',
  //     icon: 'IconEraserOutline',
  //     name: '住宅機器',
  //     items: [
  //       { id: 1, key: 'bim', name: 'BIM', imagePath: '' },
  //       { id: 2, key: 'wall', name: 'Wall', imagePath: '' },
  //       { id: 3, key: 'pillar', name: 'Pillar', imagePath: '' },
  //       { id: 4, key: 'equipment_kitchen_i_right_sink', name: 'キッチン I型 右シンク', imagePath: '' },
  //       { id: 5, key: 'equipment_kitchen_i_left_sink', name: 'キッチン I型 左シンク', imagePath: '' },
  //       { id: 6, key: 'equipment_kitchen_l_right_sink', name: 'キッチン L型 右シンク', imagePath: '' },
  //       { id: 7, key: 'equipment_kitchen_l_left_sink', name: 'キッチン L型 左シンク', imagePath: '' },
  //       { id: 8, key: 'equipment_unit_bath_0_75', name: 'ユニットバス0.75坪', imagePath: '' },
  //       { id: 9, key: 'equipment_unit_bath_1', name: 'ユニットバス1坪', imagePath: '' },
  //       { id: 10, key: 'equipment_unit_bath_1_25', name: 'ユニットバス1.25坪', imagePath: '' },
  //       { id: 11, key: 'equipment_washstand', name: '洗面台', imagePath: '' },
  //       { id: 12, key: 'equipment_hand_wash', name: '手洗器', imagePath: '' },
  //       { id: 13, key: 'equipment_western_toilet', name: '洋風便器', imagePath: '' },
  //       { id: 14, key: 'equipment_japanese_toilet', name: '和式便器', imagePath: '' },
  //       { id: 15, key: 'equipment_washing_tub', name: '洗濯パン', imagePath: '' },
  //       { id: 16, key: 'equipment_gas_water_heater', name: 'ガス給湯器', imagePath: '' },
  //       { id: 17, key: 'equipment_kerosene_boiler', name: '灯油ボイラー', imagePath: '' },
  //       { id: 18, key: 'equipment_electric_water_heater', name: '電気温水器', imagePath: '' },
  //       { id: 19, key: 'equipment_eco_cute', name: 'エコキュート', imagePath: '' },
  //       { id: 20, key: 'equipment_wall_mounted_air_conditioner', name: '壁掛けエアコン', imagePath: '' },
  //       { id: 21, key: 'equipment_ceiling_recessed_air_conditioner', name: '天井埋込エアコン', imagePath: '' },
  //     ],
  //   },
  //   {
  //     id: 5,
  //     key: 'ELECTRICAL',
  //     icon: 'IconEraserOutline',
  //     name: '電気',
  //     items: [
  //       { id: 1, name: '給湯器リモコン', image: '' },
  //       { id: 2, name: 'インターフォン', image: '' },
  //       { id: 3, name: '分電盤', image: '' },
  //       { id: 4, name: '防災無線', image: '' },
  //       { id: 5, name: '1口コンセント', image: '' },
  //       { id: 6, name: '2口コンセント', image: '' },
  //       { id: 7, name: 'アース付コンセント', image: '' },
  //       { id: 8, name: 'エアコンコンセント', image: '' },
  //       { id: 9, name: '防水コンセント', image: '' },
  //       { id: 10, name: 'テレビコンセント', image: '' },
  //       { id: 11, name: '電話コンセント', image: '' },
  //       { id: 12, name: 'インターネットコンセント', image: '' },
  //       { id: 12, name: '天井付け照明器具', image: '' },
  //       { id: 12, name: 'ダウン照明器具', image: '' },
  //       { id: 12, name: 'ブラケット照明器具', image: '' },
  //       { id: 12, name: 'ボタン数(1)', image: '' },
  //       { id: 12, name: 'ボタン数(2)', image: '' },
  //       { id: 12, name: 'ボタン数(3)', image: '' },
  //       { id: 12, name: 'ボタン数(4)', image: '' },
  //     ],
  //   },
  //   {
  //     id: 6,
  //     key: 'VENTILATION',
  //     icon: 'IconEraserOutline',
  //     name: '換気設備',
  //     items: [
  //       { id: 1, name: '壁排気ファンφ100', image: '' },
  //       { id: 1, name: 'レンジフード排気φ150', image: '' },
  //       { id: 1, name: '天井排気ファン', image: '' },
  //       { id: 1, name: '全熱交換器', image: '' },
  //       { id: 1, name: '壁排気ファンφ100', image: '' },
  //       { id: 1, name: '壁排気ファンφ100', image: '' },
  //     ],
  //   },
  // ];

  const handleRoomClick = (room: RoomType) => {
    console.log('Room clicked:', room);
    // Toggle: if already selected, deselect it
    const newRoomType = selectedRoomType?.key === room.key ? null : room;
    setSelectedRoomType(newRoomType);
    setSelectedFurnitureType(null); // Clear furniture selection
    // Always call callback to notify parent of state change (including deselection)
    if (onDrawRoom) {
      onDrawRoom(newRoomType);
    }
  };

  const handleDoorClick = (doorType: DoorType) => {
    console.log('Door clicked:', doorType);
    // Toggle: if already selected, deselect it
    const newDoorType = selectedFurnitureType && 'id' in selectedFurnitureType && selectedFurnitureType.id === doorType.id ? null : doorType;
    setSelectedFurnitureType(newDoorType);
    setSelectedRoomType(null); // Clear room selection
    // Always call callback to notify parent of state change (including deselection)
    // Prefer onDrawEquipment (unified handler), fallback to onDrawDoor for backward compatibility
    if (onDrawEquipment) {
      onDrawEquipment(newDoorType);
    } else if (onDrawDoor) {
      onDrawDoor(newDoorType);
    }
  };

  const handleStairClick = (stairType: StairType) => {
    console.log('Stair clicked:', stairType);
    // Toggle: if already selected, deselect it
    const newStairType = selectedFurnitureType?.key === stairType.key ? null : stairType;
    setSelectedFurnitureType(newStairType);
    setSelectedRoomType(null); // Clear room selection
    
    // Call callback to notify parent
    // Prefer onDrawEquipment (unified handler), fallback to onDrawStair for backward compatibility
    if (onDrawEquipment) {
      onDrawEquipment(newStairType);
    } else if (onDrawStair) {
      onDrawStair(newStairType);
    }
  };

  const handleEquipmentClick = (equipmentType: EquipmentType) => {
    console.log('Equipment clicked:', equipmentType);
    // Toggle: if already selected, deselect it
    const newEquipmentType = selectedFurnitureType?.key === equipmentType.key ? null : equipmentType;
    setSelectedFurnitureType(newEquipmentType);
    setSelectedRoomType(null); // Clear room selection
    
    // Call callback to notify parent
    if (onDrawEquipment) {
      onDrawEquipment(newEquipmentType);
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
                      const isRoomSelected = menu.id.toString() === Category.room && selectedRoomType?.key === itemKey;

                      // Door selection: compare by id for doors
                      const isDoorSelected = menu.id.toString() === Category.fitting && selectedFurnitureType && 'id' in selectedFurnitureType && 'id' in item && selectedFurnitureType.id === (item as any).id;

                      // Stair selection: compare by id for stairs
                      const isStairSelected = menu.id.toString() === Category.stair && selectedFurnitureType?.id === (item as StairItem).id;
                      
                      // Equipment selection: compare by id for equipment
                      const isEquipmentSelected = menu.id.toString() === Category.equipment && selectedFurnitureType?.id === (item as Item).id;
                      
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
                              const roomItem = item as RoomItem;
                              const roomType: RoomType = {
                                id: roomItem.id,
                                key: roomItem.key,
                                name_en: roomItem.name_en,
                                name_ja: roomItem.name_ja,
                                image_url: roomItem.file_url || '',
                              };
                              handleRoomClick(roomType);
                            } else if (menu.id.toString() === Category.fitting) {
                              const doorItem = item as Item;
                              const doorType: DoorType = {
                                id: doorItem.id,
                                key: doorItem.key,
                                name: doorItem.name_ja || doorItem.name_en,
                                imagePath: doorItem.file_url,
                              };
                              handleDoorClick(doorType);
                            } else if (menu.id.toString() === Category.stair) {
                              const stairItem = item as StairItem;
                              const stairType: StairType = {
                                id: stairItem.id,
                                key: stairItem.key,
                                name: stairItem.name_ja || stairItem.name_en,
                                imagePath: stairItem.file_url,
                                width: stairItem.width,
                                height: stairItem.height,
                              };
                              handleStairClick(stairType);
                            } else if (menu.id.toString() === Category.equipment) {
                              const equipmentItem = item as Item;
                              const equipmentType: EquipmentType = {
                                id: equipmentItem.id,
                                key: equipmentItem.key,
                                name: equipmentItem.name_ja || equipmentItem.name_en,
                                imagePath: equipmentItem.file_url,
                              };
                              handleEquipmentClick(equipmentType);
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
