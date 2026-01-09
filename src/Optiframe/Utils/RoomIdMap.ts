/**
 * Room ID Mapping
 * Map element_master_id từ JSON data với thông tin room (tên, màu sắc) từ menu JSON
 */

export interface RoomNameInfo {
  name_en: string;
  name_ja: string;
  wall_color?: string;
  background_color?: string;
}

/**
 * Map element_master_id với thông tin room từ menu JSON
 * Key: element_master_id (number)
 * Value: RoomNameInfo (tên và màu sắc)
 */
export const ROOM_ID_MAP: Record<number, RoomNameInfo> = {
  10002: { name_en: "Western Style Room", name_ja: "洋室", wall_color: "#B4B4B4", background_color: "#E6F1EE" },
  10003: { name_en: "Japanese Style Room", name_ja: "和室", wall_color: "#B4B4B4", background_color: "#EDE4D0" },
  10004: { name_en: "Entrance", name_ja: "玄関", wall_color: "#B4B4B4", background_color: "#E6E2DA" },
  10005: { name_en: "Porch", name_ja: "ポーチ", wall_color: "#B4B4B4", background_color: "#E8E8E8" },
  10006: { name_en: "Garage", name_ja: "ガレージ", wall_color: "#B4B4B4", background_color: "#D9DEE2" },
  10007: { name_en: "Living", name_ja: "リビング", wall_color: "#B4B4B4", background_color: "#FFF5E7" },
  10008: { name_en: "Dining", name_ja: "ダイニング", wall_color: "#B4B4B4", background_color: "#FFF5E7" },
  10009: { name_en: "Kitchen", name_ja: "キッチン", wall_color: "#B4B4B4", background_color: "#FFF5E7" },
  10010: { name_en: "Living Dining", name_ja: "リビングダイニング", wall_color: "#B4B4B4", background_color: "#FFF5E7" },
  10011: { name_en: "LDK", name_ja: "LDK", wall_color: "#B4B4B4", background_color: "#FFF5E7" },
  10012: { name_en: "Bathroom", name_ja: "浴室", wall_color: "#B4B4B4", background_color: "#DDF4FA" },
  10013: { name_en: "Toilet", name_ja: "トイレ", wall_color: "#B4B4B4", background_color: "#DDF4FA" },
  10014: { name_en: "Washroom", name_ja: "洗面所", wall_color: "#B4B4B4", background_color: "#F2F4F5" },
  10015: { name_en: "Corridor Hallway", name_ja: "廊下", wall_color: "#B4B4B4", background_color: "#F3F3F3" },
  10016: { name_en: "Balcony", name_ja: "バルコニー", wall_color: "#B4B4B4", background_color: "#E4E7DF" },
  10017: { name_en: "Alcove", name_ja: "床の間", wall_color: "#B4B4B4", background_color: "#FFEBC9" },
  10018: { name_en: "Veranda Wide Veranda", name_ja: "縁側", wall_color: "#B4B4B4", background_color: "#EDE7DC" },
  10019: { name_en: "Atrium Void", name_ja: "吹抜け", wall_color: "#B4B4B4", background_color: "#EBEBEB" },
  10020: { name_en: "Storage", name_ja: "収納", wall_color: "#B4B4B4", background_color: "#E1E1E1" },
  10021: { name_en: "Doma Earthen Floor", name_ja: "土間", wall_color: "#B4B4B4", background_color: "#E1E1E1" },
  100201: { name_en: "Perimeter Strip", name_ja: "犬走り", wall_color: "#B4B4B4", background_color: "#E1E1E1" },
  100202: { name_en: "Watersupplystand", name_ja: "給湯架台", wall_color: "#B4B4B4", background_color: "#E1E1E1" },
};

export const updateRoomIdMapFromMenu = (menuItems: any[]) => {
  if (!Array.isArray(menuItems)) {
    console.warn('[updateRoomIdMapFromMenu] Invalid menu items');
    return;
  }

  menuItems.forEach(item => {
    if (item.id) {
      ROOM_ID_MAP[item.id] = {
        name_en: item.name_en,
        name_ja: item.name_ja,
        wall_color: item.wall_color,
        background_color: item.background_color
      };
    }
  });
  console.log('[RoomIdMap] Updated dynamic room colors from menu JSON', Object.keys(ROOM_ID_MAP).length);
}


