import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { EventBus } from '../../core/EventBus';
import { createGroup } from '../drawing/DrawingHelper';
import {
  duplicateElement,
  flashHighlight,
  setupDuplicateAndZOrderHandlers,
  createZOrderHandler,
} from '../helpers/Duplicate_Front_Back';
import * as THREE from 'three';
// Add 09/11/2025
import { FloorPlan } from '../../domain/models/FloorPlan';
import { DoorRenderer } from './DoorRenderer';
import { RotationHelper } from '../helpers/RotationHelper';
import { findContainingRoomForPosition } from '../helpers/FurnitureContainmentHelper';
import { Category } from '../../../Services';
import { FurnitureData } from '../../types/Data';
import { MetaData } from '../../types/Data';
import { ArchitecturalElement } from '../../domain/models/ArchitecturalElement';

export class FurnitureRenderer {
  private konvaGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;
  private furniture: FurnitureData[] = []; // All furniture including stairs, bims, pillars
  private defaultImagePath: string | null = null;
  private readonly defaultDoorImagePath: string =
    '/Icon/Fitting_SVG/10042_fitting_group.svg';
  private transformer: Konva.Transformer | null = null;
  private selectedId: string | null = null;
  // Note: Using single selectedId (not Set) because furniture doesn't need multi-select yet
  // OpeningRenderer uses Set for multi-select support
  // Add 09/11/2025
  private rotationTrackCenter: { x: number; y: number } | null = null;
  private rotateStartAngle: number = 0;
  private floorPlan: FloorPlan | null = null;
  private snapThreshold: number = 10;
  private rotationHelper: RotationHelper;
  private containmentState: Map<string, string | null> = new Map();
  private containmentTypes: Set<string> = new Set([
    'door',
    'stair',
    'pillar',
    'wall',
    'beam',
    'bim',
  ]);
  // End of Add 09/11/2025

  constructor(
    group: Konva.Group,
    eventBus: EventBus,
    scale: number,
    imagePath?: string,
    floorPlan?: FloorPlan | null,
    snapThreshold?: number
  ) {
    this.konvaGroup = group;
    this.eventBus = eventBus;
    this.scale = scale;
    this.defaultImagePath = imagePath || null;

    // Lưu reference đến FurnitureRenderer instance vào konvaGroup để có thể truy cập từ image click handler
    (this.konvaGroup as any).furnitureRenderer = this;

    // Listen for stair image loaded event to update transformer if stair is selected
    this.setupStairImageLoadListener();

    // [REFACTOR] Sử dụng helper function để setup tất cả event handlers cho duplicate, bring-to-front, send-to-back
    // Add 09/11/2025
    this.floorPlan = floorPlan || null;
    this.snapThreshold = snapThreshold ?? 10;
    this.rotationHelper = new RotationHelper({
      konvaGroup: this.konvaGroup,
      eventBus: this.eventBus,
      getScale: () => this.scale,
      getFurniture: () => this.furniture,
    });
    // End of Add 09/11/2025
    // Setup handlers cho stair
    setupDuplicateAndZOrderHandlers(this.eventBus, 'stair', {
      findItem: (id) =>
        this.furniture.find((s) => s.id === id || s.identifier === id),
      addItem: (item) => this.furniture.push(item),
      drawAll: () => this.drawAll(),
      getKonvaGroup: () => this.konvaGroup,
      handleZOrderChange: this._handleStairZOrderChange.bind(this),
      emitDuplicateEvent: (eventName, payload) =>
        this.eventBus.emit(eventName, payload),
      elementType: 'stair',
    });

    // Setup handlers cho equipment (BIM/Pillar/Wall)
    setupDuplicateAndZOrderHandlers(this.eventBus, 'equipment', {
      findItem: (id) =>
        this.furniture.find((item) => item.id === id || item.identifier === id),
      findItemByType: (id, type) =>
        this.furniture.find(
          (item) =>
            (item.id === id || item.identifier === id) && item.type === type
        ),
      addItem: (item) => this.furniture.push(item),
      drawAll: () => this.drawAll(),
      getKonvaGroup: () => this.konvaGroup,
      handleZOrderChange: this._handleEquipmentZOrderChange.bind(this),
      emitDuplicateEvent: (eventName, payload) =>
        this.eventBus.emit(eventName, payload),
    });

    // Setup handlers cho door (render qua FurnitureRenderer)
    setupDuplicateAndZOrderHandlers(this.eventBus, 'opening', {
      findItem: (id) => {
        const item = this.furniture.find(
          (d) => (d.id === id || d.identifier === id) && d.type === 'door'
        );
        return item;
      },
      addItem: (item) => this.furniture.push(item),
      drawAll: () => this.drawAll(),
      getKonvaGroup: () => this.konvaGroup,
      handleZOrderChange: this._handleDoorZOrderChange.bind(this),
      getDoorGroup: (id) => this.konvaGroup.findOne(`#${id}`) as Konva.Group,
      elementType: 'door',
      emitDuplicateEvent: (eventName, payload) =>
        this.eventBus.emit(eventName, payload),
    });
  }

  private setupStairImageLoadListener(): void {
    const layer = this.konvaGroup.getLayer();
    if (!layer) return;

    const stage = layer.getStage();
    if (!stage || !stage.content) return;

    // Listen for custom event when stair image loads
    const handleStairImageLoaded = (e: Event) => {
      const customEvent = e as CustomEvent;
      const { identifier } = customEvent.detail;

      // If this stair is currently selected, update transformer to correct size
      if (this.selectedId === identifier) {
        // Small delay to ensure group is updated
        setTimeout(() => {
          this.updateTransformer(this.selectedId);
        }, 10);
      }
    };

    stage.content.addEventListener(
      'stair-image-loaded',
      handleStairImageLoaded
    );
  }

  /**
   * Update all furniture data (stairs, bims, pillars)
   */
  updateFurniture(furniture: FurnitureData[]): void {
    this.furniture = furniture;
  }
  /**
   * Draw all furniture (stairs, bims, pillars)
   */
  drawAll(): void {
    this.destroyTransformer();
    this.containmentState.clear();

    // Xóa tất cả rotation control cũ (furniture giờ dùng transformer để rotate)
    this.rotationHelper.clearAllRotationControls();

    // Clear existing furniture - xóa tất cả các group furniture để tránh nhân đôi
    const existingBims = this.konvaGroup.find('.bim-group');
    const existingPillars = this.konvaGroup.find('.pillar-group');
    const existingStairs = this.konvaGroup.find('.stair-group');
    const existingWalls = this.konvaGroup.find('.wall-group');
    const existingVentilationEquipment = this.konvaGroup.find(
      '.ventilation-equipment-group'
    );
    const existingEquipment = this.konvaGroup.find('.equipment-group');
    const existingElectrical = this.konvaGroup.find('.electrical-group');
    const existingObject = this.konvaGroup.find('.object-group');
    const existingShape = this.konvaGroup.find('.shape-group');
    // Door groups have name like "door_western_single_hinged-group", so find all groups with name containing "door" and ending with "-group"
    const existingDoors = this.konvaGroup.find((node: Konva.Node) => {
      const name = node.name();
      return name && name.includes('fitting') && name.endsWith('-group');
    });
    existingBims.forEach((node: Konva.Node) => node.destroy());
    existingPillars.forEach((node: Konva.Node) => node.destroy());
    existingStairs.forEach((node: Konva.Node) => node.destroy());
    existingWalls.forEach((node: Konva.Node) => node.destroy());
    existingVentilationEquipment.forEach((node: Konva.Node) => node.destroy());
    existingEquipment.forEach((node: Konva.Node) => node.destroy());
    existingElectrical.forEach((node: Konva.Node) => node.destroy());
    existingObject.forEach((node: Konva.Node) => node.destroy());
    existingShape.forEach((node: Konva.Node) => node.destroy());
    existingDoors.forEach((node: Konva.Node) => node.destroy());

    // Draw all furniture (stairs, bims, pillars, walls, doors)
    this.furniture.forEach((item) => {
      // Use unified function for all furniture types
      this.drawFurnitureItem(item);
    });
    // console.log('[DRAWALL] konvaGroup:', this.konvaGroup);

    // Recreate transformer if furniture was selected before redraw
    if (this.selectedId) {
      const selectedGroup = this.konvaGroup.findOne(
        `#${this.selectedId}`
      ) as Konva.Group;
      const isStair = selectedGroup?.name() === 'stair-group';

      if (isStair) {
        // For stairs: delay transformer recreation to allow image to load first
        // Check if image has already loaded (no temp rect)
        const hasTempRect = selectedGroup?.findOne('.stair-rect-temp');
        if (hasTempRect) {
          // Image not loaded yet, wait for it to load (will be handled by event listener)
          // Also set a timeout as fallback
          const currentSelectedId = this.selectedId;
          setTimeout(() => {
            if (this.selectedId === currentSelectedId) {
              // Still selected
              this.updateTransformer(this.selectedId);
            }
          }, 200);
        } else {
          // Image already loaded, recreate transformer immediately
          this.updateTransformer(this.selectedId);
        }
      } else {
        // For other furniture: recreate transformer immediately
        this.updateTransformer(this.selectedId);
      }
    }

    // Batch draw
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Draw a single furniture item (stair, bim, pillar, wall)
   * Determines which group to create based on furnitureData.type
   */
  private drawFurnitureItem(furnitureData: FurnitureData): void {
    console.log('furnitureData in drawFurnitureItem', furnitureData);
    const itemIdentifier = furnitureData.identifier;
    const itemId = furnitureData.id;
    const itemType = furnitureData.type;

    // Xóa group cũ nếu có để tránh nhân đôi khi vẽ lại
    const furnitureId = itemIdentifier || itemId;
    if (furnitureId) {
      const existingGroup = this.konvaGroup.findOne(
        `#${furnitureId}`
      ) as Konva.Group;
      if (existingGroup) {
        console.log(
          '[DRAW FURNITURE] Removing existing group before redraw:',
          furnitureId
        );
        existingGroup.destroy();
      }
    }
    // Add 09/11/2025
    const transform = (furnitureData.transform ?? []) as number[];
    let rotationDeg = 0;

    // Ưu tiên tính từ transform matrix (source of truth) vì nó luôn sync với rotation thực tế
    if (transform.length === 16) {
      const rotationRad = Math.atan2(transform[8], transform[10]);
      rotationDeg = (rotationRad * 180) / Math.PI;
    } else if (transform instanceof THREE.Matrix4) {
      const elements = transform.elements;
      const rotationRad = Math.atan2(elements[8], elements[10]);
      rotationDeg = (rotationRad * 180) / Math.PI;
    } else if (
      furnitureData.rotate !== undefined &&
      furnitureData.rotate !== null
    ) {
      // Fallback: sử dụng rotate từ furnitureData nếu transform không có
      rotationDeg = furnitureData.rotate;
    }
    // End Add 09/11/2025
    // Create group based on type
    let group: Konva.Group;
    const imagePath = (furnitureData as any).imagePath || this.defaultImagePath;
    // Map "opening" category to FITTING (door) or WINDOW based on type
    const originalCategory = furnitureData.category as string | Category;
    let category: Category;
    if (originalCategory === 'opening' || originalCategory === 'door') {
      // Check if it's a window based on type field
      const itemType = (furnitureData as any).type || furnitureData.type;
      category = itemType === 'window' ? Category.WINDOW : Category.FITTING;
    } else {
      category = originalCategory as Category;
    }
    // Pass width and height from data so resize persists after drawAll()
    console.log('[DRAW FURNITURE] furnitureData:', {
      identifier: furnitureData.identifier,
      id: furnitureData.id,
      type: furnitureData.type,
      category: furnitureData.category,
      width: furnitureData.width,
      height: furnitureData.height,
      hasWidth:
        furnitureData.width !== undefined && furnitureData.width !== null,
      hasHeight:
        furnitureData.height !== undefined && furnitureData.height !== null,
    });
    group = createGroup({
      id: furnitureData.id || '',
      category: category,
      x: furnitureData.x || 0,
      y: furnitureData.y || 0,
      imagePath,
      scale: this.scale,
      identifier: furnitureData.identifier,
      width: furnitureData.width ?? 0, // Use width from data (0 will use image dimensions as fallback)
      height: furnitureData.height ?? 0, // Use height from data (0 will use image dimensions as fallback)
      rotate: furnitureData.rotate ?? 0, // Góc quay ban đầu, mặc định = 0
    });
    console.log('[DRAW FURNITURE] createGroup called with width/height:', {
      width: furnitureData.width ?? 0,
      height: furnitureData.height ?? 0,
    });
    console.log('group in drawFurnitureItem', group);
    if (!rotationDeg) {
      rotationDeg = 0;
    }
    // Use mapped category for switch statement
    switch (category) {
      case Category.FITTING:
        this.applyRotation(group, rotationDeg, 'door');
        break;
      case Category.WINDOW:
        this.applyRotation(group, rotationDeg, 'door'); // Windows also use door rotation logic
        break;
      case Category.STAIR:
        this.applyRotation(group, rotationDeg, 'stair');
        break;
      case Category.STRUCTURE:
        // Wall rotation - walls are typically horizontal by default
        this.applyRotation(group, rotationDeg, 'wall');
        break;
      case Category.VENTILATION_EQUIPMENT:
        // Apply rotation for ventilation equipment (similar to stair)
        this.applyRotation(group, rotationDeg, 'ventilation_equipment');
        break;
      case Category.EQUIPMENT:
        // Apply rotation for equipment (similar to stair)
        this.applyRotation(group, rotationDeg, 'equipment');
        break;
      case Category.ELECTRICAL:
        // Apply rotation for electrical (similar to stair)
        this.applyRotation(group, rotationDeg, 'electrical');
        break;
      case Category.OBJECT:
        // Apply rotation for object (similar to stair)
        this.applyRotation(group, rotationDeg, 'object');
        break;
      case Category.SHAPE:
        // Apply rotation for shape (similar to stair)
        this.applyRotation(group, rotationDeg, 'shape');
        break;
      // case furnitureData.id?.toString().startsWith(Category.bim):
      //   this.applyRotation(group, rotationDeg, 'bim');
      //   break;
      // case furnitureData.id?.toString().startsWith(Category.pillar):
      //   this.applyRotation(group, rotationDeg, 'pillar');
      //   break;
      default:
        // Only warn if it's not a known category (not opening/door which we already mapped)
        const originalCategoryStr = String(furnitureData.category);
        if (
          originalCategoryStr !== 'opening' &&
          originalCategoryStr !== 'door'
        ) {
          console.warn(
            `Unknown furniture type: category=${furnitureData.category}, id=${furnitureData.id}`
          );
        }
        // Don't return, continue to add group
        break;
    }

    // Set common attributes - same as room (no dragDistance, use Konva default ~3px)
    // Sử dụng identifier làm id của group để updateTransformer có thể tìm thấy
    // identifier là unique ID (ví dụ: 10083_1764403091128_2wv077ii0), còn id là id từ menu (ví dụ: 10083)
    const groupId = itemIdentifier || itemId;
    group.setAttrs({
      id: groupId, // Sử dụng identifier thay vì id từ menu
      listening: true,
      draggable: true,
    });

    // Lưu furnitureData vào group để có thể truy cập từ image click handler
    (group as any).furnitureData = furnitureData;

    // Add event listeners to group - same pattern as OpeningRenderer
    group.on('click', (e: Konva.KonvaEventObject<MouseEvent>) =>
      this.handleClick(e, furnitureData)
    );
    group.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleDragStart(e, furnitureData)
    );
    group.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleDragMove(e, furnitureData)
    );
    group.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleDragEnd(e, furnitureData)
    );
    group.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) =>
      this.handleContextMenu(e, furnitureData)
    );

    this.konvaGroup.add(group);
    const stage = this.konvaGroup.getStage();
    console.log('[FURNITURE GROUP POSITION]', stage);
    if (stage) {
      stage.batchDraw();
    } else {
      this.konvaGroup.getLayer()?.batchDraw();
    }
    setTimeout(() => {
      this.detectFurnitureContainment(group, furnitureData);
    }, 0);
  }
  // Add 09/11/2025
  applyRotation(group: Konva.Group, rotationDeg: number, type: string): void {
    if (rotationDeg !== null && rotationDeg !== undefined) {
      if (type === 'door') {
        const rect = group.findOne('.opening-rect') as Konva.Rect | null;
        if (rect) {
          const centerX = rect.width() / 2;
          const centerY = rect.height() / 2;
          // group.offsetX(centerX);
          // group.offsetY(centerY);
        }
      } else if (type === 'stair') {
        const rect = group.findOne('.stair-rect-temp') as Konva.Rect | null;
        if (rect) {
          const centerX = rect.width() / 2;
          const centerY = rect.height() / 2;
          // group.offsetX(centerX);
          // group.offsetY(centerY);
        }
      } else if (
        type === 'ventilation_equipment' ||
        type === 'equipment' ||
        type === 'electrical' ||
        type === 'object' ||
        type === 'shape' ||
        type === 'wall'
      ) {
        // For these categories, apply rotation similar to stair
        // They use image-based rendering, so rotation can be applied directly to the group
        // No special rect handling needed
      }
      // Konva sử dụng góc quay theo chiều kim đồng hồ (clockwise)
      // Nếu góc quay từ model/transform là counter-clockwise, cần đảo dấu
      // Đảo dấu để phù hợp với Konva (positive = clockwise)
      group.rotation(-rotationDeg);
    }
  }
  // End of Add 09/11/2025
  /**
   * Get stair group
   */
  getGroup(): Konva.Group {
    return this.konvaGroup;
  }

  /**
   * Set image path for stairs
   */
  public setImagePath(path: string): void {
    this.defaultImagePath = path;
  }

  /**
   * Get image path
   */
  public getImagePath(): string | null {
    return this.defaultImagePath;
  }

  private updateTransformer(furnitureId: string | null): void {
    this.destroyTransformer();

    if (furnitureId) {
      this.selectedId = furnitureId;
      console.log('[TRANSFORMER] Looking for group with id:', furnitureId);
      const furnitureGroup = this.konvaGroup.findOne(
        `#${furnitureId}`
      ) as Konva.Group;

      if (furnitureGroup) {
        console.log(
          '[TRANSFORMER] Found group:',
          furnitureGroup.id(),
          furnitureGroup.name()
        );
        // Check if this is a door by checking the group name
        const groupName = furnitureGroup.name() || '';
        const isDoor =
          groupName.includes('door') && groupName.endsWith('-group');
        const isWall =
          groupName.includes('wall') && groupName.endsWith('-group');
        // Get furniture type from data
        const furnitureData = this.furniture.find(
          (f) => (f.identifier || f.id) === furnitureId
        );
        const furnitureType = furnitureData?.type;

        // Rotation is already applied in drawFurnitureItem via applyRotation method
        // applyRotation applies with negative sign, so group.rotation() should already match
        // No need to re-apply here

        // Configure transformer based on furniture type
        // For doors: only enable bottom-left and bottom-right anchors
        if (isDoor) {
          const rect = furnitureGroup.findOne('.opening-rect') as Konva.Rect;

          // Lưu initial rotation ban đầu
          (rect as any)._initialRotation = rect.rotation() || 0;

          const transformerConfig: any = {
            nodes: [rect],
            keepRatio: false,
            borderDash: [3, 3],
            rotateEnabled: true, // Bật rotation cho door
            centeredScaling: false,
            flipEnabled: false,
            enabledAnchors: ['middle-left', 'middle-right'],
          };
          this.transformer = new Konva.Transformer(transformerConfig);
          this.transformer.on('transform', () => {
            this.handleDoorResize(rect, furnitureId);
          });

          // Add transformend event to persist size changes and rotation for doors
          this.transformer.on('transformend', () => {
            this.handleDoorTransformEnd(rect, furnitureGroup, furnitureId);
          });

          // Clear rotation control cũ khi dùng transformer
          this.clearFurnitureRotationControl(furnitureId);

          this.konvaGroup.getLayer()?.add(this.transformer);
          this.konvaGroup.getLayer()?.batchDraw();
        } else {
          const transformerConfig: any = {
            nodes: [furnitureGroup],
            keepRatio: false,
            borderDash: [3, 3],
            rotateEnabled: true, // Bật rotation cho furniture
            centeredScaling: false,
          };

          // For walls: only enable middle-left and middle-right anchors (horizontal resize)
          if (isWall) {
            transformerConfig.enabledAnchors = ['middle-left', 'middle-right'];
          }

          // Lưu scale ban đầu và rotation ban đầu
          // Rotation cần lấy từ transform matrix (source of truth) thay vì từ Konva group
          const initialScaleX = furnitureGroup.scaleX();
          const initialScaleY = furnitureGroup.scaleY();

          // Get rotation from Konva group (it's already been applied by applyRotation method)
          // applyRotation applies with negative sign, so we use group rotation as-is
          const initialRotation = furnitureGroup.rotation();

          (furnitureGroup as any)._initialScaleX = initialScaleX;
          (furnitureGroup as any)._initialScaleY = initialScaleY;
          (furnitureGroup as any)._initialRotation = initialRotation;

          console.log('[TRANSFORMER] Saved initial scale and rotation:', {
            furnitureId,
            initialScaleX,
            initialScaleY,
            initialRotation,
          });

          this.transformer = new Konva.Transformer(transformerConfig);

          // Add transformend event to persist size changes and rotation for non-door furniture
          this.transformer.on('transformend', () => {
            this.handleFurnitureTransformEnd(
              furnitureGroup,
              furnitureId,
              furnitureType
            );
          });

          // Clear rotation control cũ khi dùng transformer
          this.clearFurnitureRotationControl(furnitureId);

          this.konvaGroup.getLayer()?.add(this.transformer);
          this.konvaGroup.getLayer()?.batchDraw();
          console.log(
            '[TRANSFORMER] Transformer created and attached successfully'
          );
        }
      } else {
        console.warn('[TRANSFORMER] Group not found with id:', furnitureId);
        // Debug: List all groups to see what ids exist
        const allGroups = this.konvaGroup.find('Group');
        console.log(
          '[TRANSFORMER] Available group ids:',
          allGroups.map((g: Konva.Node) => ({
            id: g.id(),
            name: g.name(),
          }))
        );
      }
    } else {
      this.selectedId = null;
    }
  }

  private destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }
  private handleDoorResize(rect: Konva.Rect, doorId: string): void {
    const doorInData = this.furniture.find(
      (f) => (f.identifier || f.id) === doorId
    );
    if (!doorInData) {
      return;
    }

    this.transformer?.resizeEnabled(false);
    const currentScaleX = rect.scaleX();
    if (currentScaleX < 0) {
      rect.scaleX(0.01);
      return;
    }

    const baseWidth = rect.width();
    const newWidth = baseWidth * Math.abs(currentScaleX);
    console.log('width after resize', newWidth, currentScaleX);
    const rectTransform = rect.getAbsoluteTransform();

    const konvaGroupInverseTransform = this.konvaGroup
      .getAbsoluteTransform()
      .copy()
      .invert();

    const relativeTransform =
      konvaGroupInverseTransform.multiply(rectTransform);

    const localMiddleLeft = { x: 0, y: rect.height() / 2 };
    const localMiddleRight = { x: rect.width(), y: rect.height() / 2 };

    const relativeMiddleLeft = relativeTransform.point(localMiddleLeft);
    const relativeMiddleRight = relativeTransform.point(localMiddleRight);

    console.log(
      'Position of middle-left anchor relative to this.konvaGroup:',
      relativeMiddleLeft
    );
    console.log(
      'Position of middle-right anchor relative to this.konvaGroup:',
      relativeMiddleRight
    );
    const rectX = rect.x();
    const rectRightEdgeX = rectX + newWidth;

    const arc = rect.getAttr('arcRef') as Konva.Arc;
    if (arc) {
      arc.outerRadius(newWidth);
      arc.x(rectRightEdgeX);
    }

    const arc1 = rect.getAttr('arcRef1') as Konva.Arc;
    if (arc1) {
      const arc2 = rect.getAttr('arcRef2') as Konva.Arc;
      const halfWidth = newWidth / 2;
      arc1.outerRadius(halfWidth);
      arc1.x(rectRightEdgeX);
      arc2.outerRadius(halfWidth);
      arc2.x(rectX);
    }
  }
  private _calculateNewPosition(
    isResizingFromRight: boolean,
    newWidthInGroupCoords: number,
    relativeMiddleLeft: { x: number; y: number },
    relativeMiddleRight: { x: number; y: number }
  ): { newX: number; newY: number } {
    // Calculate the direction vector from left to right anchor
    const directionVector = {
      x: relativeMiddleRight.x - relativeMiddleLeft.x,
      y: relativeMiddleRight.y - relativeMiddleLeft.y,
    };

    // Normalize the direction vector to get a unit vector
    const magnitude = Math.sqrt(
      directionVector.x ** 2 + directionVector.y ** 2
    );
    // Avoid division by zero if magnitude is zero
    const unitVector =
      magnitude > 1e-6
        ? { x: directionVector.x / magnitude, y: directionVector.y / magnitude }
        : { x: 1, y: 0 }; // Default to horizontal if anchors are at the same spot

    let newCenter: { x: number; y: number };

    if (isResizingFromRight) {
      // The left anchor is fixed. New center is half the new width away from the left anchor.
      newCenter = {
        x: relativeMiddleLeft.x + unitVector.x * (newWidthInGroupCoords / 2),
        y: relativeMiddleLeft.y + unitVector.y * (newWidthInGroupCoords / 2),
      };
    } else {
      // Resizing from left: The right anchor is fixed.
      // New center is half the new width away from the right anchor (in the opposite direction of the unit vector).
      newCenter = {
        x: relativeMiddleRight.x - unitVector.x * (newWidthInGroupCoords / 2),
        y: relativeMiddleRight.y - unitVector.y * (newWidthInGroupCoords / 2),
      };
    }

    return {
      newX: newCenter.x,
      newY: newCenter.y,
    };
  }
  /**
   * Xóa rotation control cũ cho furniture khi dùng transformer
   */
  private clearFurnitureRotationControl(furnitureId: string): void {
    if (this.rotationHelper) {
      // Xóa tất cả rotation controls (rotation helper chỉ có clearAllRotationControls)
      this.rotationHelper.clearAllRotationControls();
    }

    // Xóa rotation control cụ thể từ konvaGroup nếu có
    const rotationControlGroup = this.konvaGroup.findOne(
      `#rotation-control-${furnitureId}`
    ) as Konva.Group;
    if (rotationControlGroup) {
      rotationControlGroup.destroy();
    }

    // Tìm và xóa rotation control groups từ stage
    const stage = this.konvaGroup.getStage();
    if (stage) {
      stage.find('.rotation-control-group').forEach((control) => {
        const controlId = control.id();
        if (controlId && controlId === `rotation-control-${furnitureId}`) {
          control.destroy();
        }
      });
    }
  }

  /**
   * Handle door transform end - persist size changes and rotation
   */
  private handleDoorTransformEnd(
    rect: Konva.Rect,
    furnitureGroup: Konva.Group,
    doorId: string
  ): void {
    // Xử lý resize trước (giữ nguyên logic cũ)
    this.handleDoorResizeEnd(rect, doorId);

    // Xử lý rotation nếu có
    // Lưu initial rotation ban đầu khi transformer được tạo
    const initialRotation = (rect as any)._initialRotation || 0;
    const currentRotation = rect.rotation();
    const rotationDelta = currentRotation - initialRotation;

    if (Math.abs(rotationDelta) > 0.01) {
      this.handleFurnitureRotation(
        rect,
        furnitureGroup,
        doorId,
        rotationDelta,
        'door'
      );
    } else {
      // Reset rotation về 0 nếu không có rotation
      rect.rotation(0);
    }
  }

  private handleDoorResizeEnd(rect: Konva.Rect, doorId: string): void {
    const currentScaleX = rect.scaleX();

    if (currentScaleX <= 0) return;

    const doorInData = this.furniture.find(
      (f) => (f.identifier || f.id) === doorId
    );
    if (!doorInData) {
      return;
    }

    // Get which anchor is being used for resizing
    const activeAnchor = this.transformer?.getActiveAnchor();
    const isResizingFromRight = activeAnchor === 'middle-right';

    const baseWidth = rect.width();
    const newLocalWidth = baseWidth * currentScaleX;

    const door = this.furniture.find((f) => (f.identifier || f.id) === doorId);
    const rectTransform = rect.getAbsoluteTransform();

    const konvaGroupInverseTransform = this.konvaGroup
      .getAbsoluteTransform()
      .copy()
      .invert();

    const relativeTransform =
      konvaGroupInverseTransform.multiply(rectTransform);

    const localMiddleLeft = { x: 0, y: rect.height() / 2 };
    const localMiddleRight = { x: rect.width(), y: rect.height() / 2 };

    const relativeMiddleLeft = relativeTransform.point(localMiddleLeft);
    const relativeMiddleRight = relativeTransform.point(localMiddleRight);

    console.log(
      'Position of middle-left anchor relative to this.konvaGroup:',
      relativeMiddleLeft
    );
    console.log(
      'Position of middle-right anchor relative to this.konvaGroup:',
      relativeMiddleRight
    );
    if (door) {
      door.width = newLocalWidth / this.scale;
      if ((door as any)._rawDimensions) {
        (door as any)._rawDimensions.d1 = newLocalWidth;
      }
      if ((door as any).dimensions) {
        (door as any).dimensions[0] = newLocalWidth;
      }
      const { newX, newY } = this._calculateNewPosition(
        isResizingFromRight,
        door.width,
        relativeMiddleLeft,
        relativeMiddleRight
      );
      door.x = newX * 100;
      door.y = -newY * 100;
    }

    rect.width(newLocalWidth);
    rect.scaleX(1);
    rect.scaleY(1);

    const arc = rect.getAttr('arcRef') as Konva.Arc;
    if (arc) {
      arc.outerRadius(newLocalWidth);
      // Don't update arc.x() - transform event already positioned it correctly
    }

    const arc1 = rect.getAttr('arcRef1') as Konva.Arc;
    if (arc1) {
      const arc2 = rect.getAttr('arcRef2') as Konva.Arc;
      const halfWidth = newLocalWidth / 2;
      arc1.outerRadius(halfWidth);
      arc2.outerRadius(halfWidth);
      // Don't update arc positions - transform event already positioned them correctly
    }

    this.eventBus.emit('furniture-resized', {
      id: doorId,
      type: 'door',
      width: newLocalWidth / 100,
      data: door,
    });

    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Handle furniture rotation - update transform matrix and emit events
   */
  private handleFurnitureRotation(
    node: Konva.Node,
    group: Konva.Group,
    furnitureId: string,
    rotationDelta: number,
    furnitureType: string
  ): void {
    // Tìm furniture trong data
    const furnitureItem = this.furniture.find(
      (f) => (f.identifier || f.id) === furnitureId
    );

    if (!furnitureItem) {
      console.warn(
        '[FURNITURE ROTATION] Furniture not found in data:',
        furnitureId
      );
      return;
    }

    // Tìm furniture trong FloorPlan model để cập nhật transform
    if (this.floorPlan) {
      let modelElement: any = null;
      const roomId = (furnitureItem as any).roomId || null;

      if (
        furnitureType === 'door' ||
        furnitureType === 'window' ||
        furnitureType === 'opening'
      ) {
        // Tìm trong room hoặc standalone openings
        if (roomId) {
          const room = this.floorPlan.getRoomById(roomId);
          if (room) {
            modelElement =
              room.doors.find(
                (d) => d.id === furnitureId || d.identifier === furnitureId
              ) ||
              room.windows.find(
                (w) => w.id === furnitureId || w.identifier === furnitureId
              ) ||
              room.openings.find(
                (o) => o.id === furnitureId || o.identifier === furnitureId
              );
          }
        } else {
          modelElement = this.floorPlan.openings.find(
            (o) => o.id === furnitureId || o.identifier === furnitureId
          );
        }
      } else if (furnitureType === 'stair') {
        modelElement = this.floorPlan.stairs.find(
          (s) => s.id === furnitureId || s.identifier === furnitureId
        );
      } else if (furnitureType === 'bim') {
        modelElement = this.floorPlan.bims.find(
          (b) => b.id === furnitureId || b.identifier === furnitureId
        );
      } else if (furnitureType === 'pillar') {
        modelElement = this.floorPlan.pillars.find(
          (p) => p.id === furnitureId || p.identifier === furnitureId
        );
      } else if (furnitureType === 'wall') {
        modelElement = this.floorPlan.walls.find(
          (w) => w.id === furnitureId || w.identifier === furnitureId
        );
      }

      if (modelElement && modelElement.transform) {
        // Preserve position by decomposing and recomposing transform
        const transformMatrix =
          modelElement.transform instanceof THREE.Matrix4
            ? modelElement.transform
            : new THREE.Matrix4().fromArray(
                Array.isArray(modelElement.transform) ||
                  modelElement.transform instanceof Float32Array
                  ? Array.from(modelElement.transform as unknown as number[])
                  : modelElement.transform
              );

        // Decompose transform to preserve position and scale
        const position = new THREE.Vector3();
        const quaternion = new THREE.Quaternion();
        const scale = new THREE.Vector3();
        transformMatrix.decompose(position, quaternion, scale);

        // Get current rotation and add rotation delta
        const currentRotationRad = Math.atan2(
          transformMatrix.elements[8],
          transformMatrix.elements[10]
        );
        const newRotationRad =
          currentRotationRad + (rotationDelta * Math.PI) / 180;

        // Compose new transform with preserved position and scale, new rotation
        const newQuaternion = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), // Y axis (for 2D rotation)
          newRotationRad
        );

        const newTransform = new THREE.Matrix4();
        newTransform.compose(position, newQuaternion, scale);

        const finalTransformArray = newTransform.toArray();

        // Update transform matrix
        if (modelElement.transform instanceof THREE.Matrix4) {
          modelElement.transform.copy(newTransform);
        } else {
          modelElement.transform = finalTransformArray;
        }

        // Update furniture data
        furnitureItem.transform = finalTransformArray;
      }
    }

    // Reset rotation về 0 trong Konva vì đã áp dụng vào transform matrix
    node.rotation(0);

    // Cập nhật initial rotation cho lần sau
    (group as any)._initialRotation = 0;

    // Vẽ lại furniture item để cập nhật position và transform
    this.drawSingleFurnitureItem(furnitureItem, furnitureId);

    // Emit event để update UI
    this.eventBus.emit('furniture-rotated', {
      id: furnitureId,
      type: furnitureType,
      angle: rotationDelta,
      rotation: rotationDelta,
      currentRotation: 0, // Rotation đã được bake vào transform
      roomId: (furnitureItem as any).roomId || null,
    });

    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Draw a single furniture item by identifier (used to redraw after rotation)
   */
  private drawSingleFurnitureItem(
    furnitureItem: FurnitureData,
    furnitureId: string
  ): void {
    // Find and remove existing furniture group
    const existingGroup = this.konvaGroup.findOne(
      `#${furnitureId}`
    ) as Konva.Group;
    if (existingGroup) {
      existingGroup.destroy();
    }

    // Draw furniture item again with updated transform
    this.drawFurnitureItem(furnitureItem);

    // Update transformer if this furniture is selected
    if (this.selectedId === furnitureId) {
      this.updateTransformer(furnitureId);
    }
  }

  /**
   * Handle furniture transform end - persist size changes and rotation
   * For stairs, bims, pillars, walls
   */
  private handleFurnitureTransformEnd(
    group: Konva.Group,
    furnitureId: string,
    furnitureType?: string
  ): void {
    // Xử lý resize trước (giữ nguyên logic cũ)
    this.handleFurnitureResizeEnd(group, furnitureId, furnitureType);

    // Xử lý rotation nếu có
    const initialRotation = (group as any)._initialRotation || 0;
    const currentRotation = group.rotation();
    const rotationDelta = currentRotation - initialRotation;

    if (Math.abs(rotationDelta) > 0.01) {
      this.handleFurnitureRotation(
        group,
        group,
        furnitureId,
        rotationDelta,
        furnitureType || ''
      );
    }
  }

  /**
   * Handle non-door furniture resize end - persist size changes
   * For stairs, bims, pillars, walls
   */
  private handleFurnitureResizeEnd(
    group: Konva.Group,
    furnitureId: string,
    furnitureType?: string
  ): void {
    const scaleX = group.scaleX();
    const scaleY = group.scaleY();

    console.log('[FURNITURE RESIZE] Start', {
      furnitureId,
      furnitureType,
      scaleX,
      scaleY,
    });

    // Validate furniture still exists in data
    const furnitureInData = this.furniture.find(
      (f) => (f.identifier || f.id) === furnitureId
    );
    if (!furnitureInData) {
      console.log('[FURNITURE RESIZE] Not found in data');
      return;
    }

    // Update renderer's local data (this.furniture)
    const furnitureItem = this.furniture.find(
      (f) => (f.identifier || f.id) === furnitureId
    );

    if (!furnitureItem) {
      console.log('[FURNITURE RESIZE] Item not found');
      return;
    }

    // Lấy scale ban đầu từ group (đã lưu khi tạo transformer)
    // Transformer thay đổi scale của group trực tiếp, nên cần so sánh với scale ban đầu
    const initialScaleX = (group as any)._initialScaleX;
    const initialScaleY = (group as any)._initialScaleY;

    // Nếu không có scale ban đầu, sử dụng baseScale làm fallback
    const baseScaleX = Math.abs(1 / this.scale); // 0.01
    const baseScaleY = Math.abs(1 / this.scale); // 0.01

    const referenceScaleX =
      initialScaleX !== undefined ? Math.abs(initialScaleX) : baseScaleX;
    const referenceScaleY =
      initialScaleY !== undefined ? Math.abs(initialScaleY) : baseScaleY;

    // The transformer has applied additional scale on top of the group's initial scale
    // We need to extract just the transformer's scale contribution
    // transformerScale = currentScale / initialScale
    // Thêm validation để tránh chia cho 0
    const transformerScaleX =
      referenceScaleX > 0.0001 ? Math.abs(scaleX) / referenceScaleX : 1;
    const transformerScaleY =
      referenceScaleY > 0.0001 ? Math.abs(scaleY) / referenceScaleY : 1;

    console.log('[FURNITURE RESIZE] Scale calculation:', {
      scaleX,
      scaleY,
      initialScaleX,
      initialScaleY,
      referenceScaleX,
      referenceScaleY,
      baseScaleX,
      baseScaleY,
      transformerScaleX,
      transformerScaleY,
      scale: this.scale,
    });

    // Calculate new dimensions in LOCAL coordinate space and update shapes
    // The data is stored in local coordinates (same as shape dimensions)
    if (furnitureType === 'bim') {
      // For bim: update width and height
      const rect = group.findOne('.bim-rect') as Konva.Rect;
      const topLine = group.findOne('.bim-line-top') as Konva.Line;
      const bottomLine = group.findOne('.bim-line-bottom') as Konva.Line;

      if (rect) {
        // Get original dimensions in local coordinate space
        const originalLocalWidth = rect.width();
        const originalLocalHeight = rect.height();

        // Calculate new local dimensions (apply transformer scale only)
        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalHeight = originalLocalHeight * transformerScaleY;

        console.log('[BIM RESIZE]', {
          originalLocalWidth,
          originalLocalHeight,
          newLocalWidth,
          newLocalHeight,
          oldDataWidth: furnitureItem.width,
          oldDataHeight: furnitureItem.height,
        });

        // Update data (store in local coordinates)
        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalHeight;

        console.log('[BIM RESIZE] Updated data', {
          newDataWidth: furnitureItem.width,
          newDataHeight: furnitureItem.height,
        });

        // Update shapes in local coordinate space
        rect.width(newLocalWidth);
        rect.height(newLocalHeight);

        if (topLine && bottomLine) {
          const linePadding = newLocalHeight / 4;
          topLine.points([0, linePadding, newLocalWidth, linePadding]);
          bottomLine.points([
            0,
            newLocalHeight - linePadding,
            newLocalWidth,
            newLocalHeight - linePadding,
          ]);
        }
      }
    } else if (furnitureType === 'pillar') {
      // For pillar: update size (use average of scales for uniform scaling)
      const rect = group.findOne('.pillar-rect') as Konva.Rect;
      const horizontalLine = group.findOne(
        '.pillar-cross-horizontal'
      ) as Konva.Line;
      const verticalLine = group.findOne(
        '.pillar-cross-vertical'
      ) as Konva.Line;

      if (rect) {
        // Get original size in local coordinate space
        const originalLocalSize = rect.width();

        // Calculate average transformer scale
        const avgTransformerScale = (transformerScaleX + transformerScaleY) / 2;

        // Calculate new local size
        const newLocalSize = originalLocalSize * avgTransformerScale;

        // Update data (store in local coordinates)
        furnitureItem.size = newLocalSize;
        furnitureItem.width = newLocalSize;
        furnitureItem.height = newLocalSize;

        // Update shapes in local coordinate space
        rect.width(newLocalSize);
        rect.height(newLocalSize);

        // Update cross lines
        const centerX = newLocalSize / 2;
        const centerY = newLocalSize / 2;
        const crossLength = newLocalSize * 0.6;
        const crossThickness = newLocalSize * 0.1;

        if (horizontalLine) {
          horizontalLine.points([
            centerX - crossLength / 2,
            centerY - crossThickness / 2,
            centerX + crossLength / 2,
            centerY - crossThickness / 2,
            centerX + crossLength / 2,
            centerY + crossThickness / 2,
            centerX - crossLength / 2,
            centerY + crossThickness / 2,
          ]);
        }

        if (verticalLine) {
          verticalLine.points([
            centerX - crossThickness / 2,
            centerY - crossLength / 2,
            centerX + crossThickness / 2,
            centerY - crossLength / 2,
            centerX + crossThickness / 2,
            centerY + crossLength / 2,
            centerX - crossThickness / 2,
            centerY + crossLength / 2,
          ]);
        }
      }
    } else if (furnitureType === 'wall') {
      // For wall: update width (length) and thickness (stroke width)
      const wallLine = group.findOne('.room-wall') as Konva.Line;
      const startNode = group.findOne('.wall-node-start') as Konva.Circle;
      const endNode = group.findOne('.wall-node-end') as Konva.Circle;

      if (wallLine) {
        // Get original dimensions in local coordinate space
        const points = wallLine.points();
        const originalLocalWidth = points[2] - points[0]; // x2 - x1
        const originalLocalThickness = wallLine.strokeWidth() || 10;

        // Calculate new local dimensions
        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalThickness = originalLocalThickness * transformerScaleY;

        // Update data (store in local coordinates)
        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalThickness;

        // Update wall line in local coordinate space
        wallLine.points([0, 0, newLocalWidth, 0]);
        wallLine.strokeWidth(newLocalThickness);

        // Update end node position
        if (endNode) {
          endNode.x(newLocalWidth);
        }
      }
    } else if (furnitureType === 'stair') {
      // For stair: update image or text dimensions
      // Một số furniture có type='stair' nhưng được render như facility (ventilation_equipment)
      // Nên cần kiểm tra cả .stair-image và .facility-image
      const stairImage = group.findOne('.stair-image') as Konva.Image;
      const facilityImage = group.findOne('.facility-image') as Konva.Image;
      const imageToResize = stairImage || facilityImage; // Ưu tiên stair-image, fallback facility-image
      const stairText = group.findOne('.stair-text') as Konva.Text;
      const backgroundRect = group.findOne(
        '.stair-background-rect'
      ) as Konva.Rect;

      if (imageToResize) {
        // Get original dimensions from data, not from scaled image
        const imageWidth = imageToResize.width();
        const imageHeight = imageToResize.height();
        const imageScaleX = imageToResize.scaleX();
        const imageScaleY = imageToResize.scaleY();

        const originalImageWidth = imageWidth / Math.abs(imageScaleX || 1);
        const originalImageHeight = imageHeight / Math.abs(imageScaleY || 1);

        const originalLocalWidth =
          furnitureItem.width && furnitureItem.width > 0
            ? furnitureItem.width
            : originalImageWidth;
        const originalLocalHeight =
          furnitureItem.height && furnitureItem.height > 0
            ? furnitureItem.height
            : originalImageHeight;

        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalHeight = originalLocalHeight * transformerScaleY;

        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalHeight;

        imageToResize.scaleX(1);
        imageToResize.scaleY(1);
        imageToResize.width(newLocalWidth);
        imageToResize.height(newLocalHeight);

        if (facilityImage && !stairImage) {
          imageToResize.x(-newLocalWidth / 2);
          imageToResize.y(-newLocalHeight / 2);
        }

        if (backgroundRect) {
          backgroundRect.width(newLocalWidth);
          backgroundRect.height(newLocalHeight);
        }
      } else if (stairText) {
        // Get original dimensions from data
        const originalLocalWidth = furnitureItem.width || stairText.width();
        const originalLocalHeight = furnitureItem.height || stairText.height();

        // Calculate new local dimensions
        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalHeight = originalLocalHeight * transformerScaleY;

        // Update data (store in local coordinates)
        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalHeight;

        // Reset text scale to 1 before updating
        stairText.scaleX(1);
        stairText.scaleY(1);
        // Update text in local coordinate space
        stairText.width(newLocalWidth);
        stairText.height(newLocalHeight);
      }
    } else {
      // Xử lý resize cho các hình ảnh thông thường (equipment, electrical, object, door/fitting, etc.)
      // Door/fitting cũng có thể đi qua đây nếu không phải là door với rect riêng
      const facilityImage = group.findOne('.facility-image') as Konva.Image;
      const openingRect = group.findOne('.opening-rect') as Konva.Rect;

      // Ưu tiên xử lý door với rect riêng (nếu có)
      if (openingRect && furnitureType === 'door') {
        // Door với rect riêng - xử lý tương tự handleDoorResizeEnd
        const currentScaleX = openingRect.scaleX();
        if (currentScaleX > 0) {
          const baseWidth = openingRect.width();
          const newLocalWidth = baseWidth * currentScaleX;

          // Update data
          furnitureItem.width = newLocalWidth;
          if ((furnitureItem as any)._rawDimensions) {
            (furnitureItem as any)._rawDimensions.d1 = newLocalWidth;
          }
          if ((furnitureItem as any).dimensions) {
            (furnitureItem as any).dimensions[0] = newLocalWidth;
          }

          // Update rect
          openingRect.width(newLocalWidth);
          openingRect.scaleX(1);
          openingRect.scaleY(1);

          // Update arc if exists
          const arc = openingRect.getAttr('arcRef') as Konva.Arc;
          if (arc) {
            arc.outerRadius(newLocalWidth);
          }

          const arc1 = openingRect.getAttr('arcRef1') as Konva.Arc;
          if (arc1) {
            const arc2 = openingRect.getAttr('arcRef2') as Konva.Arc;
            const halfWidth = newLocalWidth / 2;
            arc1.outerRadius(halfWidth);
            arc2.outerRadius(halfWidth);
          }
        }
      } else if (facilityImage) {
        // Resize for regular images (equipment, electrical, object, door/fitting with image)
        // Get original dimensions from data, not from scaled image
        const originalLocalWidth = furnitureItem.width || facilityImage.width();
        const originalLocalHeight =
          furnitureItem.height || facilityImage.height();

        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalHeight = originalLocalHeight * transformerScaleY;

        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalHeight;

        facilityImage.scaleX(1);
        facilityImage.scaleY(1);
        facilityImage.width(newLocalWidth);
        facilityImage.height(newLocalHeight);
        facilityImage.x(-newLocalWidth / 2);
        facilityImage.y(-newLocalHeight / 2);
      }
    }

    // Reset scale to base group scale after persisting the changes
    group.scaleX(baseScaleX);
    group.scaleY(-baseScaleY); // Negative for Y to maintain coordinate system

    // Convert from pixels (local coordinates) to meters for FloorPlan model
    // Conversion: meters = pixels / 100 (scale = 100, so 1 meter = 100 pixels)
    const widthInMeters = furnitureItem.width
      ? furnitureItem.width / 100
      : undefined;
    const heightInMeters = furnitureItem.height
      ? furnitureItem.height / 100
      : undefined;

    this.eventBus.emit('furniture-resized', {
      id: furnitureId,
      type: furnitureType,
      width: widthInMeters,
      height: heightInMeters,
      size: furnitureItem.size,
      data: furnitureItem, // Include full data object
    });

    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Lưu góc quay hiện tại của tất cả furniture đang có rotation control visible
   */
  public saveAllRotations(): void {
    this.rotationHelper.saveCurrentRotations();
  }

  public clearSelection(): void {
    // Lưu góc quay trước khi clear selection
    this.saveAllRotations();

    this.selectedId = null;
    this.updateTransformer(null);
    // Xóa hoàn toàn rotation control khi clear selection (furniture giờ dùng transformer để rotate)
    this.rotationHelper.clearAllRotationControls();
    // Emit event to notify that furniture selection is cleared (for page.tsx to update state)
    this.eventBus.emit('furniture-selected', {
      id: null,
      type: null,
      data: null,
    });
  }

  /**
   * Disable furniture dragging - similar to RoomRenderer.disableRoomDragging()
   */
  public disableFurnitureDragging(): void {
    // Find all furniture groups (stair-group, bim-group, pillar-group, wall-group, door groups)
    const furnitureGroups = [
      ...this.konvaGroup.find('.stair-group'),
      ...this.konvaGroup.find('.bim-group'),
      ...this.konvaGroup.find('.pillar-group'),
      ...this.konvaGroup.find('.wall-group'),
      ...this.konvaGroup.find((node: Konva.Node) => {
        const name = node.name();
        return name && name.includes('door') && name.endsWith('-group');
      }),
    ];

    furnitureGroups.forEach((group) => {
      if (group instanceof Konva.Group) {
        group.draggable(false);
      }
    });
  }

  /**
   * Enable furniture dragging - similar to RoomRenderer.enableRoomDragging()
   */
  public enableFurnitureDragging(): void {
    // Find all furniture groups (stair-group, bim-group, pillar-group, wall-group, door groups)
    const furnitureGroups = [
      ...this.konvaGroup.find('.stair-group'),
      ...this.konvaGroup.find('.bim-group'),
      ...this.konvaGroup.find('.pillar-group'),
      ...this.konvaGroup.find('.wall-group'),
      ...this.konvaGroup.find((node: Konva.Node) => {
        const name = node.name();
        return name && name.includes('door') && name.endsWith('-group');
      }),
    ];

    furnitureGroups.forEach((group) => {
      if (group instanceof Konva.Group) {
        group.draggable(true);
      }
    });
  }

  /**
   * Handle click event - simple logic: always select and emit event
   */
  private handleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    furnitureData: FurnitureData
  ): void {
    e.cancelBubble = true;

    const itemId = furnitureData.identifier || furnitureData.id;
    const itemType = furnitureData.type;

    // Xóa tất cả rotation control cũ (chấm xanh) trước khi hiển thị transformer
    // Furniture giờ dùng transformer để rotate, không cần rotation control riêng
    if (itemId) {
      this.clearFurnitureRotationControl(itemId);
      this.updateTransformer(itemId);
    }

    if (itemType === 'door') {
      // Find the group and the rect within it
      const group = e.target.findAncestor('Group', true) as Konva.Group;
      const rect = group.findOne('.opening-rect') as Konva.Rect;

      if (rect) {
        // 1. Get the rect's transform relative to the stage
        const rectTransform = rect.getAbsoluteTransform();

        // 2. Get the inverse transform of the grandparent (this.konvaGroup)
        const konvaGroupInverseTransform = this.konvaGroup
          .getAbsoluteTransform()
          .copy()
          .invert();

        // 3. Combine transforms to get rect's position and dimensions relative to this.konvaGroup
        const relativeTransform =
          konvaGroupInverseTransform.multiply(rectTransform);

        // 4. Calculate the top-left, middle-left, and middle-right points in the rect's local space
        const localTopLeft = { x: 0, y: 0 };
        const localMiddleLeft = { x: 0, y: rect.height() / 2 };
        const localMiddleRight = { x: rect.width(), y: rect.height() / 2 };

        // 5. Apply the relative transform to find the final positions
        const relativeTopLeft = relativeTransform.point(localTopLeft);
        const relativeMiddleLeft = relativeTransform.point(localMiddleLeft);
        const relativeMiddleRight = relativeTransform.point(localMiddleRight);

        console.log(
          "Position of rect's top-left relative to this.konvaGroup:",
          relativeTopLeft
        );
        console.log(
          'Position of middle-left anchor relative to this.konvaGroup:',
          relativeMiddleLeft
        );
        console.log(
          'Position of middle-right anchor relative to this.konvaGroup:',
          relativeMiddleRight
        );
      }
    }
    // Emit unified furniture-selected event with type in payload
    this.eventBus.emit('furniture-selected', {
      id: itemId,
      type: itemType,
      data: furnitureData,
    });
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Handle drag start event - similar to OpeningRenderer
   */
  private handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    furnitureData: FurnitureData
  ): void {
    // e.cancelBubble = true
    // Note: Room also checks if item is selected and selects it if not
    // But furniture selection is handled by page.tsx, so we just cancel bubble
  }

  /**
   * Handle drag move event - similar to OpeningRenderer
   */
  private handleDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    furnitureData: FurnitureData
  ): void {
    // Can add logic here if needed (e.g., sync multiple selected items like Room)
    if (furnitureData.type === 'door') {
      if (this.floorPlan) {
        // Convert FurnitureData from renderer to types/Data format
        const convertedFurniture: FurnitureData[] = this.furniture.map((f) => ({
          id: f.id,
          identifier: f.identifier,
          name: f.name,
          type: f.type || 'door',
          width: f.width,
          height: f.height,
          size: f.size,
          x: f.x,
          y: f.y,
          transform: f.transform,
          meta: (f as any).meta || {},
          spec_master_id: (f as any).spec_master_id || 0,
        }));
        DoorRenderer.handleDragMove(
          e,
          convertedFurniture,
          this.floorPlan,
          this.snapThreshold / this.scale
        );
      }
    }
    const group = e.target as Konva.Group;
    this.detectFurnitureContainment(group, furnitureData);
  }

  /**
   * Handle drag end event - similar to OpeningRenderer
   */
  private handleDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    furnitureData: FurnitureData
  ): void {
    e.cancelBubble = true;
    const group = e.target as Konva.Group;
    if (furnitureData.type === 'door') {
      if (this.floorPlan) {
        // Convert FurnitureData from renderer to types/Data format
        const convertedFurniture: FurnitureData[] = this.furniture.map((f) => ({
          id: f.id,
          identifier: f.identifier,
          name: f.name,
          type: f.type || 'door',
          width: f.width,
          height: f.height,
          size: f.size,
          x: f.x,
          y: f.y,
          transform: f.transform,
          meta: (f as any).meta || {},
          spec_master_id: (f as any).spec_master_id || 0,
        }));
        DoorRenderer.handleDragEnd(
          e,
          convertedFurniture,
          this.floorPlan,
          this.snapThreshold / this.scale,
          this.eventBus
        );
      }
      this.detectFurnitureContainment(group, furnitureData);
    } else {
      const itemId = furnitureData.identifier || furnitureData.id;
      const finalPos = group.position();

      // Calculate delta - same as room logic (from finalPos, not relative to initial)
      const delta = {
        x: finalPos.x,
        y: -finalPos.y,
      };

      // Only emit if drag actually occurred (same check as room)
      if (delta.x === 0 && delta.y === 0) {
        return; // No drag occurred, just a click
      }

      // Convert to model coordinates (same as room)
      const newX = finalPos.x * 100;
      const newY = -finalPos.y * 100;

      // Emit unified furniture-dragged event for all furniture types
      this.eventBus.emit('furniture-dragged', {
        id: itemId,
        x: newX,
        y: newY,
        data: furnitureData,
      });
      this.detectFurnitureContainment(group, furnitureData);
    }
  }

  /**
   * Handle context menu event - similar to OpeningRenderer
   */
  private handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    furnitureData: FurnitureData
  ): void {
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    const itemId = furnitureData.identifier || furnitureData.id;
    const itemType = furnitureData.type;

    // Emit context menu events based on furniture type
    if (itemType === 'stair') {
      // Stair context menu
      this.eventBus.emit('stair-context-menu', {
        stairId: itemId,
        data: furnitureData,
        top: mousePos.y,
        left: mousePos.x,
      });
    } else if (itemType === 'door') {
      // Door context menu - emit opening-context-menu for consistency with OpeningRenderer
      this.eventBus.emit('opening-context-menu', {
        openingId: itemId,
        data: furnitureData,
        top: mousePos.y,
        left: mousePos.x,
      });
    } else {
      // Other furniture types (bim, pillar, wall)
      this.eventBus.emit('furniture-context-menu', {
        id: itemId,
        type: itemType,
        data: furnitureData,
        top: mousePos.y,
        left: mousePos.x,
      });
    }
  }

  private shouldDetectContainment(type?: string): boolean {
    if (!type) return false;
    return this.containmentTypes.has(type);
  }

  private detectFurnitureContainment(
    group: Konva.Group,
    furnitureData: FurnitureData
  ): void {
    if (!this.floorPlan || !this.shouldDetectContainment(furnitureData.type)) {
      return;
    }

    const position = this.getFurnitureStagePosition(group, furnitureData);
    const container = findContainingRoomForPosition(this.floorPlan, position);
    const itemId = furnitureData.identifier || furnitureData.id;
    if (!itemId) {
      return;
    }

    const nextContainerId = container?.id ?? null;
    const previousContainerId = this.containmentState.get(itemId) ?? null;
    if (previousContainerId === nextContainerId) {
      return;
    }

    this.containmentState.set(itemId, nextContainerId);
    this.eventBus.emit('furniture-container-detected', {
      id: itemId,
      type: furnitureData.type,
      container,
    });
    // console.log('[FURNITURE CONTAINMENT]', {
    //   id: itemId,
    //   type: furnitureData.type,
    //   container,
    // });
  }

  private getFurnitureStagePosition(
    group: Konva.Group,
    furnitureData: FurnitureData
  ): { x: number; y: number } {
    const center = {
      x: group.x(),
      y: group.y(),
    };
    return {
      x: center.x,
      y: center.y,
    };
  }

  private getFurnitureSize(furnitureData: FurnitureData): {
    width: number;
    height: number;
  } {
    const type = furnitureData.type;

    if (type === 'door') {
      const width =
        furnitureData.width ??
        furnitureData.dimensions?.[0] ??
        furnitureData.dimensions?.[2] ??
        0;
      const height =
        furnitureData.height ??
        furnitureData.dimensions?.[2] ??
        furnitureData.dimensions?.[1] ??
        0;
      return { width, height };
    }

    if (type === 'stair') {
      const width = furnitureData.width ?? 0;
      const height = furnitureData.height ?? 0;
      return { width, height };
    }

    if (type === 'pillar') {
      const size = furnitureData.size ?? furnitureData.width ?? 0;
      return { width: size, height: size };
    }

    if (type === 'wall') {
      const width = furnitureData.width ?? 0;
      const height = furnitureData.height ?? furnitureData.thickness ?? 0;
      return { width, height };
    }

    if (type === 'bim' || type === 'beam') {
      const width = furnitureData.width ?? 0;
      const height = furnitureData.height ?? 0;
      return { width, height };
    }

    const defaultWidth = furnitureData.width ?? 0;
    const defaultHeight = furnitureData.height ?? 0;
    return { width: defaultWidth, height: defaultHeight };
  }

  private stageToWorld(point: { x: number; y: number }): {
    x: number;
    y: number;
  } {
    return point;
  }

  // [ADD] (lý do thay đổi: xử lý thay đổi z-order cho stair tương tự như door)
  // Chức năng: xử lý thay đổi thứ tự z-index (bring to front hoặc send to back) cho stair
  // Lý do: cung cấp tính năng bring/send cho stair để người dùng có thể điều chỉnh thứ tự hiển thị
  private _handleStairZOrderChange(
    stairId: string,
    action: 'front' | 'back'
  ): void {
    const stairGroup = this.konvaGroup.findOne(`#${stairId}`) as Konva.Group;
    if (!stairGroup) return;

    // Di chuyển theo z-order dựa trên action
    if (action === 'front') {
      stairGroup.moveToTop();
    } else {
      stairGroup.moveToBottom();
    }

    // Redraw layer để hiển thị thay đổi
    stairGroup.getLayer()?.batchDraw();

    // [ADD] (lý do: cung cấp phản hồi trực quan cho người dùng)
    // Highlight màu xanh cho bring to front, màu cam cho send to back
    const highlightColor = action === 'front' ? '#22c55e' : '#f59e0b';
    this._flashStairHighlight(stairGroup, highlightColor);
  }

  // [ADD] (lý do thay đổi: hiệu ứng trực quan cho stair khi Bring/Send)
  // Chức năng: tạo hiệu ứng flash highlight ngắn để người dùng thấy kết quả action
  // Lý do: cung cấp phản hồi visual cho các hành động z-order của stair
  private _flashStairHighlight(target: Konva.Group, color: string): void {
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
      name: 'stair-flash-overlay',
    });
    // Đặt overlay trên cùng của layer để dễ thấy
    target.getLayer()?.add(overlay);
    target.getLayer()?.batchDraw();

    // Tạo fade-out nhanh rồi tự xóa
    const tween = new Konva.Tween({
      node: overlay,
      duration: 0.6,
      opacity: 0,
      onFinish: () => overlay.destroy(),
    });
    tween.play();
  }

  // [ADD] (lý do thay đổi: xử lý thay đổi z-order cho equipment - BIM/Pillar/Wall)
  // Chức năng: xử lý thay đổi thứ tự z-index (bring to front hoặc send to back) cho equipment
  // Lý do: cung cấp tính năng bring/send cho equipment để người dùng có thể điều chỉnh thứ tự hiển thị
  private _handleEquipmentZOrderChange(
    equipmentId: string,
    action: 'front' | 'back'
  ): void {
    const equipmentGroup = this.konvaGroup.findOne(
      `#${equipmentId}`
    ) as Konva.Group;
    if (!equipmentGroup) return;

    // Di chuyển theo z-order dựa trên action
    if (action === 'front') {
      equipmentGroup.moveToTop();
    } else {
      equipmentGroup.moveToBottom();
    }

    // Redraw layer để hiển thị thay đổi
    equipmentGroup.getLayer()?.batchDraw();

    // [ADD] (lý do: cung cấp phản hồi trực quan cho người dùng)
    // Highlight màu xanh cho bring to front, màu cam cho send to back
    const highlightColor = action === 'front' ? '#22c55e' : '#f59e0b';
    this._flashStairHighlight(equipmentGroup, highlightColor);
  }

  // [ADD] (lý do thay đổi: xử lý thay đổi z-order cho door khi door được render qua FurnitureRenderer)
  // Chức năng: xử lý thay đổi thứ tự z-index (bring to front hoặc send to back) cho door
  private _handleDoorZOrderChange(
    doorId: string,
    action: 'front' | 'back'
  ): void {
    const doorGroup = this.konvaGroup.findOne(`#${doorId}`) as Konva.Group;
    if (!doorGroup) return;

    // Di chuyển theo z-order dựa trên action
    if (action === 'front') {
      doorGroup.moveToTop();
    } else {
      doorGroup.moveToBottom();
    }

    // Redraw layer để hiển thị thay đổi
    doorGroup.getLayer()?.batchDraw();

    // Highlight màu xanh cho bring to front, màu cam cho send to back
    const highlightColor = action === 'front' ? '#22c55e' : '#f59e0b';
    this._flashStairHighlight(doorGroup, highlightColor);
  }

  setRotateMode(enabled: boolean): void {
    this.rotationHelper.setRotateMode(enabled);
  }

  // DEPRECATED: Furniture giờ sử dụng transformer của Konva để rotate (rotateEnabled: true)
  // Không cần rotation control riêng nữa
  public drawRotationControl(furnitureId: string): void {
    // Clear tất cả rotation controls cũ để tránh hiển thị chấm xanh
    this.clearFurnitureRotationControl(furnitureId);
  }
  // End by long
}
