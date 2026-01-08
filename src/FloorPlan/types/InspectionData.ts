/**
 * InspectionData.ts
 * Type definitions for Inspection data from data-inspection.json
 */

/**
 * Annotation data structure when type is "icon"
 */
export interface InspectionIconAnnotation {
  type: 'icon';
  id: string; // Unique identifier (e.g., "10022-1767859999625")
  x: number; // X coordinate in meters
  y: number; // Y coordinate in meters
  iconPath: string; // URL to the icon SVG
  width: number; // Width in meters
  height: number; // Height in meters
  iconId: number; // Icon master ID (e.g., 10022)
  createdAt: number; // Timestamp
  surveyLocation: string | null;
  masterID: number;
  resultIds: number[] | null;
  questionIds: number[];
  askingIds: number[];
  treeId: number;
  valueAnswer: string;
}

/**
 * Result checklist item from inspection data
 */
export interface InspectionResultChecklistItem {
  id: number;
  inspection_id: number;
  inspection_checklist_id: number;
  inspection_checklist_item_id: number;
  inspection_template_id: number;
  asking_id: number;
  name: string;
  description: string | null;
  result: string;
  ext_result: string | null;
  result_type: string;
  display_type: string;
  status: number;
  location_id: string;
  location_type: string;
  location_code: string;
  user_id: number | null;
  annotation: string | null; // JSON string of InspectionIconAnnotation
  inspection_drawing2d_id: number | null;
  inspection_icon_id: number | null;
  options: string | null;
  uploaded_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Room data from inspection
 */
export interface InspectionRoom {
  id: number;
  room_type_master_id: number;
  type: string;
  project_location_id: number;
  project_id: number;
  is_manual: number;
  name: string;
  room_note: string | null;
  area: number | null;
}

/**
 * Main inspection data structure
 */
export interface InspectionData {
  id: number;
  user_id: number;
  project_id: number;
  inspection_id: number;
  location_id: number;
  location_code: string;
  session_token: string;
  chart_result_img_path: string | null;
  status: string;
  weather: string | null;
  joined_at: string;
  result_checklist: InspectionResultChecklistItem[];
  rooms: InspectionRoom[];
}

/**
 * API response wrapper
 */
export interface InspectionApiResponse {
  success: boolean;
  message: string;
  data: InspectionData;
}

/**
 * Parsed inspection icon data for rendering
 */
export interface ParsedInspectionIcon {
  id: string;
  checklistItemId: number;
  x: number;
  y: number;
  width: number;
  height: number;
  iconPath: string;
  iconId: number;
  result: string;
  name: string;
  valueAnswer: string;
}

/**
 * Parse annotation string to InspectionIconAnnotation
 */
export function parseAnnotation(
  annotationStr: string | null
): InspectionIconAnnotation | null {
  if (!annotationStr || annotationStr === '{}' || annotationStr === 'null') {
    return null;
  }

  try {
    const parsed = JSON.parse(annotationStr);
    if (parsed.type === 'icon') {
      return parsed as InspectionIconAnnotation;
    }
    return null;
  } catch (e) {
    console.warn('[InspectionData] Failed to parse annotation:', e);
    return null;
  }
}

/**
 * Extract all icon annotations from inspection data
 * Only returns items where annotation.type === 'icon'
 */
export function extractIconAnnotations(
  data: InspectionData
): ParsedInspectionIcon[] {
  const icons: ParsedInspectionIcon[] = [];

  for (const item of data.result_checklist) {
    const annotation = parseAnnotation(item.annotation);
    if (annotation && annotation.type === 'icon') {
      icons.push({
        id: annotation.id,
        checklistItemId: item.id,
        x: annotation.x,
        y: annotation.y,
        width: annotation.width,
        height: annotation.height,
        iconPath: annotation.iconPath,
        iconId: annotation.iconId,
        result: item.result,
        name: item.name,
        valueAnswer: annotation.valueAnswer,
      });
    }
  }

  return icons;
}
