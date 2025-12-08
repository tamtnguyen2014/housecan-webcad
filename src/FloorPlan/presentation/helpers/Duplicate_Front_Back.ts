/**
 * Duplicate_Front_Back.ts
 *
 * Tập trung tất cả các hàm duplicate cho các elements:
 * - Room (Phòng)
 * - Opening (Door/Window - Cửa/Cửa sổ)
 * - Stair (Cầu thang)
 * - Equipment (BIM/Pillar/Wall - Dầm/Cột/Tường)
 *
 * Mục đích: Tránh code duplicate và dễ bảo trì
 */

import * as THREE from 'three';
import Konva from 'konva';
import { v4 as uuidv4 } from 'uuid';
import { MathUtils } from '../../utils/MathUtils';
import { RawOpening } from '../../types';

// Types
export interface DuplicateOffset {
  x: number;
  y: number;
  z?: number;
}

/**
 * Updated: 2025-11-21 - Helper function để convert cloudfront URL sang local URL
 * Tránh lỗi CORS khi duplicate
 */
function convertCloudfrontToLocalUrl(
  imagePath: string | undefined
): string | undefined {
  if (!imagePath || !imagePath.includes('cloudfront.net')) {
    return imagePath;
  }

  // Extract filename từ cloudfront URL
  const filename = imagePath.split('/').pop();
  if (!filename) {
    return imagePath;
  }

  // Extract ID từ filename (format: {id}_fitting.svg hoặc {id}_stair.svg)
  const idMatch = filename.match(/^(\d+)_/);
  if (!idMatch) {
    return imagePath;
  }

  // Extract category từ filename
  let categoryName = 'fittings'; // default
  if (filename.includes('_fitting')) {
    categoryName = 'fittings';
  } else if (filename.includes('_stair')) {
    categoryName = 'stairs';
  } else if (filename.includes('equipment')) {
    categoryName = 'equipments';
  }

  // Convert sang local URL format: /Icon/master_icon/{category}/{filename}
  return `/Icon/master_icon/${categoryName}/${filename}`;
}

export interface DuplicateResult<T> {
  clonedItem: T;
  newId: string;
  offset: DuplicateOffset;
}

// ============= HELPER FUNCTIONS =============

/**
 * Tạo ID mới cho item được duplicate
 * Sử dụng uuid để tạo ID hoàn toàn mới, không dựa trên ID cũ
 */
export function generateDuplicateId(originalId: string): string {
  return uuidv4();
}

/**
 * Updated: 2025-11-21 - Tính toán offset mặc định cho duplicate (di chuyển sang phải và xuống dưới 20px)
 * LƯU Ý: Hàm này KHÔNG được sử dụng cho room duplicate.
 * Room duplicate sử dụng offset từ FloorPlan.duplicateRoom (1 meter = 100 pixels, không phải 20 pixels).
 */
export function getDefaultOffset(): DuplicateOffset {
  return { x: 20, y: 20, z: 0 };
}

/**
 * Flash highlight effect để người dùng thấy item vừa được duplicate
 */
export function flashHighlight(
  target: Konva.Group,
  color: string = '#3b82f6'
): void {
  // Đảm bảo target đã có layer
  const layer = target.getLayer();
  if (!layer) {
    console.warn(
      '[flashHighlight] Target group is not in a layer, cannot flash highlight'
    );
    return;
  }

  const bbox = target.getClientRect({ skipShadow: true, skipStroke: true });
  const overlay = new Konva.Rect({
    x: bbox.x - 6,
    y: bbox.y - 6,
    width: bbox.width + 12,
    height: bbox.height + 12,
    stroke: color,
    strokeWidth: 3,
    dash: [8, 6],
    listening: false,
    opacity: 0.9,
    name: 'duplicate-flash-overlay',
  });

  // Add overlay vào layer trước khi tạo Tween
  layer.add(overlay);
  layer.batchDraw();

  // Đảm bảo overlay đã được add vào layer trước khi tạo Tween
  // Sử dụng setTimeout để đảm bảo overlay đã được add
  setTimeout(() => {
    if (overlay.getLayer()) {
      // Tạo fade-out animation rồi tự xóa
      const tween = new Konva.Tween({
        node: overlay,
        duration: 0.6,
        opacity: 0,
        onFinish: () => overlay.destroy(),
      });
      tween.play();
    } else {
      console.warn('[flashHighlight] Overlay not in layer, destroying it');
      overlay.destroy();
    }
  }, 0);
}

// ============= DUPLICATE ROOM =============

/**
 * Duplicate Room - Tạo bản sao của phòng
 * Sử dụng trong Room.ts và FloorPlan.ts
 */
export function duplicateRoomData(
  room: any,
  offset: THREE.Vector3 = new THREE.Vector3(100, 100, 0),
  newName?: string
): any {
  // Đảm bảo displayPolygon được cập nhật trước khi duplicate
  if (typeof room.updateDisplayPolygon === 'function') {
    room.updateDisplayPolygon();
  }

  // Updated: 2025-11-21 - Helper function để apply offset vào transform matrix
  // Điều này đảm bảo phòng duplicate giống y hệt phòng gốc về rotation/scale, chỉ khác vị trí
  const applyOffsetToTransform = (transform: any): number[] => {
    const transformArray = Array.isArray(transform)
      ? [...transform]
      : transform.toArray
        ? transform.toArray()
        : new THREE.Matrix4().identity().toArray();

    if (transformArray.length >= 16) {
      // Apply offset to translation components (index 12 = x, index 14 = z/y)
      // KHÔNG thay đổi các thành phần khác (rotation, scale) - index 0-11
      transformArray[12] = (transformArray[12] || 0) + offset.x;
      transformArray[14] = (transformArray[14] || 0) + offset.y;
    }

    return transformArray;
  };

  // Helper function để convert Wall object sang raw data format
  const convertWallToRawData = (wall: any): any => {
    // Lấy transform array từ Matrix4 hoặc array
    const transformArray = Array.isArray(wall.transform)
      ? [...wall.transform]
      : wall.transform?.toArray
        ? wall.transform.toArray()
        : new THREE.Matrix4().identity().toArray();

    // Apply offset
    const offsetTransform = applyOffsetToTransform(transformArray);

    // Lấy category từ Wall object (có thể là string hoặc object)
    let category: any;
    if (typeof wall.category === 'string') {
      category = { [wall.category]: {} };
    } else if (wall.category && typeof wall.category === 'object') {
      category = { ...wall.category };
    } else {
      category = { wall: {} };
    }

    // Lấy dimensions từ _rawDimensions hoặc từ length/thickness/height
    let dimensions: number[];
    if (wall._rawDimensions) {
      dimensions = [
        wall._rawDimensions.d1 || wall.length || 0,
        wall._rawDimensions.d2 || wall.thickness || 0,
        wall._rawDimensions.d3 || wall.height || 0,
      ];
    } else {
      dimensions = [wall.length || 0, wall.thickness || 0, wall.height || 0];
    }

    // Tạo raw data format
    // Không copy centerPoint, startPoint, endPoint vì chúng là world coordinates
    // Wall constructor sẽ tính lại từ transform mới (đã được offset)
    // Điều này đảm bảo startPoint và endPoint khớp với transform mới
    return {
      identifier: uuidv4(),
      category: category,
      story: wall.story || 'default',
      parentIdentifier: undefined, // Sẽ được set sau khi tạo room
      transform: offsetTransform,
      dimensions: dimensions,
      material: wall.material || 'drywall',
      isVisible: wall.isVisible !== undefined ? wall.isVisible : true,
      isDeleted: wall.isDeleted !== undefined ? wall.isDeleted : false,
      // KHÔNG copy centerPoint, startPoint, endPoint
      // Wall constructor sẽ tính lại từ transform mới (đã được offset)
      // Điều này đảm bảo các điểm khớp với transform mới và walls sẽ di chuyển theo room
    };
  };

  // Helper function để convert element (door, window, opening, furniture) sang raw data format
  const convertElementToRawData = (
    element: any,
    defaultCategory: string
  ): any => {
    const transformArray = Array.isArray(element.transform)
      ? [...element.transform]
      : element.transform?.toArray
        ? element.transform.toArray()
        : new THREE.Matrix4().identity().toArray();

    const offsetTransform = applyOffsetToTransform(transformArray);

    let category: any;
    if (typeof element.category === 'string') {
      category = { [element.category]: {} };
    } else if (element.category && typeof element.category === 'object') {
      category = { ...element.category };
    } else {
      category = { [defaultCategory]: {} };
    }

    let dimensions: number[];
    if (element._rawDimensions) {
      dimensions = [
        element._rawDimensions.d1 || 0,
        element._rawDimensions.d2 || 0,
        element._rawDimensions.d3 || 0,
      ];
    } else if (element.dimensions) {
      dimensions = [...element.dimensions];
    } else {
      dimensions = [0, 0, 0];
    }

    return {
      identifier: uuidv4(),
      category: category,
      story: element.story || 'default',
      parentIdentifier: undefined,
      transform: offsetTransform,
      dimensions: dimensions,
      // Copy các thuộc tính khác nếu có
      ...(element.material && { material: element.material }),
      ...(element.imagePath && { imagePath: element.imagePath }),
      ...(element.name && { name: element.name }),
      ...(element.x !== undefined && { x: element.x }),
      ...(element.y !== undefined && { y: element.y }),
      ...(element.stairType && { stairType: element.stairType }),
    };
  };

  // Tạo dữ liệu mới cho phòng được duplicate
  const duplicatedData: any = {
    walls: (room.walls || []).map((wall: any) => convertWallToRawData(wall)),
    doors: (room.doors || []).map((door: any) =>
      convertElementToRawData(door, 'door')
    ),
    windows: (room.windows || []).map((window: any) =>
      convertElementToRawData(window, 'window')
    ),
    openings: (room.openings || []).map((opening: any) =>
      convertElementToRawData(opening, 'opening')
    ),
    objects: (room.furniture || []).map((furniture: any) =>
      convertElementToRawData(furniture, 'furniture')
    ),
    floors: (room.floors || []).map((floor: any) => {
      // Lấy polygonCorners gốc (local coordinates) - không offset vì sẽ được transform bởi transform matrix
      // polygonCorners là local coordinates, sẽ được transform bởi transform matrix khi render
      let polygonCorners: [number, number, number][] = [];

      // Ưu tiên lấy từ polygonCorners trực tiếp (local coordinates)
      if (
        floor.polygonCorners &&
        Array.isArray(floor.polygonCorners) &&
        floor.polygonCorners.length > 0
      ) {
        // Copy polygonCorners gốc (local coordinates) - không offset
        polygonCorners = floor.polygonCorners.map((p: any) => {
          if (Array.isArray(p) && p.length >= 2) {
            return [p[0], p[1], p[2] || 0] as [number, number, number];
          }
          return [0, 0, 0] as [number, number, number];
        });
      } else if (
        floor.get2DPolygon &&
        typeof floor.get2DPolygon === 'function'
      ) {
        // Nếu không có polygonCorners, lấy từ get2DPolygon (local coordinates)
        // get2DPolygon() trả về local coordinates từ polygonCorners
        const localPolygon = floor.get2DPolygon();
        if (
          localPolygon &&
          Array.isArray(localPolygon) &&
          localPolygon.length > 0
        ) {
          polygonCorners = localPolygon.map(
            (p: any) =>
              [
                typeof p.x === 'number' ? p.x : Array.isArray(p) ? p[0] : 0,
                typeof p.y === 'number' ? p.y : Array.isArray(p) ? p[1] : 0,
                0,
              ] as [number, number, number]
          );
        }
      }

      // Nếu vẫn không có polygonCorners, log warning
      if (polygonCorners.length === 0) {
        console.warn(
          `[duplicateRoomData] No polygonCorners found for floor in room "${room.name}"`
        );
      }

      // Update the transform matrix to include the offset
      // Chỉ offset transform, không offset polygonCorners (vì polygonCorners là local coordinates)
      const transformArray = Array.isArray(floor.transform)
        ? [...floor.transform]
        : floor.transform?.toArray
          ? floor.transform.toArray()
          : new THREE.Matrix4().identity().toArray();

      // Updated: 2025-11-21 - Lưu transform gốc trước khi offset để debug
      const originalTransform12 = transformArray[12];
      const originalTransform14 = transformArray[14];

      // Apply offset to translation components (index 12 = x, index 14 = z/y)
      transformArray[12] = (transformArray[12] || 0) + offset.x;
      transformArray[14] = (transformArray[14] || 0) + offset.y;

      // Updated: 2025-11-21 - Debug log để kiểm tra offset (đã bỏ điều kiện _copy vì không còn _copy nữa)
      if (room.name) {
        console.log(`[duplicateRoomData] Duplicating "${room.name}":`, {
          originalTransform: {
            x: originalTransform12,
            y: originalTransform14,
          },
          offset: {
            x: offset.x,
            y: offset.y,
          },
          newTransform: {
            x: transformArray[12],
            y: transformArray[14],
          },
          polygonCornersCount: polygonCorners.length,
          firstPolygonCorner: polygonCorners[0] || null,
        });
      }

      return {
        ...floor,
        identifier: uuidv4(),
        polygonCorners: polygonCorners, // Giữ nguyên local coordinates (không offset)
        transform: transformArray, // Transform đã được offset
        // Đảm bảo các thuộc tính cần thiết được copy
        category: floor.category || { floor: {} },
        story: floor.story || 'default',
        dimensions: floor.dimensions || [0, 0, 0],
      };
    }),
    sections: [
      {
        // Updated: 2025-11-21 - Giữ nguyên tên gốc, không thêm "_copy"
        // Phân biệt các phòng bằng ID (mỗi phòng có ID duy nhất)
        label: newName || room.name || 'Room',
      },
    ],
    identifier: `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`, // Generate new identifier for duplicated room
    story: room.story || '',
    key: room.key, // Copy key để giữ lại màu của room gốc khi duplicate
    menuId: room.menuId, // Copy menuId từ room gốc (ID from room_menu.json, e.g., '10017')
    background_color: room.background_color, // Copy background_color từ room gốc
    wall_color: room.wall_color, // Copy wall_color từ room gốc
  };

  //   // Log để kiểm tra các thông tin được copy
  console.log('[duplicateRoomData] Room data copied:', {
    originalMenuId: room.menuId,
    duplicatedMenuId: duplicatedData.menuId,
    originalKey: room.key,
    duplicatedKey: duplicatedData.key,
    originalBackgroundColor: room.background_color,
    duplicatedBackgroundColor: duplicatedData.background_color,
    originalWallColor: room.wall_color,
    duplicatedWallColor: duplicatedData.wall_color,
  });

  return duplicatedData;
}

/**
 * Updated: 2025-11-21 - Helper để tính offset cho room duplicate
 * LƯU Ý: Hàm này KHÔNG được sử dụng trong FloorPlan.duplicateRoom.
 * FloorPlan.duplicateRoom sử dụng offset trực tiếp từ tham số (1 meter = 100 pixels).
 * Hàm này chỉ được giữ lại để tương thích với code cũ, nhưng KHÔNG nên được sử dụng cho room duplicate.
 */
export function calculateRoomOffset(
  customOffset?: DuplicateOffset
): THREE.Vector3 {
  // Updated: 2025-11-21 - KHÔNG sử dụng getDefaultOffset() (20 pixel) cho room duplicate
  // Room duplicate sử dụng offset từ FloorPlan.duplicateRoom (1 meter = 100 pixels)
  const offset = customOffset || { x: 100, y: 100, z: 0 };
  return new THREE.Vector3(offset.x || 100, offset.y || 100, offset.z || 0);
}

// ============= DUPLICATE OPENING (DOOR/WINDOW) =============

/**
 * Duplicate Opening (Door/Window) - Tạo bản sao của cửa/cửa sổ
 * Sử dụng trong OpeningRenderer.ts
 */
// Updated: 2025-11-21 - Đảm bảo imagePath được copy khi duplicate
export function duplicateOpening(
  original: any,
  offset?: DuplicateOffset
): DuplicateResult<RawOpening> {
  const defaultOffset = getDefaultOffset();
  const duplicateOffset = offset || defaultOffset;

  const newId = generateDuplicateId(original.id || original.identifier);

  // Updated: 2025-11-21 - Convert cloudfront URL sang local URL nếu có
  const originalImagePath = original.imagePath || original.image_path;
  const convertedImagePath = convertCloudfrontToLocalUrl(originalImagePath);

  const clone: RawOpening = {
    ...original,
    id: newId,
    identifier: newId,
    // Updated: 2025-11-21 - Đảm bảo imagePath được copy đúng và convert sang local URL
    imagePath: convertedImagePath,
    image_path: convertedImagePath,
  } as RawOpening;

  // Offset position for clones
  if (original.x !== undefined && original.y !== undefined) {
    (clone as any).x = (original.x || 0) + duplicateOffset.x;
    (clone as any).y = (original.y || 0) + duplicateOffset.y;
  } else if (original.transform) {
    // Shift transform matrix by offset
    const t = Array.isArray(original.transform)
      ? [...original.transform]
      : [...original.transform.elements];

    if (t.length >= 16) {
      t[12] = (t[12] || 0) + duplicateOffset.x;
      t[14] = (t[14] || 0) + duplicateOffset.y;
    }

    // Preserve same shape of transform as original
    (clone as any).transform = Array.isArray(original.transform)
      ? t
      : { ...original.transform, elements: t };

    // Re-expose x/y computed from transform
    const td = MathUtils.extractTransformData(t);
    (clone as any).x = td.posX;
    (clone as any).y = td.posZ;
  }

  return {
    clonedItem: clone,
    newId,
    offset: duplicateOffset,
  };
}

// ============= DUPLICATE STAIR =============

/**
 * Updated: 2025-11-21 - Duplicate Stair - Tạo bản sao của cầu thang
 * Sử dụng trong FurnitureRenderer.ts
 */
export function duplicateStair(
  original: any,
  offset?: DuplicateOffset
): DuplicateResult<any> {
  const defaultOffset = getDefaultOffset();
  const duplicateOffset = offset || defaultOffset;

  const newId = generateDuplicateId(original.id || original.identifier);

  // Updated: 2025-11-21 - Convert cloudfront URL sang local URL nếu có
  const originalImagePath = original.imagePath || original.image_path;
  const convertedImagePath = convertCloudfrontToLocalUrl(originalImagePath);

  const clone = {
    ...original,
    id: newId,
    identifier: newId,
    // Updated: 2025-11-21 - Đảm bảo imagePath được copy đúng và convert sang local URL
    imagePath: convertedImagePath,
    image_path: convertedImagePath,
    // Offset position for clones
    x: (original.x || 0) + duplicateOffset.x,
    y: (original.y || 0) + duplicateOffset.y,
  };

  return {
    clonedItem: clone,
    newId,
    offset: duplicateOffset,
  };
}

// ============= DUPLICATE EQUIPMENT (BIM/PILLAR/WALL) =============

/**
 * Updated: 2025-11-21 - Duplicate Equipment (BIM/Pillar/Wall) - Tạo bản sao của dầm/cột/tường
 * Sử dụng trong FurnitureRenderer.ts
 */
export function duplicateEquipment(
  original: any,
  offset?: DuplicateOffset
): DuplicateResult<any> {
  const defaultOffset = getDefaultOffset();
  const duplicateOffset = offset || defaultOffset;

  const newId = generateDuplicateId(original.id || original.identifier);

  // Updated: 2025-11-21 - Convert cloudfront URL sang local URL nếu có
  const originalImagePath = original.imagePath || original.image_path;
  const convertedImagePath = convertCloudfrontToLocalUrl(originalImagePath);

  const clone = {
    ...original,
    id: newId,
    identifier: newId,
    // Updated: 2025-11-21 - Đảm bảo imagePath được copy đúng và convert sang local URL
    imagePath: convertedImagePath,
    image_path: convertedImagePath,
    // Offset position for clones
    x: (original.x || 0) + duplicateOffset.x,
    y: (original.y || 0) + duplicateOffset.y,
  };

  return {
    clonedItem: clone,
    newId,
    offset: duplicateOffset,
  };
}

// ============= DUPLICATE DOOR FROM FURNITURE RENDERER =============

/**
 * Updated: 2025-11-21 - Duplicate Door from FurnitureRenderer - Tạo bản sao cửa được render qua FurnitureRenderer
 * Có xử lý đặc biệt cho width/height từ Konva
 * Sử dụng trong FurnitureRenderer.ts
 */
export function duplicateFittingFromFurniture(
  original: any,
  doorGroup?: Konva.Group,
  offset?: DuplicateOffset
): DuplicateResult<any> {
  const defaultOffset = getDefaultOffset();
  const duplicateOffset = offset || defaultOffset;

  let currentWidth = original.width;
  let currentHeight = original.height;

  // Nếu có doorGroup từ Konva, lấy width/height thực tế từ Konva
  if (doorGroup) {
    const rect = doorGroup.findOne('.opening-rect') as Konva.Rect;
    if (rect) {
      currentWidth = rect.width();
      currentHeight = rect.height();

      // Ưu tiên dimensions từ original data nếu có thay đổi
      if (original.width && original.width !== currentWidth) {
        currentWidth = original.width;
      }
      if (original.height && original.height !== currentHeight) {
        currentHeight = original.height;
      }
    }
  }

  const newId = generateDuplicateId(original.id || original.identifier);

  // Updated: 2025-11-21 - Convert cloudfront URL sang local URL nếu có
  const originalImagePath = original.imagePath || original.image_path;
  const convertedImagePath = convertCloudfrontToLocalUrl(originalImagePath);

  const clone = {
    ...original,
    id: newId,
    identifier: newId,
    // Updated: 2025-11-21 - Đảm bảo imagePath được copy đúng và convert sang local URL
    imagePath: convertedImagePath,
    image_path: convertedImagePath,
    width: currentWidth,
    height: currentHeight,
    // Update dimensions array if it exists
    ...(original.dimensions && {
      dimensions: [
        currentWidth,
        original.dimensions[1] || original.height || 10,
        currentHeight,
      ],
    }),
    // Update raw dimensions if they exist
    ...(original._rawDimensions && {
      _rawDimensions: {
        ...original._rawDimensions,
        d1: currentWidth,
      },
    }),
    // Offset position for clones
    x: (original.x || 0) + duplicateOffset.x,
    y: (original.y || 0) + duplicateOffset.y,
  };

  return {
    clonedItem: clone,
    newId,
    offset: duplicateOffset,
  };
}

// ============= UTILITY FUNCTIONS =============

/**
 * Tạo tên mới cho item được duplicate (thêm "_copy" hoặc số thứ tự)
 */
export function generateDuplicateName(
  originalName: string,
  existingNames: string[] = []
): string {
  const baseName = originalName.replace(/_copy\d*$/, '');
  let newName = `${baseName}_copy`;

  // Nếu tên đã tồn tại, thêm số thứ tự
  if (existingNames.includes(newName)) {
    let counter = 1;
    while (existingNames.includes(`${baseName}_copy${counter}`)) {
      counter++;
    }
    newName = `${baseName}_copy${counter}`;
  }

  return newName;
}

/**
 * Kiểm tra xem item có phải là bản duplicate không (dựa trên ID hoặc tên)
 */
export function isDuplicateItem(item: any): boolean {
  if (!item) return false;

  const id = item.id || item.identifier || '';
  const name = item.name || '';

  return (
    id.includes('-copy-') || name.endsWith('_copy') || /_copy\d+$/.test(name)
  );
}

// ============= UNIFIED DUPLICATE FUNCTION =============

/**
 * Element types that can be duplicated
 */
export type DuplicateElementType =
  | 'room'
  | 'opening'
  | 'door'
  | 'window'
  | 'stair'
  | 'bim'
  | 'pillar'
  | 'wall'
  | 'equipment';

/**
 * Unified duplicate function - Duplicate bất kỳ element nào (Room, Stair, Door, BIM, Pillar, Wall, etc.)
 * Hàm này tự động xác định loại element và sử dụng logic duplicate phù hợp
 *
 * @param original - Element gốc cần duplicate
 * @param elementType - Loại element (room, stair, door, bim, pillar, wall, opening, equipment)
 * @param options - Options cho duplicate (offset, doorGroup cho door từ FurnitureRenderer, etc.)
 * @returns DuplicateResult với clonedItem, newId, và offset
 */
export function duplicateElement(
  original: any,
  elementType: DuplicateElementType,
  options?: {
    offset?: DuplicateOffset;
    doorGroup?: Konva.Group; // Cho door từ FurnitureRenderer
    newName?: string; // Cho room
    offsetVector?: THREE.Vector3; // Cho room
  }
): DuplicateResult<any> {
  if (!original) {
    throw new Error('Cannot duplicate: original element is required');
  }

  const offset = options?.offset || getDefaultOffset();

  switch (elementType) {
    case 'room':
      // Room cần xử lý đặc biệt với offsetVector
      const roomOffset =
        options?.offsetVector ||
        new THREE.Vector3(offset.x, offset.y, offset.z || 0);
      const roomData = duplicateRoomData(
        original,
        roomOffset,
        options?.newName
      );
      return {
        clonedItem: roomData,
        newId: generateDuplicateId(original.id),
        offset: { x: roomOffset.x, y: roomOffset.y, z: roomOffset.z },
      };

    case 'door':
      // Door từ FurnitureRenderer cần doorGroup để lấy width/height từ Konva
      if (options?.doorGroup) {
        return duplicateFittingFromFurniture(
          original,
          options.doorGroup,
          offset
        );
      }
      // Door từ OpeningRenderer
      return duplicateOpening(original, offset);

    case 'opening':
    case 'window':
      return duplicateOpening(original, offset);

    case 'stair':
      return duplicateStair(original, offset);

    case 'bim':
    case 'pillar':
    case 'wall':
    case 'equipment':
      return duplicateEquipment(original, offset);

    default:
      // Fallback: sử dụng duplicateEquipment cho các loại không xác định
      console.warn(
        `Unknown element type: ${elementType}, using default duplicate logic`
      );
      return duplicateEquipment(original, offset);
  }
}

/**
 * Helper để emit event sau khi duplicate (để thêm vào FloorPlan model)
 * Sử dụng trong các renderer để đảm bảo duplicate được lưu vào model
 */
export interface DuplicateEventPayload {
  elementType: DuplicateElementType;
  originalId: string;
  newId: string;
  clonedElement: any;
}

/**
 * Tạo payload cho event duplicate
 */
export function createDuplicateEventPayload(
  elementType: DuplicateElementType,
  originalId: string,
  result: DuplicateResult<any>
): DuplicateEventPayload {
  return {
    elementType,
    originalId,
    newId: result.newId,
    clonedElement: result.clonedItem,
  };
}

// ============= EVENT HANDLERS SETUP =============

/**
 * Interface cho các callbacks được sử dụng trong event handlers
 */
export interface DuplicateHandlersConfig {
  // Callbacks để tìm và thao tác với items
  findItem: (id: string) => any | undefined;
  findItemByType?: (id: string, type: string) => any | undefined;
  addItem: (item: any) => void;
  drawAll: () => void;
  getKonvaGroup: () => Konva.Group;
  getKonvaItem?: (id: string) => Konva.Group | null; // Optional, nếu không có thì sẽ tìm trong group

  // Callbacks cho z-order change
  handleZOrderChange?: (id: string, action: 'front' | 'back') => void;

  // Callbacks đặc biệt
  drawSingleItem?: (item: any) => void; // Cho opening renderer
  emitDuplicateEvent?: (eventName: string, payload: any) => void; // Để emit events như 'stair-duplicated'
  elementType?: DuplicateElementType; // Loại element để emit event
  getFittingGroup?: (id: string) => Konva.Group | null; // Cho fitting duplicate từ FurnitureRenderer
  getDoorGroup?: (id: string) => Konva.Group | null; // @deprecated Use getFittingGroup instead
}

/**
 * Setup event handlers cho duplicate, bring-to-front, và send-to-back
 * Gom tất cả các eventBus.on vào một chỗ để dễ quản lý
 *
 * @param eventBus - EventBus instance
 * @param prefix - Prefix cho event names (ví dụ: 'stair', 'equipment', 'opening')
 * @param config - Configuration object với các callbacks
 */
export function setupDuplicateAndZOrderHandlers(
  eventBus: any,
  prefix: 'stair' | 'equipment' | 'opening' | 'door',
  config: DuplicateHandlersConfig
): void {
  const {
    findItem,
    findItemByType,
    addItem,
    drawAll,
    getKonvaGroup,
    handleZOrderChange,
    drawSingleItem,
    emitDuplicateEvent,
    elementType,
    getFittingGroup,
    getDoorGroup, // @deprecated
    getKonvaItem,
  } = config;

  // Use getFittingGroup if available, fallback to getDoorGroup for backward compatibility
  const getFittingGroupWithFallback = getFittingGroup || getDoorGroup;

  // ============= BRING TO FRONT =============
  eventBus.on(
    `${prefix}-bring-to-front`,
    (payload: { [key: string]: string }) => {
      const id =
        payload[`${prefix}Id`] ||
        payload.openingId ||
        payload.equipmentId ||
        payload.doorId;
      if (!id) return;

      if (handleZOrderChange) {
        handleZOrderChange(id, 'front');
      } else {
        // Default z-order change logic
        const group = getKonvaItem
          ? getKonvaItem(id)
          : (getKonvaGroup().findOne(`#${id}`) as Konva.Group);
        if (!group) return;
        group.moveToTop();
        group.getLayer()?.batchDraw();
        flashHighlight(group, '#22c55e');
      }
    }
  );

  // ============= SEND TO BACK =============
  eventBus.on(
    `${prefix}-send-to-back`,
    (payload: { [key: string]: string }) => {
      const id =
        payload[`${prefix}Id`] ||
        payload.openingId ||
        payload.equipmentId ||
        payload.doorId;
      if (!id) return;

      if (handleZOrderChange) {
        handleZOrderChange(id, 'back');
      } else {
        // Default z-order change logic
        const group = getKonvaItem
          ? getKonvaItem(id)
          : (getKonvaGroup().findOne(`#${id}`) as Konva.Group);
        if (!group) return;
        group.moveToBottom();
        group.getLayer()?.batchDraw();
        flashHighlight(group, '#f59e0b');
      }
    }
  );

  // ============= DUPLICATE =============
  eventBus.on(
    `${prefix}-duplicate`,
    (payload: {
      [key: string]: string | undefined;
      equipmentType?: string;
    }) => {
      const id =
        payload[`${prefix}Id`] ||
        payload.openingId ||
        payload.equipmentId ||
        payload.doorId;
      if (!id) return;

      // Tìm item gốc
      let original: any;
      if (findItemByType && payload.equipmentType) {
        original = findItemByType(id, payload.equipmentType);
      } else {
        original = findItem(id);
      }

      // Nếu không tìm thấy, không log warning vì có thể item ở renderer khác
      // (ví dụ: door có thể ở FurnitureRenderer hoặc OpeningRenderer)
      if (!original) {
        return;
      }

      console.log(`[${prefix}-duplicate]:`, id);

      // Xác định element type cho duplicate
      let elType: DuplicateElementType =
        elementType || (prefix as DuplicateElementType);
      if (payload.equipmentType) {
        elType = payload.equipmentType as DuplicateElementType;
      }

      // Xử lý đặc biệt cho door từ FurnitureRenderer
      let doorGroup: Konva.Group | undefined = undefined;
      if (prefix === 'opening' || prefix === 'door') {
        doorGroup = getFittingGroupWithFallback
          ? getFittingGroupWithFallback(id) || undefined
          : undefined;
      }

      // Duplicate item
      const result = duplicateElement(original, elType, { doorGroup });
      const clone = result.clonedItem;

      // Thêm vào data
      addItem(clone);
      console.log(`[${prefix}] duplicated item created:`, clone);

      // Vẽ lại (tùy theo loại renderer)
      if (drawSingleItem) {
        // OpeningRenderer - vẽ từng item
        drawSingleItem(clone);
        getKonvaGroup().getLayer()?.batchDraw();

        // Flash highlight
        setTimeout(() => {
          const newGroup = getKonvaGroup().findOne(
            `#${clone.id || clone.identifier}`
          ) as Konva.Group;
          if (newGroup) flashHighlight(newGroup, '#3b82f6');
        }, 50);
      } else {
        // FurnitureRenderer - vẽ tất cả
        drawAll();

        // Flash highlight sau khi render
        setTimeout(() => {
          const newGroup = getKonvaGroup().findOne(
            `#${clone.identifier || clone.id}`
          ) as Konva.Group;
          if (newGroup) flashHighlight(newGroup, '#3b82f6');
        }, 100);
      }

      // Emit event để thêm vào FloorPlan model (nếu cần)
      if (emitDuplicateEvent) {
        const eventName = `${prefix}-duplicated`;
        const eventPayload = {
          [`${prefix}Id`]: result.newId,
          [`cloned${prefix.charAt(0).toUpperCase() + prefix.slice(1)}`]: clone,
          ...(payload.equipmentType && {
            equipmentType: payload.equipmentType,
          }),
        };
        emitDuplicateEvent(eventName, eventPayload);
      }
    }
  );
}

/**
 * Helper để tạo z-order change handler (bring to front / send to back)
 */
export function createZOrderHandler(
  getKonvaGroup: () => Konva.Group,
  highlightName?: string
): (id: string, action: 'front' | 'back') => void {
  return (id: string, action: 'front' | 'back') => {
    const group = getKonvaGroup().findOne(`#${id}`) as Konva.Group;
    if (!group) return;

    if (action === 'front') {
      group.moveToTop();
    } else {
      group.moveToBottom();
    }

    group.getLayer()?.batchDraw();

    const highlightColor = action === 'front' ? '#22c55e' : '#f59e0b';
    flashHighlight(group, highlightColor);
  };
}
