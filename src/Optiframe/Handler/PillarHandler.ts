// src/Optiframe/Handler/PillarHandler.ts
import { StructureHandler } from './StructureHandler';
import { PillarEntity } from '../Entity/PillarEntity';
import { HandlerRegistry } from './HandlerRegistry';
import Konva from 'konva';
import { Point2D } from '../Utils';
import { Category, StructureItem, BaseItem } from '../../Services';
import * as THREE from 'three';
import { RoomHandler } from './RoomHandler';
import { State, IUndo } from '../Properties/IUndo';
import { convertEntityToJson } from '../Utils/TypeUtils';

/**
 * Handler cho PillarEntity
 * Kế thừa từ StructureHandler -> EntityHandler
 */
export class PillarHandler extends StructureHandler<PillarEntity> implements IUndo {
  private static instance: PillarHandler | null = null;
  public state: State | null = null;
  private isRotating: boolean = false;

  private constructor() {
    super();
  }

  static getInstance(): PillarHandler {
    if (!PillarHandler.instance) {
      PillarHandler.instance = new PillarHandler();
      HandlerRegistry.getInstance().register([Category.PILLAR, Category.STRUCTURE], PillarHandler.instance);
    }
    return PillarHandler.instance;
  }

  static resetInstance(): void {
    if (PillarHandler.instance) {
      PillarHandler.instance.clear();
      PillarHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Creation
  // ============================================================================

  createEntity(): PillarEntity {
    const pillarEntity = new PillarEntity();
    this.addEntity(pillarEntity);
    return pillarEntity;
  }

  getEntity(identifier: string): PillarEntity | null {
    return this.entities.getByIdentifier(identifier) as PillarEntity | null;
  }

  createFromItem(item: BaseItem): PillarEntity {
    const pillarEntity = new PillarEntity();
    if (item.category === Category.PILLAR || item.category === Category.STRUCTURE) {
      pillarEntity.setEntityByItem(item as StructureItem);
    }

    // Default transform at origin for items with no position specified yet
    const transform = new THREE.Matrix4();
    pillarEntity.transform = transform;
    pillarEntity.rotation = 0;

    this.addEntity(pillarEntity);
    return pillarEntity;
  }

  createFromPosition(position: Point2D, item: StructureItem): PillarEntity {
    const pillarEntity = new PillarEntity();
    pillarEntity.setEntityByItem(item);

    // Ensure transform represents the real world XYZ coordinate where Z is -Y
    const transform = new THREE.Matrix4();
    transform.setPosition(position.x / this.scale, 0, -position.y / this.scale);
    pillarEntity.transform = transform;
    pillarEntity.rotation = 0; // Default zero rotation when first created

    // Convert stage position to local (meters)
    const localPos = {
      x: position.x / this.scale,
      y: position.y / -this.scale
    };
    pillarEntity.setPosition(position);

    // Detect room containment immediately
    const roomHandler = RoomHandler.getInstance();
    if (roomHandler) {
      const roomEntity = roomHandler.findRoomContainingPoint(localPos.x, localPos.y);
      if (roomEntity) {
        pillarEntity.project_room_id = roomEntity.attributes.project_room_id || roomEntity.metaData.project_room_id?.toString() || null;
        pillarEntity.attributes.project_room_id = pillarEntity.project_room_id;
        pillarEntity.parentIdentifier = roomEntity.identifier;
      }
    }

    this.addEntity(pillarEntity);
    return pillarEntity;
  }

  createFromJson(rawData: any, rotation: number): PillarEntity {
    const pillarEntity = new PillarEntity();

    if (rawData.identifier) pillarEntity.identifier = rawData.identifier;
    if (rawData.name) pillarEntity.name = rawData.name;
    if (rawData.center) pillarEntity.center = rawData.center;
    if (rawData.transform) {
      if (rawData.transform instanceof THREE.Matrix4) {
        pillarEntity.transform = rawData.transform;
      } else if (Array.isArray(rawData.transform)) {
        pillarEntity.transform.fromArray(rawData.transform);
      }
    }
    if (rawData.width) pillarEntity.width = rawData.width;
    if (rawData.height) pillarEntity.height = rawData.height;
    if (rawData.rotation !== undefined) pillarEntity.rotation = rawData.rotation;
    if (rawData.parentIdentifier) pillarEntity.parentIdentifier = rawData.parentIdentifier;
    if (rawData.project_room_id !== undefined) {
      pillarEntity.project_room_id = rawData.project_room_id ? rawData.project_room_id.toString() : null;
    }

    this.addEntity(pillarEntity);

    if (this.isContextReady()) {
      this.render(pillarEntity);
    }

    return pillarEntity;
  }

  createFromRectangle(
    startPos: Point2D,
    endPos: Point2D,
    item?: StructureItem
  ): PillarEntity {
    const centerX = (startPos.x + endPos.x) / 2;
    const centerY = (startPos.y + endPos.y) / 2;
    const width = Math.abs(endPos.x - startPos.x);
    const height = Math.abs(endPos.y - startPos.y);
    const size = Math.max(width, height, 0.1);

    const pillarEntity = this.createEntity();
    pillarEntity.category = Category.PILLAR;
    pillarEntity.name = item?.name_ja || item?.name_en || 'Pillar';
    pillarEntity.center = { x: centerX, y: centerY };
    pillarEntity.setSize(size); // Custom method

    if (item) {
      pillarEntity.setEntityByItem(item);
      const itemSize = Math.max(item.attributes?.width || size, item.attributes?.height || size);
      pillarEntity.setSize(Math.max(size, itemSize));
    }

    // Ensure transform represents the real world XYZ coordinate where Z is -Y
    const transform = new THREE.Matrix4();
    const meterCenterX = centerX / this.scale;
    const meterCenterZ = -centerY / this.scale;
    transform.setPosition(meterCenterX, 0, meterCenterZ);
    pillarEntity.transform = transform;
    pillarEntity.rotation = 0; // Default zero rotation when first created

    if (this.isContextReady()) {
      this.render(pillarEntity);
    }
    return pillarEntity;
  }

  // ============================================================================
  // Override setupStructureEventHandlers to add snap logic for pillar
  // ============================================================================

  /**
   * Override setupStructureEventHandlers để thêm snap logic cho pillar khi drag
   */
  protected setupStructureEventHandlers(group: Konva.Group, entity: PillarEntity): void {
    group.off('click');
    group.off('dragstart');
    group.off('dragmove');
    group.off('dragend');
    group.off('contextmenu');
    group.off('mousedown');
    group.off('dblclick');

    // Enable dragging for pillar
    group.draggable(true);

    // [SNAP] Capture snapHandler reference before using in callback
    const snapHandler = this.snapHandler;

    // [SNAP] Set dragBoundFunc để snap pillar đến điểm grid gần nhất (similar to WallHandler)
    group.dragBoundFunc((pos) => {
      if (!snapHandler || !snapHandler.canSnap()) {
        return pos;
      }

      // Get stage to handle zoom scale and offset
      const stage = group.getStage();
      if (!stage) {
        return pos;
      }

      // Apply snap with stage transformation using SnapHelper
      const snapHelperInstance = snapHandler.getSnapHelper();
      if (!snapHelperInstance) {
        return pos;
      }

      // Pillar snap by center point
      const snappedPos = snapHelperInstance.applySnapWithStageTransform(
        pos,
        stage,
        'pillar',  // Category để SnapHelper biết snap theo logic pillar
        undefined  // Không cần options vì pillar snap trực tiếp theo center
      );

      // console.log('[PILLAR DRAG] Snapping group position:', {
      //   original: pos,
      //   snapped: snappedPos,
      //   delta: { x: snappedPos.x - pos.x, y: snappedPos.y - pos.y }
      // });

      return snappedPos;
    });

    group.on('mousedown', (e) => this.handleMouseDown(e as Konva.KonvaEventObject<MouseEvent>, entity));
    group.on('click', (e) => this.handleClick(e as Konva.KonvaEventObject<MouseEvent>, entity));
    group.on('dragstart', (e) => this.handleDragStart(e as Konva.KonvaEventObject<DragEvent>, entity));
    group.on('dragmove', (e) => this.handleDragMove(e as Konva.KonvaEventObject<DragEvent>, entity));
    group.on('dragend', (e) => this.handleDragEnd(e as Konva.KonvaEventObject<DragEvent>, entity));
    group.on('contextmenu', (e) => this.handleContextMenu(e as Konva.KonvaEventObject<PointerEvent>, entity));
    group.on('dblclick', (e) => this.handleDoubleClick(e as Konva.KonvaEventObject<MouseEvent>, entity));
  }

  // ============================================================================
  // Selection & Transformer Management
  // ============================================================================

  protected handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>, entity: PillarEntity): void {
    if (e.evt.ctrlKey || e.evt.metaKey) return;
    if (e.evt.button !== 0) return;
    if (!this.selectionEnabled) return;

    e.cancelBubble = true;

    if (!this.selectedIds.has(entity.identifier)) {
      this.clearSelection();
      this.eventBus?.emit('clear-all-other-selections', {
        handlerId: this.constructor.name,
        excludeHandler: this.constructor.name,
      });

      this.selectedIds.add(entity.identifier);
      const entityData = convertEntityToJson(entity);
      this.emitSelectedEvent(entity.identifier, entityData);

      this._updateTransformer();
      this.konvaLayer?.batchDraw();
    }
  }

  protected handleClick(e: Konva.KonvaEventObject<MouseEvent>, entity: PillarEntity): void {
    e.cancelBubble = true;
    if (!this.selectionEnabled) return;

    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      if (this.selectedIds.has(entity.identifier) && this.selectedIds.size === 1) return;

      if (this.selectedIds.size !== 1 || !this.selectedIds.has(entity.identifier)) {
        this.clearSelection();
      }
      this.eventBus?.emit('clear-all-other-selections', {
        handlerId: this.constructor.name,
        excludeHandler: this.constructor.name,
      });
    }

    if (this.selectedIds.has(entity.identifier)) {
      if (isCtrlPressed) {
        this.selectedIds.delete(entity.identifier);
        this.emitDeselectedEvent(entity.identifier);
      }
    } else {
      this.selectedIds.add(entity.identifier);
      const entityData = convertEntityToJson(entity);
      this.emitSelectedEvent(entity.identifier, entityData);
    }

    this._updateTransformer();
  }

  clearSelection(): void {
    // Clear selectedIds
    this.selectedIds.clear();

    // Destroy transformer
    this.destroyTransformer();

    // Hide all hints
    this.hideAllHints();

    // Batch draw để update UI
    this.konvaLayer?.batchDraw();

    // Emit event để notify UI
    this.eventBus?.emit('entity-deselected', {
      entityId: null,
    });
  }

  // ============================================================================
  // Rendering & Interaction Overrides
  // ============================================================================

  protected handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    entity: PillarEntity
  ): void {
    super.handleDragStart(e, entity);
    this.state = this.backupState;

    // Show move hint
    const group = e.target as Konva.Group;
    const hint = group.findOne('.pillar-move-hint');
    if (hint) {
      hint.visible(true);
    }
  }

  protected handleDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    entity: PillarEntity
  ): void {
    super.handleDragMove(e, entity);

    // Custom Snap Logic
    const group = e.target as Konva.Group;
    this.applySnapToWallForGroup(
      group,
      entity.parentIdentifier || null,
      false
    );
  }

  protected handleDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    entity: PillarEntity
  ): void {
    const group = e.target as Konva.Group;

    // 1. Calculate final snapped position
    // Use applySnapToWallForGroup here instead of repeating logic? 
    // Or just run it one last time to be sure.
    // The previous implementation repeated the logic to set entity.props.

    // Let's reuse logic by finding snap point again
    const rectCenterWorld = this.getRectCenterWorldPosition(group);

    // Use INHERITED findNearestWallSnapPoint directly
    const snapPoint = this.findNearestWallSnapPoint(
      rectCenterWorld.x,
      rectCenterWorld.y,
      entity.parentIdentifier || null
    );

    if (snapPoint) {
      const groupPos = this.calculateGroupPositionFromRectCenter(
        { x: snapPoint.x, y: snapPoint.y },
        snapPoint.rotation,
        group
      );

      group.position({ x: groupPos.x, y: groupPos.y });
      group.rotation(snapPoint.rotation);
    }

    // 2. Update Entity Properties
    entity.center = { x: group.x(), y: group.y() };
    entity.rotation = group.rotation();

    // Ensure transform reflects the new position and rotation
    const transform = new THREE.Matrix4();
    const rad = (-entity.rotation * Math.PI) / 180;
    transform.makeRotationY(rad);
    transform.setPosition(entity.center.x, 0, entity.center.y);
    entity.transform = transform;

    // 3. Update Parent/Room Info (Should handleDragMove logic cover this via super?)
    // super.handleDragMove checks containment. handleDragEnd calls commit.
    // But we need to ensure entity props are updated for room ID if changed at the end.
    // super.detectEntityContainment updates properties. So we might need to call it if position snapped.

    // Re-check containment after final snap
    const mousePoint = { x: entity.center.x / this.scale, y: -entity.center.y / this.scale }; // Approx
    // Or use helper
    // detectEntityContainment uses meters. entity.center is meters if not scaled?
    // entity.center is usually world meters.
    this.detectEntityContainment({ x: entity.center.x, y: entity.center.y }, entity);

    // 4. Commit Command & Emit Events
    // Call super.handleDragEnd? No, because we updated props manually and want specific Pillar behavior?
    // super.handleDragEnd does: update center/rotation, commit, emit.
    // If we call super, it will create command. But we already updated structure.

    super.handleDragEnd(e, entity);
  }

  // ============================================================================
  // Events
  // ============================================================================

  protected emitSelectedEvent(identifier: string, entityData: any): void {
    super.emitSelectedEvent(identifier, entityData);
    this.updateHintVisibility(identifier, true);
  }

  protected emitDeselectedEvent(identifier: string | null): void {
    super.emitDeselectedEvent(identifier);
    if (identifier) {
      this.updateHintVisibility(identifier, false);
    } else {
      this.hideAllHints();
    }
  }

  private updateHintVisibility(id: string, visible: boolean) {
    const entity = this.getEntity(id);
    if (entity) {
      const group = (entity as any).group as Konva.Group;
      if (group) {
        const hint = group.findOne('.pillar-move-hint');
        if (hint) {
          hint.visible(visible);
          group.getLayer()?.batchDraw();
        }
      }
    }
  }

  private hideAllHints() {
    this.entities.items.forEach(entity => {
      this.updateHintVisibility(entity.identifier, false);
    });
  }

  // ============================================================================
  // Helpers (Snap & Calculation)
  // ============================================================================

  public applySnapToWallForGroup(
    group: Konva.Group,
    roomId: string | null,
    isPreview: boolean = false,
    mousePosition?: { x: number; y: number }
  ): void {
    let rectCenterWorldX = group.x();
    let rectCenterWorldY = group.y();

    if (!isPreview) {
      const centerWorld = this.getRectCenterWorldPosition(group);
      rectCenterWorldX = centerWorld.x;
      rectCenterWorldY = centerWorld.y;
    } else if (mousePosition) {
      rectCenterWorldX = mousePosition.x;
      rectCenterWorldY = mousePosition.y;
    }

    // Use inherited methods
    const snapPoint = this.findNearestWallSnapPoint(
      rectCenterWorldX,
      rectCenterWorldY,
      roomId
    );

    if (snapPoint) {
      let newGroupX = snapPoint.x;
      let newGroupY = snapPoint.y;
      let newRotation = snapPoint.rotation;

      if (!isPreview) {
        const groupPos = this.calculateGroupPositionFromRectCenter(
          { x: snapPoint.x, y: snapPoint.y },
          snapPoint.rotation,
          group
        );
        newGroupX = groupPos.x;
        newGroupY = groupPos.y;
      } else {
        // Preview scale adjustment
        newGroupX = newGroupX * 100;
        newGroupY = -newGroupY * 100;
        newRotation = -newRotation;
      }

      group.position({ x: newGroupX, y: newGroupY });
      group.rotation(newRotation);
      group.getLayer()?.batchDraw();

    } else if (mousePosition && isPreview) {
      group.position({ x: mousePosition.x * 100, y: -mousePosition.y * 100 });
      group.rotation(0);
      group.getLayer()?.batchDraw();
    }
  }

  public handlePreviewGroupMouseMove(
    previewGroup: Konva.Group,
    mousePosition: { x: number; y: number },
    entity: PillarEntity
  ): void {
    // Basic positioning
    previewGroup.position({ x: mousePosition.x * 100, y: -mousePosition.y * 100 });

    // Snap Logic
    this.applySnapToWallForGroup(
      previewGroup,
      entity.parentIdentifier || null,
      true,
      mousePosition
    );
  }

  private getRectCenterOffset(group: Konva.Group, rotation?: number): Point2D {
    let rect = group.findOne('.pillar-rect') as Konva.Rect;
    if (!rect) return { x: 0, y: 0 };

    const rectLocalX = rect.x() + rect.width() / 2;
    const rectLocalY = rect.y() + rect.height() / 2;

    const targetRotation = rotation !== undefined ? rotation : group.rotation();
    const rRad = (targetRotation * Math.PI) / 180;
    const cos = Math.cos(rRad);
    const sin = Math.sin(rRad);

    const rotatedX = rectLocalX * cos - rectLocalY * sin;
    const rotatedY = rectLocalX * sin + rectLocalY * cos;

    const groupScaleX = group.scaleX();
    const groupScaleY = group.scaleY();

    return {
      x: rotatedX * groupScaleX,
      y: rotatedY * groupScaleY
    };
  }

  public getRectCenterWorldPosition(group: Konva.Group, rotation?: number): Point2D {
    const offset = this.getRectCenterOffset(group, rotation);
    return {
      x: group.x() + offset.x,
      y: group.y() + offset.y
    };
  }

  public calculateGroupPositionFromRectCenter(
    rectCenterWorld: Point2D,
    targetRotation: number,
    group: Konva.Group
  ): Point2D {
    const offset = this.getRectCenterOffset(group, targetRotation);
    return {
      x: rectCenterWorld.x - offset.x,
      y: rectCenterWorld.y - offset.y
    };
  }

  // ============================================================================
  // Transformer với Snap Logic (similar to WallHandler)
  // ============================================================================

  protected _updateTransformer(): void {
    this.destroyTransformer();
    if (this.selectedIds.size === 1) {
      const entityId = this.selectedIds.values().next().value;
      if (!entityId) return;

      const entity = this.entities.getByIdentifier(entityId);
      if (!entity) return;

      if (entity.group) {
        // Find the pillar rect inside the group
        const pillarRect = entity.group.findOne('.pillar-rect') as Konva.Rect;
        if (pillarRect) {
          this.createTransformer(pillarRect, entity);
        }
      }
    }

    this.konvaLayer?.batchDraw();
  }

  protected createTransformer(
    targetShape: Konva.Rect,
    entity: PillarEntity
  ): void {
    // Capture snapHandler reference for use in anchorDragBoundFunc
    const snapHandler = this.snapHandler;

    this.transformer = new Konva.Transformer({
      nodes: [targetShape],
      keepRatio: false,
      // enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'middle-left', 'middle-right', 'top-center', 'bottom-center'],
      enabledAnchors: [], // Tạm thời disable resize - chỉ cho phép rotate
      rotateEnabled: true,
      rotationSnaps: [], // Disable rotation snap - free rotation
      rotationSnapTolerance: 0, // No tolerance for rotation snapping
      boundBoxFunc: (oldBox, newBox) => {
        // Prevent scaling to 0
        if (newBox.width < 5 || newBox.height < 5) {
          return oldBox;
        }
        return newBox;
      },
      // [SNAP] Snap transformer anchors to grid when resizing (chỉ khi RESIZE, không phải rotate)
      anchorDragBoundFunc: (oldAbsPos, newAbsPos, event) => {
        // anchorDragBoundFunc được gọi CẢ khi resize VÀ rotate
        // => Phải check isRotating để tránh snap khi rotate

        if (this.isRotating) {
          // console.log('[PILLAR ROTATION] anchorDragBoundFunc called nhưng đang ROTATE - KHÔNG snap');
          return newAbsPos;
        }

        // console.log('[PILLAR RESIZE] Đang kéo anchor để RESIZE - CÓ snap');

        // Apply snap when dragging resize anchors
        if (!snapHandler || !snapHandler.canSnap()) {
          return newAbsPos;
        }

        // newAbsPos is already in pixels (world coordinates), apply snap directly
        const snappedPos = snapHandler.applySnap(newAbsPos, 'pillar');
        // console.log('[PILLAR RESIZE] Snapping anchor:', {
        //   original: newAbsPos,
        //   snapped: snappedPos,
        //   delta: { x: snappedPos.x - newAbsPos.x, y: snappedPos.y - newAbsPos.y }
        // });
        return snappedPos;
      },
    });

    // Detect rotation start
    this.transformer.on('transformstart', () => {
      // Check if đang rotate hay resize bằng cách kiểm tra activeAnchor
      const activeAnchor = this.transformer?.getActiveAnchor();

      // DEBUG: Log để xem activeAnchor thực sự là gì
      console.log('[PILLAR TRANSFORM] transformstart - activeAnchor:', activeAnchor, 'type:', typeof activeAnchor);

      // Check nhiều tên có thể cho rotation anchor
      if (activeAnchor === 'rotater' || activeAnchor === 'rotate' || !activeAnchor) {
        this.isRotating = true;
        console.log('[PILLAR ROTATION] BẮT ĐẦU ROTATE - Snap bị TẮT', { activeAnchor });
      } else {
        this.isRotating = false;
        console.log('[PILLAR RESIZE] BẮT ĐẦU RESIZE - Snap BẬT', { anchor: activeAnchor });
      }
    });

    // Detect rotation/transform end
    this.transformer.on('transformend', () => {
      if (this.isRotating) {
        console.log('[PILLAR ROTATION] KẾT THÚC ROTATE - Snap được BẬT lại');
        this.isRotating = false;
      } else {
        console.log('[PILLAR RESIZE] KẾT THÚC RESIZE');
      }
      this.handleTransformEnd(targetShape, entity);
    });

    const layer = this.konvaLayer || this.konvaGroup?.getLayer();
    if (layer) {
      layer.add(this.transformer);
      this.transformer.moveToTop();
      layer.batchDraw();
    }
  }

  protected handleTransformEnd(shape: Konva.Rect, entity: PillarEntity): void {
    // Get the group (parent)
    const group = shape.getParent() as Konva.Group;
    if (!group) return;

    // Update entity properties from transformed shape
    const shapeTransform = shape.getTransform();
    const groupTransform = group.getTransform();

    // Calculate new position and size
    const newWidth = shape.width() * shape.scaleX();
    const newHeight = shape.height() * shape.scaleY();

    // Update entity
    entity.center = { x: group.x(), y: group.y() };
    entity.rotation = group.rotation();
    entity.width = newWidth;
    entity.height = newHeight;

    // Ensure transform reflects the new position and rotation
    const transform = new THREE.Matrix4();
    const rad = (-entity.rotation * Math.PI) / 180;
    transform.makeRotationY(rad);
    const meterX = entity.center.x / this.scale;
    const meterZ = -entity.center.y / this.scale;
    transform.setPosition(meterX, 0, meterZ);
    entity.transform = transform;

    // Reset shape transform
    shape.scaleX(1);
    shape.scaleY(1);
    shape.width(newWidth);
    shape.height(newHeight);

    // Emit events
    this.eventBus?.emit('pillar-transformed', {
      pillarId: entity.identifier,
      center: entity.center,
      rotation: entity.rotation,
      width: entity.width,
      height: entity.height
    });

    this.konvaLayer?.batchDraw();
  }
}
