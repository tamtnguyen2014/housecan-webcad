/**
 * InspectionIconLayer.ts
 *
 * A dedicated layer for rendering inspection icons on the Konva Stage.
 * This layer is designed to be easily integrated into the existing FloorPlanViewer
 * without affecting the current source code.
 *
 * Features:
 * - Loads icons from inspection data (data-inspection.json format)
 * - Only renders items where annotation.type === 'icon'
 * - Uses similar rendering approach as FacilityHandler
 * - Display only (no interaction yet)
 */

import Konva from 'konva';
import {
  InspectionData,
  InspectionApiResponse,
  ParsedInspectionIcon,
  extractIconAnnotations,
} from '../../types/InspectionData';

/**
 * Configuration for InspectionIconLayer
 */
export interface InspectionIconLayerConfig {
  /** The parent Konva.Group to add icons to (typically floorPlanGroup) */
  parentGroup: Konva.Group;
  /** Scale factor (default: 100 for meters to pixels) */
  scale?: number;
  /** Whether icons should be visible initially */
  visible?: boolean;
  /** Default icon size if not specified in data (in meters) */
  defaultIconSize?: number;
  /** Z-index for the inspection icon group */
  zIndex?: number;
}

/**
 * InspectionIconLayer
 *
 * A layer class to manage and render inspection icons on Konva Stage.
 * Designed to work alongside existing FloorPlanViewer functionality.
 */
export class InspectionIconLayer {
  private parentGroup: Konva.Group;
  private inspectionGroup: Konva.Group;
  private scale: number;
  private icons: ParsedInspectionIcon[] = [];
  private iconNodes: Map<string, Konva.Group> = new Map();
  private isVisible: boolean;
  private defaultIconSize: number;

  /**
   * Create a new InspectionIconLayer
   * @param config Configuration options
   */
  constructor(config: InspectionIconLayerConfig) {
    this.parentGroup = config.parentGroup;
    this.scale = config.scale ?? 100; // Default: 1 meter = 100 pixels
    this.isVisible = config.visible ?? true;
    this.defaultIconSize = config.defaultIconSize ?? 0.5; // 0.5 meters default

    // Create dedicated group for inspection icons
    // Đảo trục Y để phù hợp với hệ tọa độ floor plan
    this.inspectionGroup = new Konva.Group({
      name: 'inspectionIconGroup',
      visible: this.isVisible,
      listening: false, // Display only, no interaction
    });

    // Add to parent group
    this.parentGroup.add(this.inspectionGroup);

    // Move to front if zIndex specified
    if (config.zIndex !== undefined) {
      this.inspectionGroup.zIndex(config.zIndex);
    } else {
      // Default: move to top
      this.inspectionGroup.moveToTop();
    }

    console.log('[InspectionIconLayer] Initialized');
  }

  /**
   * Load inspection data from API response or data object
   * @param data InspectionApiResponse or InspectionData
   */
  public loadData(data: InspectionApiResponse | InspectionData): void {
    // Handle both API response wrapper and raw data
    const inspectionData =
      'data' in data && 'success' in data
        ? (data as InspectionApiResponse).data
        : (data as InspectionData);

    // Extract only icon annotations
    this.icons = extractIconAnnotations(inspectionData);

    console.log(
      `[InspectionIconLayer] Loaded ${this.icons.length} inspection icons`
    );
  }

  /**
   * Load inspection data from a JSON file URL
   * @param url URL to the data-inspection.json file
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
      console.error(
        '[InspectionIconLayer] Failed to load data from URL:',
        error
      );
      throw error;
    }
  }

  /**
   * Render all loaded inspection icons
   */
  public render(): void {
    // Clear existing icons
    this.clear();

    if (this.icons.length === 0) {
      console.warn('[InspectionIconLayer] No icons to render');
      return;
    }

    console.log(`[InspectionIconLayer] Rendering ${this.icons.length} icons`);

    // Render each icon
    for (const icon of this.icons) {
      this.renderIcon(icon);
    }

    // Batch draw
    const layer = this.inspectionGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Render a single inspection icon
   * @param icon Parsed inspection icon data
   */
  private renderIcon(icon: ParsedInspectionIcon): void {
    // Calculate scaled position
    // Note: Y không cần đảo ở đây vì đã đảo ở inspectionGroup
    const scaledX = (icon.x * 100) / this.scale;
    const scaledY = (icon.y * 100) / this.scale; // Không đảo Y vì parent đã đảo

    // Calculate width - chỉ lấy từ icon.width
    const width = (icon.width || this.defaultIconSize) * 100; // Convert to pixels

    // Create icon group
    // scaleY: -1 / this.scale để đảo ngược lại (vì parent đã đảo -1)
    // Kết quả: -1 * (-1 / this.scale) = 1 / this.scale (icon đúng hướng)
    const iconGroup = new Konva.Group({
      x: scaledX,
      y: scaledY,
      scaleX: 1 / this.scale,
      scaleY: -1 / this.scale, // Đảo ngược lại để icon vẫn đúng hướng
      name: `inspection-icon-${icon.id}`,
      id: icon.id,
      listening: false,
    });

    // Add to inspection group first (so it has a layer for batchDraw)
    this.inspectionGroup.add(iconGroup);

    // Load and render the icon image (height sẽ được tính tự động từ aspect ratio)
    this.loadIconImage(iconGroup, icon, width);

    // Store reference
    this.iconNodes.set(icon.id, iconGroup);
  }

  /**
   * Load icon image and add to group
   * Height sẽ được tính tự động từ aspect ratio của image gốc
   */
  private loadIconImage(
    group: Konva.Group,
    icon: ParsedInspectionIcon,
    width: number
  ): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      // Tính height tự động theo tỉ lệ vốn có của icon
      const aspectRatio = img.naturalHeight / img.naturalWidth;
      const height = width * aspectRatio;

      const imageNode = new Konva.Image({
        image: img,
        x: -width / 2,
        y: -height / 2,
        width: width,
        height: height,
        name: 'inspection-icon-image',
        listening: false,
      });

      group.add(imageNode);

      // Add optional label with result value
      // if (icon.valueAnswer) {
      //   const label = new Konva.Text({
      //     x: -width / 2,
      //     y: height / 2 + 5,
      //     width: width,
      //     text: icon.valueAnswer,
      //     fontSize: 14,
      //     fontFamily: 'Arial',
      //     fill: '#333',
      //     align: 'center',
      //     listening: false,
      //   });
      //   group.add(label);
      // }

      // Batch draw
      const layer = group.getLayer();
      if (layer) {
        layer.batchDraw();
      }

      console.log(`[InspectionIconLayer] Icon loaded: ${icon.id}`);
    };

    img.onerror = (error) => {
      console.warn(
        `[InspectionIconLayer] Failed to load icon image: ${icon.iconPath}`,
        error
      );

      // Add placeholder on error (sử dụng width và default aspect ratio 1:1)
      const placeholder = new Konva.Rect({
        x: -width / 2,
        y: -width / 2,
        width: width,
        height: width, // Default square nếu không load được image
        stroke: '#dc2626',
        strokeWidth: 2,
        fill: '#fee2e2',
        opacity: 0.5,
        listening: false,
      });
      group.add(placeholder);

      const layer = group.getLayer();
      if (layer) {
        layer.batchDraw();
      }
    };
    console.log('iconiconiconicon: ', icon);
    img.src = `/Icon/ALL_ICON/${icon.iconId}.svg`;
  }

  /**
   * Clear all rendered icons
   */
  public clear(): void {
    this.inspectionGroup.destroyChildren();
    this.iconNodes.clear();
    console.log('[InspectionIconLayer] Cleared all icons');
  }

  /**
   * Show the inspection icon layer
   */
  public show(): void {
    this.isVisible = true;
    this.inspectionGroup.visible(true);
    const layer = this.inspectionGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Hide the inspection icon layer
   */
  public hide(): void {
    this.isVisible = false;
    this.inspectionGroup.visible(false);
    const layer = this.inspectionGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Toggle visibility of the entire layer or a specific icon by iconId
   * @param iconId Optional - if provided, toggle only the icon with this iconId (number type)
   */
  public toggle(iconId?: number): void {
    if (iconId !== undefined) {
      this.toggleByIconId(iconId);
    } else {
      if (this.isVisible) {
        this.hide();
      } else {
        this.show();
      }
    }
  }

  /**
   * Toggle visibility of icons by iconId
   * @param iconId The iconId to toggle (multiple icons may share the same iconId)
   */
  public toggleByIconId(iconId: number): void {
    const iconNodes = this.getIconNodesByIconId(iconId);
    if (iconNodes.length === 0) {
      console.warn(`[InspectionIconLayer] No icons found with iconId: ${iconId}`);
      return;
    }

    // Toggle based on first icon's current visibility
    const currentVisibility = iconNodes[0].visible();
    iconNodes.forEach(node => {
      node.visible(!currentVisibility);
    });

    const layer = this.inspectionGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }

    console.log(`[InspectionIconLayer] Toggled ${iconNodes.length} icon(s) with iconId: ${iconId} to ${!currentVisibility}`);
  }

  /**
   * Show icons by iconId
   * @param iconId The iconId to show
   */
  public showByIconId(iconId: number): void {
    const iconNodes = this.getIconNodesByIconId(iconId);
    if (iconNodes.length === 0) {
      console.warn(`[InspectionIconLayer] No icons found with iconId: ${iconId}`);
      return;
    }

    iconNodes.forEach(node => {
      node.visible(true);
    });

    const layer = this.inspectionGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }

    console.log(`[InspectionIconLayer] Showed ${iconNodes.length} icon(s) with iconId: ${iconId}`);
  }

  /**
   * Hide icons by iconId
   * @param iconId The iconId to hide
   */
  public hideByIconId(iconId: number): void {
    const iconNodes = this.getIconNodesByIconId(iconId);
    if (iconNodes.length === 0) {
      console.warn(`[InspectionIconLayer] No icons found with iconId: ${iconId}`);
      return;
    }

    iconNodes.forEach(node => {
      node.visible(false);
    });

    const layer = this.inspectionGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }

    console.log(`[InspectionIconLayer] Hid ${iconNodes.length} icon(s) with iconId: ${iconId}`);
  }

  /**
   * Get visibility state of icons by iconId
   * @param iconId The iconId to check
   * @returns true if visible, false if hidden, undefined if not found
   */
  public getIconVisibilityByIconId(iconId: number): boolean | undefined {
    const iconNodes = this.getIconNodesByIconId(iconId);
    if (iconNodes.length === 0) {
      return undefined;
    }
    return iconNodes[0].visible();
  }

  /**
   * Get all Konva.Group nodes that match a given iconId
   * @param iconId The iconId to search for
   */
  private getIconNodesByIconId(iconId: number): Konva.Group[] {
    const matchingNodes: Konva.Group[] = [];
    
    // Find icons with matching iconId from the loaded icons data
    const matchingIcons = this.icons.filter(icon => icon.iconId === iconId);
    
    for (const icon of matchingIcons) {
      const node = this.iconNodes.get(icon.id);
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
   * Get loaded icons count
   */
  public getIconCount(): number {
    return this.icons.length;
  }

  /**
   * Get all loaded icons
   */
  public getIcons(): ParsedInspectionIcon[] {
    return [...this.icons];
  }

  /**
   * Get the Konva group for this layer
   */
  public getGroup(): Konva.Group {
    return this.inspectionGroup;
  }

  /**
   * Destroy the layer and clean up resources
   */
  public destroy(): void {
    this.clear();
    this.inspectionGroup.destroy();
    this.iconNodes.clear();
    this.icons = [];
    console.log('[InspectionIconLayer] Destroyed');
  }
}
