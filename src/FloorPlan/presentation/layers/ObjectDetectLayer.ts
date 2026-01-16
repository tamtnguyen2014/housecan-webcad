/**
 * ObjectDetectLayer.ts
 *
 * A dedicated layer for rendering object detection icons on the Konva Stage.
 * This layer is designed to be easily integrated into the existing FloorPlanViewer
 * without affecting the current source code.
 *
 * Features:
 * - Loads icons from object detection data (couting.json format)
 * - Uses similar rendering approach as InspectionIconLayer
 * - Display only (no interaction yet)
 * - Supports grouping by label or room
 */

import Konva from 'konva';
import {
  ObjectDetectItem,
  ParsedObjectDetect,
  parseObjectDetectData,
  groupObjectsByLabel,
} from '../../types/ObjectDetectData';

/**
 * Floor plan data item interface (matching DATA_JSON_FORMAT.json structure)
 * Used for extracting rotation from floor plan data
 */
export interface FloorPlanDataItem {
  id?: number;
  annotation?: {
    item_type?: string; // 'room', 'floor', 'wall', 'door', 'window', etc.
    transform?: number[]; // 4x4 matrix as 16-element array
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Menu item interface (matching all-menu-items.json structure)
 * Used for getting width and height for icons
 */
export interface MenuItem {
  id: number;
  key: string;
  category: string;
  name_en: string;
  name_ja: string;
  file_url: string;
  width: number;
  height: number;
  attributes?: {
    spec_master_id?: number | null;
    [key: string]: unknown;
  };
}

/**
 * Configuration for ObjectDetectLayer
 */
export interface ObjectDetectLayerConfig {
  /** The parent Konva.Group to add icons to (typically floorPlanGroup) */
  parentGroup: Konva.Group;
  /** Scale factor (default: 100 for meters to pixels) */
  scale?: number;
  /** Whether icons should be visible initially */
  visible?: boolean;
  /** Default icon size if not specified (in meters) */
  defaultIconSize?: number;
  /** Z-index for the object detect icon group */
  zIndex?: number;
  /** Base path for icon SVG files */
  iconBasePath?: string;
  /** URL to all-menu-items.json file for getting icon dimensions */
  menuItemsUrl?: string;
}

/**
 * ObjectDetectLayer
 *
 * A layer class to manage and render object detection icons on Konva Stage.
 * Designed to work alongside existing FloorPlanViewer functionality.
 */
export class ObjectDetectLayer {
  private parentGroup: Konva.Group;
  private objectGroup: Konva.Group;
  private scale: number;
  private objects: ParsedObjectDetect[] = [];
  private objectNodes: Map<string, Konva.Group> = new Map();
  private isVisible: boolean;
  private defaultIconSize: number;
  private iconBasePath: string;
  private menuItemsUrl: string;
  private menuItemsCache: Map<number, MenuItem> = new Map();
  private menuItemsLoaded: boolean = false;

  /**
   * Create a new ObjectDetectLayer
   * @param config Configuration options
   */
  constructor(config: ObjectDetectLayerConfig) {
    this.parentGroup = config.parentGroup;
    this.scale = config.scale ?? 100; // Default: 1 meter = 100 pixels
    this.isVisible = config.visible ?? true;
    this.defaultIconSize = config.defaultIconSize ?? 0.5; // 0.5 meters default
    this.iconBasePath = config.iconBasePath ?? '/icons/object-detect/';
    this.menuItemsUrl =
      config.menuItemsUrl ?? '/assets/webcad/menu/all-menu-items.json';

    // Create dedicated group for object detection icons
    this.objectGroup = new Konva.Group({
      name: 'objectDetectGroup',
      visible: this.isVisible,
      listening: false, // Display only, no interaction
      scaleX: -1,
    });

    // Add to parent group
    this.parentGroup.add(this.objectGroup);

    // Move to front if zIndex specified
    if (config.zIndex !== undefined) {
      this.objectGroup.zIndex(config.zIndex);
    } else {
      // Default: move to top
      this.objectGroup.moveToTop();
    }

    // Load menu items for icon dimensions
    this.loadMenuItems().catch((error) => {
      console.warn(
        '[ObjectDetectLayer] Failed to load menu items, will use default sizes:',
        error
      );
    });

    console.log('[ObjectDetectLayer] Initialized');
  }

  /**
   * Floor plan data item interface (matching DATA_JSON_FORMAT.json structure)
   */
  private static globalRotation: number | null = null;

  /**
   * Apply rotation from floor plan data
   * Extracts rotation from the first room's transform matrix and applies it to the layer
   * Similar to how RoomEntity uses globalCorrectionMatrix
   *
   * @param floorPlanData Array of floor plan items (same format as loadData in FloorPlanViewer)
   */
  public applyFloorPlanRotation(floorPlanData: FloorPlanDataItem[]): void {
    if (!floorPlanData || floorPlanData.length === 0) {
      console.warn(
        '[ObjectDetectLayer] No floor plan data provided for rotation'
      );
      return;
    }
    // Find first room item to get transform
    const rootItem = floorPlanData.find(
      (item) => item.annotation?.item_type === 'root_item'
    );
    const roomItem = floorPlanData.find(
      (item) => item.annotation?.item_type === 'room'
    );

    if (!roomItem || !roomItem.annotation?.transform) {
      console.warn('[ObjectDetectLayer] No room found in floor plan data');
      return;
    }

    const transform = roomItem.annotation.transform;

    // Only set global rotation once (like RoomEntity.globalCorrectionMatrix)
    if (ObjectDetectLayer.globalRotation === null) {
      // Extract rotation from transform matrix using same formula as MathUtils.getRotationFromMatrix
      // matrix[0] = m00, matrix[4] = m10
      const m00 = transform[0];
      const m10 = transform[4];
      const rad = Math.atan2(m10, m00);
      const rotateCase_1 = rad * (180 / Math.PI);
      let rotateCase_2 = null;
      if (rootItem) {
        rotateCase_2 = rootItem?.annotation?.global_rotation_deg;
      }
      if (rotateCase_2) {
        ObjectDetectLayer.globalRotation = -Number(rotateCase_2);
      } else {
        ObjectDetectLayer.globalRotation = Number(rotateCase_1);
      }

      console.log(
        '[ObjectDetectLayer] Global rotation set from first room:',
        ObjectDetectLayer.globalRotation.toFixed(2),
        'degrees'
      );
    }

    // Apply rotation to object group
    // The rotation is applied to the group so all objects inside will be rotated
    if (ObjectDetectLayer.globalRotation !== null) {
      this.objectGroup.rotation(ObjectDetectLayer.globalRotation);

      // Batch draw to update
      const layer = this.objectGroup.getLayer();
      if (layer) {
        layer.batchDraw();
      }

      console.log(
        '[ObjectDetectLayer] Applied rotation:',
        ObjectDetectLayer.globalRotation.toFixed(2),
        'degrees'
      );
    }
  }

  /**
   * Reset global rotation (call when switching floors or reloading data)
   */
  public static resetGlobalRotation(): void {
    ObjectDetectLayer.globalRotation = null;
    console.log('[ObjectDetectLayer] Global rotation reset');
  }

  /**
   * Get current global rotation value
   */
  public static getGlobalRotation(): number | null {
    return ObjectDetectLayer.globalRotation;
  }

  /**
   * Load menu items from JSON file to get icon dimensions
   */
  private async loadMenuItems(): Promise<void> {
    if (this.menuItemsLoaded) {
      return;
    }

    try {
      const response = await fetch(this.menuItemsUrl);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data: MenuItem[] = await response.json();

      // Cache menu items by id (elementId)
      data.forEach((item) => {
        this.menuItemsCache.set(item.id, item);
      });

      this.menuItemsLoaded = true;
      console.log(
        `[ObjectDetectLayer] Loaded ${this.menuItemsCache.size} menu items`
      );
    } catch (error) {
      console.error(
        '[ObjectDetectLayer] Failed to load menu items from URL:',
        error
      );
      throw error;
    }
  }

  /**
   * Get menu item by elementId
   * @param elementId The element ID to look up
   * @returns MenuItem if found, null otherwise
   */
  private getMenuItem(elementId: number): MenuItem | null {
    return this.menuItemsCache.get(elementId) || null;
  }

  /**
   * Load object detection data from array
   * @param data Array of ObjectDetectItem
   */
  public loadData(data: ObjectDetectItem[]): void {
    this.objects = parseObjectDetectData(data);

    console.log(
      `[ObjectDetectLayer] Loaded ${this.objects.length} object detection items`
    );

    // Log grouped by label for debugging
    const groups = groupObjectsByLabel(this.objects);
    groups.forEach((items, label) => {
      console.log(`[ObjectDetectLayer]   - ${label}: ${items.length} items`);
    });
  }

  /**
   * Load object detection data from a JSON file URL
   * @param url URL to the couting.json file
   */
  public async loadDataFromUrl(url: string): Promise<void> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      this.loadData(data);
    } catch (error) {
      console.error('[ObjectDetectLayer] Failed to load data from URL:', error);
      throw error;
    }
  }

  /**
   * Render all loaded object detection icons
   */
  public async render(): Promise<void> {
    // Ensure menu items are loaded before rendering
    if (!this.menuItemsLoaded) {
      try {
        await this.loadMenuItems();
      } catch (error) {
        console.warn(
          '[ObjectDetectLayer] Menu items not loaded, using default sizes'
        );
      }
    }

    // Clear existing objects
    this.clear();

    if (this.objects.length === 0) {
      console.warn('[ObjectDetectLayer] No objects to render');
      return;
    }

    console.log(`[ObjectDetectLayer] Rendering ${this.objects.length} objects`);

    // Render each object
    for (const obj of this.objects) {
      this.renderObject(obj);
    }

    // Batch draw
    const layer = this.objectGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Render a single object detection icon
   * @param obj Parsed object detection data
   */
  private renderObject(obj: ParsedObjectDetect): void {
    // Calculate scaled position
    const scaledX = (obj.x * 100) / this.scale;
    const scaledY = (obj.y * 100) / this.scale;

    // Get width and height from menu items, fallback to default
    const menuItem = this.getMenuItem(obj.elementId);
    let width: number;
    let height: number;

    if (menuItem) {
      // Use width and height from menu item (convert to pixels based on scale)
      // Menu items have width/height in some unit, we'll use them directly as pixels
      width = menuItem.width;
      height = menuItem.height;
    } else {
      // Fallback to default size
      width = this.defaultIconSize * 100; // Convert to pixels
      height = width; // Square by default
      console.warn(
        `[ObjectDetectLayer] Menu item not found for elementId ${obj.elementId}, using default size`
      );
    }

    // Create object group
    const objectNode = new Konva.Group({
      x: scaledX,
      y: scaledY,
      scaleX: 1 / this.scale,
      scaleY: -1 / this.scale, // Flip to match coordinate system
      name: `object-detect-${obj.rawId}`,
      id: obj.id,
      listening: false,
    });
    objectNode.rotation(ObjectDetectLayer.globalRotation);

    // Add to object group first
    this.objectGroup.add(objectNode);

    // Load and render the icon image
    this.loadObjectIcon(objectNode, obj, width, height);

    // Store reference
    this.objectNodes.set(obj.id, objectNode);
  }

  /**
   * Load object icon image and add to group
   */
  private loadObjectIcon(
    group: Konva.Group,
    obj: ParsedObjectDetect,
    width: number,
    height: number
  ): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      // Use provided width and height from menu items
      // If height not provided, calculate from aspect ratio
      let finalWidth = width;
      let finalHeight = height;

      if (!height || height === 0) {
        // Fallback: calculate height based on aspect ratio
        const aspectRatio = img.naturalHeight / img.naturalWidth;
        finalHeight = width * aspectRatio;
      }

      const imageNode = new Konva.Image({
        image: img,
        x: -finalWidth / 2,
        y: -finalHeight / 2,
        width: finalWidth,
        height: finalHeight,
        name: 'object-detect-icon-image',
        listening: false,
      });

      group.add(imageNode);

      // Batch draw
      const layer = group.getLayer();
      if (layer) {
        layer.batchDraw();
      }

      console.log(
        `[ObjectDetectLayer] Icon loaded: ${obj.id} (${obj.label}) - ${finalWidth}x${finalHeight}`
      );
    };

    img.onerror = (error) => {
      console.warn(
        `[ObjectDetectLayer] Failed to load icon for ${obj.label} (element_id: ${obj.elementId}):`,
        error
      );

      // Add placeholder on error
      const placeholder = this.createPlaceholder(obj, width);
      group.add(placeholder);

      const layer = group.getLayer();
      if (layer) {
        layer.batchDraw();
      }
    };

    // Use element_id for icon path (same pattern as InspectionIconLayer)
    const iconPath = `/Icon/ALL_ICON/${obj.elementId}.svg`;
    console.log(`[ObjectDetectLayer] Loading icon: ${iconPath}`);
    img.src = iconPath;
  }

  /**
   * Create a placeholder for failed icon loads
   */
  private createPlaceholder(
    obj: ParsedObjectDetect,
    width: number
  ): Konva.Group {
    const placeholderGroup = new Konva.Group({
      name: 'object-detect-placeholder',
    });

    // Circle background
    const circle = new Konva.Circle({
      x: 0,
      y: 0,
      radius: width / 2,
      stroke: this.getLabelColor(obj.label),
      strokeWidth: 3,
      fill: this.getLabelColor(obj.label) + '33', // 20% opacity
      listening: false,
    });

    // Label text (shortened)
    const labelText = new Konva.Text({
      x: -width / 2,
      y: -8,
      width: width,
      text: this.shortenLabel(obj.label),
      fontSize: 12,
      fontFamily: 'Arial',
      fill: '#333',
      align: 'center',
      listening: false,
    });

    placeholderGroup.add(circle);
    placeholderGroup.add(labelText);

    return placeholderGroup;
  }

  /**
   * Get color for a label type
   */
  private getLabelColor(label: string): string {
    const colorMap: Record<string, string> = {
      'air-conditioner': '#3b82f6', // Blue
      light: '#eab308', // Yellow
      'smoke-detection': '#ef4444', // Red
      'fire-extinguisher': '#f97316', // Orange
      outlet: '#22c55e', // Green
      switch: '#8b5cf6', // Purple
      sensor: '#06b6d4', // Cyan
    };

    return colorMap[label.toLowerCase()] || '#6b7280'; // Gray default
  }

  /**
   * Shorten label for placeholder display
   */
  private shortenLabel(label: string): string {
    const shortMap: Record<string, string> = {
      'air-conditioner': 'AC',
      light: 'L',
      'smoke-detection': 'SD',
      'fire-extinguisher': 'FE',
      outlet: 'O',
      switch: 'SW',
      sensor: 'SN',
    };

    return shortMap[label.toLowerCase()] || label.substring(0, 2).toUpperCase();
  }

  /**
   * Clear all rendered objects
   */
  public clear(): void {
    this.objectGroup.destroyChildren();
    this.objectNodes.clear();
    console.log('[ObjectDetectLayer] Cleared all objects');
  }

  /**
   * Show the object detection layer
   */
  public show(): void {
    this.isVisible = true;
    this.objectGroup.visible(true);
    const layer = this.objectGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Hide the object detection layer
   */
  public hide(): void {
    this.isVisible = false;
    this.objectGroup.visible(false);
    const layer = this.objectGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Toggle visibility of the entire layer or objects by label
   * @param label Optional - if provided, toggle only objects with this label
   */
  public toggle(label?: string): void {
    if (label !== undefined) {
      this.toggleByLabel(label);
    } else {
      if (this.isVisible) {
        this.hide();
      } else {
        this.show();
      }
    }
  }

  /**
   * Toggle visibility of objects by label
   * @param label The label to toggle (e.g., "light", "air-conditioner")
   */
  public toggleByLabel(label: string): void {
    const objectNodes = this.getObjectNodesByLabel(label);
    if (objectNodes.length === 0) {
      console.warn(`[ObjectDetectLayer] No objects found with label: ${label}`);
      return;
    }

    // Toggle based on first object's current visibility
    const currentVisibility = objectNodes[0].visible();
    objectNodes.forEach((node) => {
      node.visible(!currentVisibility);
    });

    const layer = this.objectGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }

    console.log(
      `[ObjectDetectLayer] Toggled ${objectNodes.length} object(s) with label: ${label} to ${!currentVisibility}`
    );
  }

  /**
   * Show objects by label
   * @param label The label to show
   */
  public showByLabel(label: string): void {
    const objectNodes = this.getObjectNodesByLabel(label);
    if (objectNodes.length === 0) {
      console.warn(`[ObjectDetectLayer] No objects found with label: ${label}`);
      return;
    }

    objectNodes.forEach((node) => {
      node.visible(true);
    });

    const layer = this.objectGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }

    console.log(
      `[ObjectDetectLayer] Showed ${objectNodes.length} object(s) with label: ${label}`
    );
  }

  /**
   * Hide objects by label
   * @param label The label to hide
   */
  public hideByLabel(label: string): void {
    const objectNodes = this.getObjectNodesByLabel(label);
    if (objectNodes.length === 0) {
      console.warn(`[ObjectDetectLayer] No objects found with label: ${label}`);
      return;
    }

    objectNodes.forEach((node) => {
      node.visible(false);
    });

    const layer = this.objectGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }

    console.log(
      `[ObjectDetectLayer] Hid ${objectNodes.length} object(s) with label: ${label}`
    );
  }

  /**
   * Toggle visibility of objects by room ID
   * @param roomId The room ID to toggle
   */
  public toggleByRoom(roomId: number): void {
    const objectNodes = this.getObjectNodesByRoom(roomId);
    if (objectNodes.length === 0) {
      console.warn(`[ObjectDetectLayer] No objects found in room: ${roomId}`);
      return;
    }

    const currentVisibility = objectNodes[0].visible();
    objectNodes.forEach((node) => {
      node.visible(!currentVisibility);
    });

    const layer = this.objectGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }

    console.log(
      `[ObjectDetectLayer] Toggled ${objectNodes.length} object(s) in room: ${roomId} to ${!currentVisibility}`
    );
  }

  /**
   * Get visibility state of objects by label
   * @param label The label to check
   * @returns true if visible, false if hidden, undefined if not found
   */
  public getVisibilityByLabel(label: string): boolean | undefined {
    const objectNodes = this.getObjectNodesByLabel(label);
    if (objectNodes.length === 0) {
      return undefined;
    }
    return objectNodes[0].visible();
  }

  /**
   * Get all Konva.Group nodes that match a given label
   * @param label The label to search for
   */
  private getObjectNodesByLabel(label: string): Konva.Group[] {
    const matchingNodes: Konva.Group[] = [];
    const lowerLabel = label.toLowerCase();

    // Find objects with matching label
    const matchingObjects = this.objects.filter(
      (obj) => obj.label.toLowerCase() === lowerLabel
    );

    for (const obj of matchingObjects) {
      const node = this.objectNodes.get(obj.id);
      if (node) {
        matchingNodes.push(node);
      }
    }

    return matchingNodes;
  }

  /**
   * Get all Konva.Group nodes that match a given room ID
   * @param roomId The room ID to search for
   */
  private getObjectNodesByRoom(roomId: number): Konva.Group[] {
    const matchingNodes: Konva.Group[] = [];

    // Find objects with matching room ID
    const matchingObjects = this.objects.filter((obj) => obj.roomId === roomId);

    for (const obj of matchingObjects) {
      const node = this.objectNodes.get(obj.id);
      if (node) {
        matchingNodes.push(node);
      }
    }

    return matchingNodes;
  }

  /**
   * Get visibility state of the entire layer
   */
  public getVisibility(): boolean {
    return this.isVisible;
  }

  /**
   * Get loaded objects count
   */
  public getObjectCount(): number {
    return this.objects.length;
  }

  /**
   * Get count by label
   */
  public getCountByLabel(label: string): number {
    return this.objects.filter(
      (obj) => obj.label.toLowerCase() === label.toLowerCase()
    ).length;
  }

  /**
   * Get all unique labels
   */
  public getLabels(): string[] {
    const labels = new Set<string>();
    this.objects.forEach((obj) => labels.add(obj.label));
    return Array.from(labels);
  }

  /**
   * Get all loaded objects
   */
  public getObjects(): ParsedObjectDetect[] {
    return [...this.objects];
  }

  /**
   * Get the Konva group for this layer
   */
  public getGroup(): Konva.Group {
    return this.objectGroup;
  }

  /**
   * Destroy the layer and clean up resources
   */
  public destroy(): void {
    this.clear();
    this.objectGroup.destroy();
    this.objectNodes.clear();
    this.objects = [];
    this.menuItemsCache.clear();
    this.menuItemsLoaded = false;
    console.log('[ObjectDetectLayer] Destroyed');
  }
}
