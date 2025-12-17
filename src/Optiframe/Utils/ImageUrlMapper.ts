/**
 * ImageUrlMapper.ts
 * Maps item IDs to local image URLs and cloud URLs from LeftSidebarData
 */

import { Category } from '../../Services/DataTypes';

/**
 * Mapping từ id và category sang local URL
 * Dữ liệu được lấy từ demo-webcad/app/2d/constants/LeftSidebarData.ts
 */
const IMAGE_URL_MAP: Record<string, Record<number, string>> = {
  [Category.STAIR]: {
    10025: '/Icon/master_icon/stairs/10025_stair.svg',
    10026: '/Icon/master_icon/stairs/10026_stair.svg',
    10027: '/Icon/master_icon/stairs/10027_stair.svg',
    10028: '/Icon/master_icon/stairs/10028_stair.svg',
    10029: '/Icon/master_icon/stairs/10029_stair.svg',
    10030: '/Icon/master_icon/stairs/10030_stair.svg',
    10031: '/Icon/master_icon/stairs/10031_stair.svg',
    10032: '/Icon/master_icon/stairs/10032_stair.svg',
    10033: '/Icon/master_icon/stairs/10033_stair.svg',
    10034: '/Icon/master_icon/stairs/10034_stair.svg',
    10035: '/Icon/master_icon/stairs/10035_stair.svg',
    10036: '/Icon/master_icon/stairs/10036_stair.svg',
    10037: '/Icon/master_icon/stairs/10037_stair.svg',
    10038: '/Icon/master_icon/stairs/10038_stair.svg',
    10039: '/Icon/master_icon/stairs/10039_stair.svg',
    10040: '/Icon/master_icon/stairs/10040_stair.svg',
    10041: '/Icon/master_icon/stairs/10041_stair.svg',
  },
  [Category.FITTING]: {
    10043: '/Icon/master_icon/fittings/10043_fitting.svg',
    10044: '/Icon/master_icon/fittings/10044_fitting.svg',
    10045: '/Icon/master_icon/fittings/10045_fitting.svg',
    10046: '/Icon/master_icon/fittings/10046_fitting.svg',
    10047: '/Icon/master_icon/fittings/10047_fitting.svg',
    10048: '/Icon/master_icon/fittings/10048_fitting.svg',
    10049: '/Icon/master_icon/fittings/10049_fitting.svg',
    10050: '/Icon/master_icon/fittings/10050_fitting.svg',
    10051: '/Icon/master_icon/fittings/10051_fitting.svg',
    10052: '/Icon/master_icon/fittings/10052_fitting.svg',
    10053: '/Icon/master_icon/fittings/10053_fitting.svg',
    10054: '/Icon/master_icon/fittings/10054_fitting.svg',
    10055: '/Icon/master_icon/fittings/10055_fitting.svg',
    10056: '/Icon/master_icon/fittings/10056_fitting.svg',
    10057: '/Icon/master_icon/fittings/10057_fitting.svg',
    10058: '/Icon/master_icon/fittings/10058_fitting.svg',
    10059: '/Icon/master_icon/fittings/10059_fitting.svg',
    10060: '/Icon/master_icon/fittings/10060_fitting.svg',
    10061: '/Icon/master_icon/fittings/10061_fitting.svg',
    10062: '/Icon/master_icon/fittings/10062_fitting.svg',
    10063: '/Icon/master_icon/fittings/10063_fitting.svg',
    10064: '/Icon/master_icon/fittings/10064_fitting.svg',
    10065: '/Icon/master_icon/fittings/default.svg',
    10066: '/Icon/master_icon/fittings/default.svg',
    10067: '/Icon/master_icon/fittings/default.svg',
    10068: '/Icon/master_icon/fittings/10068_fitting.svg',
    10069: '/Icon/master_icon/fittings/10069_fitting.svg',
    10070: '/Icon/master_icon/fittings/10070_fitting.svg',
    10071: '/Icon/master_icon/fittings/10071_fitting.svg',
    10072: '/Icon/master_icon/fittings/10072_fitting.svg',
    10073: '/Icon/master_icon/fittings/10073_fitting.svg',
    10074: '/Icon/master_icon/fittings/10074_fitting.svg',
    10075: '/Icon/master_icon/fittings/10075_fitting.svg',
    10076: '/Icon/master_icon/fittings/10076_fitting.svg',
    10077: '/Icon/master_icon/fittings/10077_fitting.svg',
    10078: '/Icon/master_icon/fittings/default.svg',
    10079: '/Icon/master_icon/fittings/10079_fitting.svg',
    10080: '/Icon/master_icon/fittings/10080_fitting.svg',
  },
  [Category.EQUIPMENT]: {
    10082: '/Icon/master_icon/equipments/kitchen_i_type_right_sink.svg',
    10083: '/Icon/master_icon/equipments/kitchen_i_type_left_sink.svg',
    10084: '/Icon/master_icon/equipments/kitchen_l_type_right_sink.svg',
    10085: '/Icon/master_icon/equipments/kitchen_l_type_left_sink.svg',
    10087: '/Icon/master_icon/equipments/bathtub_conventional.svg',
    10088: '/Icon/master_icon/equipments/unit_bath_0_75_tsubo.svg',
    10089: '/Icon/master_icon/equipments/unit_bath_1_tsubo.svg',
    10090: '/Icon/master_icon/equipments/unit_bath_1_25_tsubo.svg',
    10092: '/Icon/master_icon/equipments/washbasin_1.svg',
    10093: '/Icon/master_icon/equipments/washbasin_2.svg',
    10094: '/Icon/master_icon/equipments/washbasin_3.svg',
    10097: '/Icon/master_icon/equipments/western_style_toilet.svg',
    10098: '/Icon/master_icon/equipments/japanese_style_toilet.svg',
    10101: '/Icon/master_icon/equipments/gas_water_heater.svg',
    10102: '/Icon/master_icon/equipments/kerosene_boiler.svg',
    // Note: 10103, 10104, 10106, 10107 files not found in local directory
    // They will fallback to remote URL from menu JSON
  },
  [Category.VENTILATION_EQUIPMENT]: {
    10134: '/Icon/master_icon/ventilation/default.svg',
    10135: '/Icon/master_icon/ventilation/default.svg',
    10136: '/Icon/master_icon/ventilation/default.svg',
    10137: '/Icon/master_icon/ventilation/default.svg',
  },
  [Category.WINDOW]: {
    10139: '/Icon/master_icon/fittings/default.svg',
    10140: '/Icon/master_icon/fittings/default.svg',
    10141: '/Icon/master_icon/fittings/default.svg',
    10142: '/Icon/master_icon/fittings/default.svg',
    10143: '/Icon/master_icon/fittings/default.svg',
    10144: '/Icon/master_icon/fittings/default.svg',
    10145: '/Icon/master_icon/fittings/default.svg',
    10146: '/Icon/master_icon/fittings/default.svg',
    10147: '/Icon/master_icon/fittings/default.svg',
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

