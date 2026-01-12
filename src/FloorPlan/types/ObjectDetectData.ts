/**
 * ObjectDetectData.ts
 * Type definitions for Object Detection data from couting.json
 */

/**
 * Annotation data structure for object detection
 */
export interface ObjectDetectAnnotation {
  label: string; // e.g., "air-conditioner", "light", "smoke-detection"
  element_id: number; // Element master ID (e.g., 10107)
  x: number; // X coordinate in meters
  y: number; // Y coordinate in meters
  z: number; // Z coordinate in meters (height)
}

/**
 * Raw object detection item from couting.json
 */
export interface ObjectDetectItem {
  id: number;
  client_id: number;
  project_id: number;
  location_id: number;
  element_master: number;
  project_room_id: number;
  annotation: ObjectDetectAnnotation;
  created_at: string;
  created_by: string | null;
}

/**
 * Parsed object detection data for rendering
 */
export interface ParsedObjectDetect {
  id: string; // Unique string identifier
  rawId: number; // Original numeric ID
  label: string; // Label from annotation (e.g., "light", "air-conditioner")
  elementId: number; // Element master ID
  x: number; // X coordinate in meters
  y: number; // Y coordinate in meters (for 2D floor plan, we use z as y)
  z: number; // Original Z coordinate (height)
  roomId: number; // project_room_id
  locationId: number;
}

/**
 * Icon mapping for object detection labels
 * Maps label names to SVG icon filenames
 */
export const OBJECT_DETECT_ICON_MAP: Record<string, string> = {
  'air-conditioner': 'air-conditioner.svg',
  light: 'light.svg',
  'smoke-detection': 'smoke-detection.svg',
  'fire-extinguisher': 'fire-extinguisher.svg',
  outlet: 'outlet.svg',
  switch: 'switch.svg',
  sensor: 'sensor.svg',
};

/**
 * Default icon for unknown labels
 */
export const DEFAULT_OBJECT_DETECT_ICON = 'default-marker.svg';

/**
 * Parse raw object detection data to rendering format
 * Converts from API format to internal rendering format
 * For 2D floor plan: uses x and z coordinates (z becomes y in 2D)
 */
export function parseObjectDetectData(
  items: ObjectDetectItem[]
): ParsedObjectDetect[] {
  const parsed: ParsedObjectDetect[] = [];

  for (const item of items) {
    if (!item.annotation) {
      console.warn(
        `[ObjectDetectData] Skipping item ${item.id} - no annotation`
      );
      continue;
    }

    parsed.push({
      id: `object-detect-${item.id}`,
      rawId: item.id,
      label: item.annotation.label,
      elementId: item.annotation.element_id,
      x: item.annotation.x,
      // For 2D floor plan, use z as the y coordinate
      // (x, z) in 3D space maps to (x, y) in 2D floor plan
      y: item.annotation.z,
      z: item.annotation.y, // Original height (y in 3D space)
      roomId: item.project_room_id,
      locationId: item.location_id,
    });
  }

  return parsed;
}

/**
 * Get icon filename for a label
 */
export function getObjectDetectIconPath(
  label: string,
  basePath: string = '/icons/object-detect/'
): string {
  const iconFile =
    OBJECT_DETECT_ICON_MAP[label.toLowerCase()] || DEFAULT_OBJECT_DETECT_ICON;
  return `${basePath}${iconFile}`;
}

/**
 * Group parsed objects by label
 */
export function groupObjectsByLabel(
  objects: ParsedObjectDetect[]
): Map<string, ParsedObjectDetect[]> {
  const groups = new Map<string, ParsedObjectDetect[]>();

  for (const obj of objects) {
    const label = obj.label.toLowerCase();
    if (!groups.has(label)) {
      groups.set(label, []);
    }
    groups.get(label)!.push(obj);
  }

  return groups;
}

/**
 * Group parsed objects by room ID
 */
export function groupObjectsByRoom(
  objects: ParsedObjectDetect[]
): Map<number, ParsedObjectDetect[]> {
  const groups = new Map<number, ParsedObjectDetect[]>();

  for (const obj of objects) {
    if (!groups.has(obj.roomId)) {
      groups.set(obj.roomId, []);
    }
    groups.get(obj.roomId)!.push(obj);
  }

  return groups;
}
