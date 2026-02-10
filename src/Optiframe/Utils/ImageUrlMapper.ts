/**
 * ImageUrlMapper.ts
 * Maps item IDs to local image URLs and cloud URLs from LeftSidebarData
 */

import { Category } from '../../Services/DataTypes';

/**
 * Mapping từ id và category sang local URL
 * Dữ liệu được lấy từ demo-webcad/public/menu/*_menu.json
 */
const IMAGE_URL_MAP: Record<string, Record<number, string>> = {
  [Category.STAIR]: {
    10025: '/Icon/ALL_ICON/10025.svg',
    10026: '/Icon/ALL_ICON/10026.svg',
    10027: '/Icon/ALL_ICON/10027.svg',
    10028: '/Icon/ALL_ICON/10028.svg',
    10029: '/Icon/ALL_ICON/10029.svg',
    10030: '/Icon/ALL_ICON/10030.svg',
    10031: '/Icon/ALL_ICON/10031.svg',
    10032: '/Icon/ALL_ICON/10032.svg',
    10033: '/Icon/ALL_ICON/10033.svg',
    10034: '/Icon/ALL_ICON/10034.svg',
    10035: '/Icon/ALL_ICON/10035.svg',
    10036: '/Icon/ALL_ICON/10036.svg',
    10037: '/Icon/ALL_ICON/10037.svg',
    10038: '/Icon/ALL_ICON/10038.svg',
    10039: '/Icon/ALL_ICON/10039.svg',
    10040: '/Icon/ALL_ICON/10040.svg',
    10041: '/Icon/ALL_ICON/10041.svg',
  },
  [Category.FITTING]: {
    10043: '/Icon/ALL_ICON/10043.svg',
    10044: '/Icon/ALL_ICON/10044.svg',
    10045: '/Icon/ALL_ICON/10045.svg',
    10046: '/Icon/ALL_ICON/10046.svg',
    10047: '/Icon/ALL_ICON/10047.svg',
    10048: '/Icon/ALL_ICON/10048.svg',
    10049: '/Icon/ALL_ICON/10049.svg',
    10050: '/Icon/ALL_ICON/10050.svg',
    10051: '/Icon/ALL_ICON/10051.svg',
    10052: '/Icon/ALL_ICON/10052.svg',
    10053: '/Icon/ALL_ICON/10053.svg',
    10054: '/Icon/ALL_ICON/10054.svg',
    10055: '/Icon/ALL_ICON/10055.svg',
    10056: '/Icon/ALL_ICON/10056.svg',
    10057: '/Icon/ALL_ICON/10057.svg',
    10058: '/Icon/ALL_ICON/10058.svg',
    10059: '/Icon/ALL_ICON/10059.svg',
    10060: '/Icon/ALL_ICON/10060.svg',
    10061: '/Icon/ALL_ICON/10061.svg',
    10062: '/Icon/ALL_ICON/10062.svg',
    10063: '/Icon/ALL_ICON/10063.svg',
    10064: '/Icon/ALL_ICON/10064.svg',
    10065: '/Icon/ALL_ICON/default.svg',
    10066: '/Icon/ALL_ICON/default.svg',
    10067: '/Icon/ALL_ICON/default.svg',
    10068: '/Icon/ALL_ICON/10068.svg',
    10069: '/Icon/ALL_ICON/10069.svg',
    10070: '/Icon/ALL_ICON/10070.svg',
    10071: '/Icon/ALL_ICON/10071.svg',
    10072: '/Icon/ALL_ICON/10072.svg',
    10073: '/Icon/ALL_ICON/10073.svg',
    10074: '/Icon/ALL_ICON/10074.svg',
    10075: '/Icon/ALL_ICON/10075.svg',
    10076: '/Icon/ALL_ICON/10076.svg',
    10077: '/Icon/ALL_ICON/10077.svg',
    10078: '/Icon/ALL_ICON/default.svg',
    10079: '/Icon/ALL_ICON/10079.svg',
    10080: '/Icon/ALL_ICON/10080.svg',
    10139: '/Icon/ALL_ICON/10139.svg',
    10140: '/Icon/ALL_ICON/10140.svg',
    10141: '/Icon/ALL_ICON/10141.svg',
    10142: '/Icon/ALL_ICON/10142.svg',
    10143: '/Icon/ALL_ICON/10143.svg',
    10144: '/Icon/ALL_ICON/10144.svg',
    10145: '/Icon/ALL_ICON/10145.svg',
    10146: '/Icon/ALL_ICON/10146.svg',
    10147: '/Icon/ALL_ICON/10147.svg',
    10206: '/Icon/ALL_ICON/10206.svg',
  },
  [Category.OBJECT]: {},
  [Category.EQUIPMENT]: {
    10082: '/Icon/ALL_ICON/10082.svg',
    10083: '/Icon/ALL_ICON/10083.svg',
    10084: '/Icon/ALL_ICON/10084.svg',
    10085: '/Icon/ALL_ICON/10085.svg',
    10087: '/Icon/ALL_ICON/10087.svg',
    10088: '/Icon/ALL_ICON/10088.svg',
    10089: '/Icon/ALL_ICON/10089.svg',
    10090: '/Icon/ALL_ICON/10090.svg',
    10092: '/Icon/ALL_ICON/10092.svg',
    10093: '/Icon/ALL_ICON/10093.svg',
    10094: '/Icon/ALL_ICON/10094.svg',
    10095: '/Icon/ALL_ICON/10095.svg',
    10097: '/Icon/ALL_ICON/10097.svg',
    10098: '/Icon/ALL_ICON/10098.svg',
    10099: '/Icon/ALL_ICON/10099.svg',
    10101: '/Icon/ALL_ICON/10101.svg',
    10102: '/Icon/ALL_ICON/10102.svg',
    10103: '/Icon/ALL_ICON/10103.svg',
    10104: '/Icon/ALL_ICON/10104.svg',
    10106: '/Icon/ALL_ICON/10106.svg',
    10107: '/Icon/ALL_ICON/10107.svg',
  },
  [Category.ELECTRICAL]: {
    10107: '/Icon/ALL_ICON/10107.svg',
    10108: '/Icon/ALL_ICON/10108.svg',
    10110: '/Icon/ALL_ICON/10110.svg',
    10111: '/Icon/ALL_ICON/10111.svg',
    10112: '/Icon/ALL_ICON/10112.svg',
    10113: '/Icon/ALL_ICON/10113.svg',
    10114: '/Icon/ALL_ICON/10114.svg',
    10116: '/Icon/ALL_ICON/10116.svg',
    10117: '/Icon/ALL_ICON/10117.svg',
    10118: '/Icon/ALL_ICON/10118.svg',
    10119: '/Icon/ALL_ICON/10119.svg',
    10120: '/Icon/ALL_ICON/10120.svg',
    10121: '/Icon/ALL_ICON/10121.svg',
    10122: '/Icon/ALL_ICON/10122.svg',
    10123: '/Icon/ALL_ICON/10123.svg',
    10125: '/Icon/ALL_ICON/10125.svg',
    10126: '/Icon/ALL_ICON/10126.svg',
    10127: '/Icon/ALL_ICON/10127.svg',
    10129: '/Icon/ALL_ICON/10129.svg',
    10130: '/Icon/ALL_ICON/10130.svg',
    10131: '/Icon/ALL_ICON/10131.svg',
    10132: '/Icon/ALL_ICON/10132.svg',
  },
  [Category.VENTILATION_EQUIPMENT]: {
    10134: '/Icon/ALL_ICON/10134.svg',
    10135: '/Icon/ALL_ICON/10135.svg',
    10136: '/Icon/ALL_ICON/10136.svg',
    10137: '/Icon/ALL_ICON/10137.svg',
  },
  [Category.WINDOW]: {
    10139: '/Icon/ALL_ICON/10139.svg',
    10140: '/Icon/ALL_ICON/10140.svg',
    10141: '/Icon/ALL_ICON/10141.svg',
    10142: '/Icon/ALL_ICON/10142.svg',
    10143: '/Icon/ALL_ICON/10143.svg',
    10144: '/Icon/ALL_ICON/10144.svg',
    10145: '/Icon/ALL_ICON/10145.svg',
    10146: '/Icon/ALL_ICON/10146.svg',
    10147: '/Icon/ALL_ICON/10147.svg',
  },
};

/**
 * Mapping từ id và category sang cloud URL
 * Dữ liệu được lấy từ menu JSON files
 */
const CLOUD_URL_MAP: Record<string, Record<number, string>> = {
  [Category.STAIR]: {
    10025: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10025_stair.svg',
    10026: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10026_stair.svg',
    10027: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10027_stair.svg',
    10028: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10028_stair.svg',
    10029: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10029_stair.svg',
    10030: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10030_stair.svg',
    10031: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10031_stair.svg',
    10032: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10032_stair.svg',
    10033: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10033_stair.svg',
    10034: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10034_stair.svg',
    10035: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10035_stair.svg',
    10036: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10036_stair.svg',
    10037: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10037_stair.svg',
    10038: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10038_stair.svg',
    10039: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10039_stair.svg',
    10040: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10040_stair.svg',
    10041: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/stairs/10041_stair.svg',
  },
  [Category.FITTING]: {
    10043: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10043_fitting.svg',
    10044: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10044_fitting.svg',
    10045: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10045_fitting.svg',
    10046: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10046_fitting.svg',
    10047: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10047_fitting.svg',
    10048: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10048_fitting.svg',
    10049: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10049_fitting.svg',
    10050: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10050_fitting.svg',
    10051: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10051_fitting.svg',
    10052: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10052_fitting.svg',
    10053: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10053_fitting.svg',
    10054: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10054_fitting.svg',
    10055: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10055_fitting.svg',
    10056: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10056_fitting.svg',
    10057: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10057_fitting.svg',
    10058: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10058_fitting.svg',
    10059: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10059_fitting.svg',
    10060: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10060_fitting.svg',
    10061: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10061_fitting.svg',
    10062: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10062_fitting.svg',
    10063: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10063_fitting.svg',
    10064: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10064_fitting.svg',
    10065: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/default.svg',
    10066: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/default.svg',
    10067: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/default.svg',
    10068: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10068_fitting.svg',
    10069: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10069_fitting.svg',
    10070: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10070_fitting.svg',
    10071: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10071_fitting.svg',
    10072: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10072_fitting.svg',
    10073: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10073_fitting.svg',
    10074: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10074_fitting.svg',
    10075: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10075_fitting.svg',
    10076: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10076_fitting.svg',
    10077: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10077_fitting.svg',
    10078: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/default.svg',
    10079: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10079_fitting.svg',
    10080: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/fittings/10080_fitting.svg',
  },
  [Category.EQUIPMENT]: {
    10082: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/kitchen_i_type_right_sink.svg',
    10083: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/kitchen_i_type_left_sink.svg',
    10084: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/kitchen_l_type_right_sink.svg',
    10085: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/kitchen_l_type_left_sink.svg',
    10087: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/bathtub_conventional.svg',
    10088: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/unit_bath_0_75_tsubo.svg',
    10089: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/unit_bath_1_tsubo.svg',
    10090: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/unit_bath_1_25_tsubo.svg',
    10092: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/washbasin_1.svg',
    10093: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/washbasin_2.svg',
    10094: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/washbasin_3.svg',
    10097: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/western_style_toilet.svg',
    10098: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/japanese_style_toilet.svg',
    10101: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/gas_water_heater.svg',
    10102: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/kerosene_boiler.svg',
    10103: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/electric_water_heater.svg',
    10104: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/eco_cute_heat_pump.svg',
    10106: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/wall_mounted_air_conditioner.svg',
    10107: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/housing_equipments/ceiling_mounted_air_conditioner.svg',
  },
  [Category.VENTILATION_EQUIPMENT]: {
    10134: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/ventilation_equipments/default.svg',
    10135: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/ventilation_equipments/default.svg',
    10136: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/ventilation_equipments/default.svg',
    10137: 'https://d3omdp90l7moty.cloudfront.net/housingstaff/sample/master_icons/ventilation_equipments/default.svg',
  },
  [Category.WINDOW]: {
    10139: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
    10140: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
    10141: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
    10142: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
    10143: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
    10144: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
    10145: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
    10146: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
    10147: 'https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/default.svg',
  },
  [Category.OBJECT]: {},
};

/**
 * Lấy cloud URL từ mapping dựa vào id và category
 * @param id - ID của item (string hoặc number)
 * @param category - Category của item
 * @returns Cloud URL hoặc null nếu không tìm thấy
 */
export function getCloudImageUrl(id: string | number, category: Category): string | null {
  const itemId = typeof id === 'string' ? parseInt(id, 10) : id;

  try {
    const categoryMap = CLOUD_URL_MAP[category];
    if (!categoryMap) {
      return null;
    }

    const cloudUrl = categoryMap[itemId];
    return cloudUrl || null;
  } catch (error) {
    console.error('[ImageUrlMapper] getCloudImageUrl error:', error);
    return null;
  }
}

/**
 * Lấy URL local từ mapping dựa vào id và category
 * Ưu tiên local URL, nếu không có thì fallback về cloud URL từ mapping hoặc fallbackUrl
 * @param id - ID của item (string hoặc number)
 * @param category - Category của item
 * @param fallbackUrl - Cloud URL để fallback nếu không tìm thấy local URL và cloud URL mapping (từ file_url trong menu JSON)
 * @returns URL local, cloud URL từ mapping, fallbackUrl, hoặc null nếu không tìm thấy
 */
export function getLocalImageUrl(
  id: string | number,
  category: Category,
  fallbackUrl?: string
): string | null {
  const itemId = typeof id === 'string' ? parseInt(id, 10) : id;

  try {
    // Ưu tiên 1: Local URL từ mapping
    const categoryMap = IMAGE_URL_MAP[category];
    if (categoryMap) {
      const localUrl = categoryMap[itemId];
      if (localUrl) {
        return localUrl;
      }
    }

    // Ưu tiên 2: Cloud URL từ mapping
    const cloudUrl = getCloudImageUrl(itemId, category);
    if (cloudUrl) {
      return cloudUrl;
    }

    // Ưu tiên 3: Fallback URL (từ parameter)
    return fallbackUrl || null;
  } catch (error) {
    console.error('[ImageUrlMapper] getLocalImageUrl error:', error);
    return fallbackUrl || null;
  }
}


/**
 * Update mapping URLs dynamically from fetched menu data
 * @param category - Category of the menu items
 * @param menuItems - List of menu items
 */
export const updateImageUrlMapFromMenu = (category: Category, menuItems: any[]) => {
  if (!Array.isArray(menuItems)) {
    console.warn('[ImageUrlMapper] Invalid menu items for image update');
    return;
  }

  // Ensure category maps exist
  if (!IMAGE_URL_MAP[category]) IMAGE_URL_MAP[category] = {};
  if (!CLOUD_URL_MAP[category]) CLOUD_URL_MAP[category] = {};

  let updateCount = 0;
  menuItems.forEach(item => {
    if (item.id) {
      const itemId = typeof item.id === 'string' ? parseInt(item.id, 10) : item.id;

      // Update Cloud URL from file_url if available
      if (item.file_url) {
        CLOUD_URL_MAP[category][itemId] = item.file_url;
        updateCount++;
      }

      // Logic to map local URL can also be added if we have a pattern, 
      // but typically menu JSON only provides cloud file_url.
      // However, we preserve the hardcoded local map as Priority 1 
      // unless we want to override it. 
      // For now, we mainly update CLOUD_URL_MAP to reflect new data from JSON.
    }
  });

  if (updateCount > 0) {
    console.log(`[ImageUrlMapper] Updated ${updateCount} URLs for category ${category}`);
  }
}
