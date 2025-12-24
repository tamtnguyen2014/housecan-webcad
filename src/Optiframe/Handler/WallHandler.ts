// src/Optiframe/Handler/WallHandler.ts
import { StructureHandler } from './StructureHandler';
import { WallEntity, BaseEntity } from '../Entity';
import Konva from 'konva';
import { Point2D, MathUtils } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { Category, StructureItem, BaseItem } from '../../Services';
import { WALL_COLOR } from '../Entity/WallEntity';
import * as THREE from 'three';

/**
 * Handler cho WallEntity
 * Kế thừa từ StructureHandler (abstract class)
 * Xử lý tạo WallEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class WallHandler extends StructureHandler<WallEntity> {
  private static instance: WallHandler | null = null;
  // State để track node dragging
  private nodeDragState: Map<string, { isStart: boolean; initialPoint: Point2D }> = new Map();

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của WallHandler
   * @returns WallHandler instance
   */
  static getInstance(): WallHandler {
    if (!WallHandler.instance) {
      WallHandler.instance = new WallHandler();
    }
    return WallHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (WallHandler.instance) {
      WallHandler.instance.clear();
      WallHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): WallEntity {
    const wallEntity = new WallEntity();
    this.addEntity(wallEntity);
    return wallEntity;
  }

  getEntity(identifier: string): WallEntity | null {
    return this.entities.getByIdentifier(identifier) as WallEntity | null;
  }

  createFromItem(item: BaseItem): WallEntity {
    const wallEntity = new WallEntity();
    // TODO: Implement setEntityByItem if needed
    // wallEntity.setEntityByItem(item);
    return wallEntity;
  }

  /**
   * Tạo wall từ position và structure item
   * Implement abstract method từ StructureHandler
   */
  createFromPosition(position: Point2D, item: StructureItem): WallEntity {
    const wallEntity = new WallEntity();
    // TODO: Implement setEntityByItem if needed
    // wallEntity.setEntityByItem(item);
    wallEntity.center = position;
    this.addEntity(wallEntity);
    return wallEntity;
  }

  /**
   * Tạo wall từ 2 điểm (start và end point)
   * @param startPoint - Điểm bắt đầu của wall
   * @param endPoint - Điểm kết thúc của wall
   * @param options - Tùy chọn cho wall (thickness, height, color, etc.)
   * @returns WallEntity đã được tạo
   */
  createWall(
    startPoint: Point2D,
    endPoint: Point2D,
    options?: {
      thickness?: number;
      height?: number;
      color?: string;
      wallType?: any;
    }
  ): WallEntity {
    // Tính toán center
    const centerX = (startPoint.x + endPoint.x) / 2;
    const centerY = (startPoint.y + endPoint.y) / 2;

    // Tính toán độ dài wall (trong meters)
    const length = Math.sqrt(
      (endPoint.x - startPoint.x) ** 2 + (endPoint.y - startPoint.y) ** 2
    );

    // Tính toán góc quay (rotation) từ startPoint đến endPoint
    const angleRad = Math.atan2(endPoint.y - startPoint.y, endPoint.x - startPoint.x);
    const angleDeg = (angleRad * 180) / Math.PI;

    // Tạo WallEntity
    const wallEntity = this.createEntity();
    wallEntity.name = options?.wallType?.name || 'Wall';
    wallEntity.category = Category.WALL;
    
    // Set properties
    wallEntity.center = { x: centerX, y: centerY };
    wallEntity.startPoint = startPoint;
    wallEntity.endPoint = endPoint;
    wallEntity.length = length;
    wallEntity.thickness = options?.thickness || 10;
    wallEntity.height = options?.height || 0;
    wallEntity.color = options?.color || WALL_COLOR;

    // Set transform với rotation (THREE.Matrix4)
    const transform = new THREE.Matrix4();
    transform.makeRotationY(angleRad);
    transform.setPosition(centerX, 0, -centerY);
    wallEntity.transform = transform;
    wallEntity.rotation = angleDeg;

    // Set wall type (sẽ tự động tính lại startPoint và endPoint qua calculateTwoWallEnds)
    const wallType = options?.wallType?.wallType || wallEntity.wallType;
    wallEntity.setWall(
      wallType,
      wallEntity.color,
      length,
      wallEntity.thickness
    );

    // Override lại startPoint và endPoint từ input (vì setWall có thể tính lại khác)
    wallEntity.startPoint = startPoint;
    wallEntity.endPoint = endPoint;

    // Render wall (nếu context ready)
    if (this.isContextReady()) {
      console.log('[WALL] WallHandler context ready, rendering wall:', wallEntity.identifier);
      this.render(wallEntity);
    } else {
      console.warn('[WALL] WallHandler context not ready, wall will be rendered later');
    }

    return wallEntity;
  }

  /**
   * Tạo wall từ wall data (dùng khi load từ JSON)
   */
  createFromWallData(wallData: any): WallEntity {
    const wallEntity = new WallEntity();
    // TODO: Implement deserialization from wallData
    // For now, use basic properties
    if (wallData.identifier) {
      wallEntity.identifier = wallData.identifier;
    }
    if (wallData.name) {
      wallEntity.name = wallData.name;
    }
    if (wallData.center) {
      wallEntity.center = wallData.center;
    }
    if (wallData.startPoint && wallData.endPoint) {
      wallEntity.startPoint = wallData.startPoint;
      wallEntity.endPoint = wallData.endPoint;
    }
    if (wallData.transform) {
      wallEntity.transform = wallData.transform;
    }
    if (wallData.length) {
      wallEntity.length = wallData.length;
    }
    if (wallData.thickness) {
      wallEntity.thickness = wallData.thickness;
    }
    
    this.addEntity(wallEntity);
    
    if (this.isContextReady()) {
      this.render(wallEntity);
    }

    return wallEntity;
  }

  /**
   * Tạo wall từ JSON data (khi load từ file)
   */
  createFromJson(rawData: any, rotation: number): WallEntity {
    const wallEntity = new WallEntity();
    
    // Deserialize từ rawData
    if (rawData.identifier) {
      wallEntity.identifier = rawData.identifier;
    }
    if (rawData.name) {
      wallEntity.name = rawData.name;
    }
    if (rawData.center) {
      wallEntity.center = rawData.center;
    }
    if (rawData.startPoint && rawData.endPoint) {
      wallEntity.startPoint = rawData.startPoint;
      wallEntity.endPoint = rawData.endPoint;
    }
    if (rawData.transform) {
      if (rawData.transform instanceof THREE.Matrix4) {
        wallEntity.transform = rawData.transform;
      } else if (Array.isArray(rawData.transform)) {
        wallEntity.transform.fromArray(rawData.transform);
      }
    }
    if (rawData.length) {
      wallEntity.length = rawData.length;
    }
    if (rawData.thickness) {
      wallEntity.thickness = rawData.thickness;
    }
    if (rawData.height) {
      wallEntity.height = rawData.height;
    }
    if (rawData.color) {
      wallEntity.color = rawData.color;
    }

    this.addEntity(wallEntity);
    
    if (this.isContextReady()) {
      this.render(wallEntity);
    }

    return wallEntity;
  }

  // ============================================================================
  // Rendering Context Setup
  // ============================================================================

  setRenderingContext(
    eventBus: EventBus,
    scale: number,
    konvaGroup: Konva.Group,
    konvaLayer: Konva.Layer
  ): void {
    super.setRenderingContext(eventBus, scale, konvaGroup, konvaLayer);
  }

  // ============================================================================
  // Override render để setup node handlers
  // ============================================================================

  render(entity: WallEntity): void {
    super.render(entity);
    
    // Setup node handlers sau khi render
    if (entity.group) {
      setTimeout(() => {
        this.setupNodeEventHandlers(entity.group!, entity);
      }, 0);
    }
  }

  // ============================================================================
  // Node Drag Handlers
  // ============================================================================

  /**
   * Setup event handlers cho wall nodes (start và end nodes)
   */
  private setupNodeEventHandlers(
    wallGroup: Konva.Group,
    wall: WallEntity
  ): void {
    // Tìm start và end nodes
    const startNode = wallGroup.findOne(`#${wall.identifier}_wall_node_start`) as Konva.Rect;
    const endNode = wallGroup.findOne(`#${wall.identifier}_wall_node_end`) as Konva.Rect;
    
    if (startNode) {
      // Remove existing handlers to avoid duplicates
      startNode.off('dragstart');
      startNode.off('dragmove');
      startNode.off('dragend');

      startNode.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragStart(e, wall, true);
      });

      startNode.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragMove(e, wall, true);
      });

      startNode.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragEnd(e, wall, true);
      });
    }

    if (endNode) {
      // Remove existing handlers to avoid duplicates
      endNode.off('dragstart');
      endNode.off('dragmove');
      endNode.off('dragend');

      endNode.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragStart(e, wall, false);
      });

      endNode.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragMove(e, wall, false);
      });

      endNode.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragEnd(e, wall, false);
      });
    }
  }

  /**
   * Handle node drag start event
   */
  private handleNodeDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    wall: WallEntity,
    isStart: boolean
  ): void {
    const nodePoint = isStart ? wall.startPoint : wall.endPoint;
    
    // Lưu state để dùng trong drag move và drag end
    const nodeId = `${wall.identifier}_${isStart ? 'start' : 'end'}`;
    this.nodeDragState.set(nodeId, {
      isStart,
      initialPoint: { ...nodePoint }
    });

    console.log('[WallHandler.handleNodeDragStart] Node drag started:', {
      nodeId,
      isStart,
      initialPoint: nodePoint
    });
  }

  /**
   * Handle node drag move event
   */
  private handleNodeDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    wall: WallEntity,
    isStart: boolean
  ): void {
    const nodeId = `${wall.identifier}_${isStart ? 'start' : 'end'}`;
    const dragState = this.nodeDragState.get(nodeId);
    if (!dragState) {
      console.warn(`[WallHandler.handleNodeDragMove] No drag state for node: ${nodeId}`);
      return;
    }

    const rect = e.target as Konva.Rect;
    
    // Lấy currentPosition của rect (local position relative to wall group)
    const nodeLocalPos = rect.position();
    
    // Update trực tiếp vào wallLine.points()
    // Nếu drag start node: update điểm đầu [x, y, ...]
    // Nếu drag end node: update điểm cuối [..., x, y]
    this.updateWallLineDuringDrag(wall, isStart, nodeLocalPos);

    console.log('[WallHandler.handleNodeDragMove] Line updated:', {
      nodeId,
      isStart,
      nodeLocalPos
    });
  }

  /**
   * Handle node drag end event
   */
  private handleNodeDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    wall: WallEntity,
    isStart: boolean
  ): void {
    const nodeId = `${wall.identifier}_${isStart ? 'start' : 'end'}`;
    const dragState = this.nodeDragState.get(nodeId);
    if (!dragState) {
      console.warn(`[WallHandler.handleNodeDragEnd] No drag state for node: ${nodeId}`);
      return;
    }

    const rect = e.target as Konva.Rect;
    const nodePosition = rect.position();
    
    // Get current group position (có thể đã thay đổi trong dragmove, nhưng group chưa update)
    const currentGroupX = wall.group?.x() || wall.center.x;
    const currentGroupY = wall.group?.y() || wall.center.y;

    // Convert từ local coordinates sang world coordinates
    const worldPoint: Point2D = {
      x: currentGroupX + nodePosition.x,
      y: currentGroupY + nodePosition.y
    };

    // Final update: update startPoint hoặc endPoint
    if (isStart) {
      wall.startPoint = worldPoint;
    } else {
      wall.endPoint = worldPoint;
    }

    // Recalculate wall properties (center, length, rotation)
    this.updateWallFromPoints(wall);

    // Update visual: update group position, line, và node positions
    this.updateWallVisual(wall);

    // Update transform
    const angleRad = Math.atan2(wall.endPoint.y - wall.startPoint.y, wall.endPoint.x - wall.startPoint.x);
    const transform = new THREE.Matrix4();
    transform.makeRotationY(angleRad);
    transform.setPosition(wall.center.x, 0, -wall.center.y);
    wall.transform = transform;
    wall.rotation = (angleRad * 180) / Math.PI;

    // Xóa state
    this.nodeDragState.delete(nodeId);

    // Emit event
    this.eventBus?.emit('wall-node-dragged', {
      wallId: wall.identifier,
      isStart,
      newStartPoint: wall.startPoint,
      newEndPoint: wall.endPoint,
      newCenter: wall.center,
      newLength: wall.length,
    });

    console.log('[WallHandler.handleNodeDragEnd] Wall drag completed:', {
      nodeId,
      isStart,
      startPoint: wall.startPoint,
      endPoint: wall.endPoint,
      center: wall.center,
      length: wall.length
    });
  }

  /**
   * Update wall properties từ startPoint và endPoint
   */
  private updateWallFromPoints(wall: WallEntity): void {
    // Recalculate center
    wall.center = {
      x: (wall.startPoint.x + wall.endPoint.x) / 2,
      y: (wall.startPoint.y + wall.endPoint.y) / 2
    };

    // Recalculate length
    wall.length = Math.sqrt(
      (wall.endPoint.x - wall.startPoint.x) ** 2 + (wall.endPoint.y - wall.startPoint.y) ** 2
    );

    // Recalculate rotation
    const angleRad = Math.atan2(wall.endPoint.y - wall.startPoint.y, wall.endPoint.x - wall.startPoint.x);
    wall.rotation = (angleRad * 180) / Math.PI;
  }

  /**
   * Update wall visual (line và nodes positions)
   * Dùng trong drag end
   */
  private updateWallVisual(wall: WallEntity): void {
    if (!wall.group) return;

    // Update line points
    const wallLine = wall.group.findOne(`#${wall.identifier}_wall_line`) as Konva.Line;
    if (wallLine) {
      const localStartX = wall.startPoint.x - wall.center.x;
      const localStartY = wall.startPoint.y - wall.center.y;
      const localEndX = wall.endPoint.x - wall.center.x;
      const localEndY = wall.endPoint.y - wall.center.y;
      wallLine.points([localStartX, localStartY, localEndX, localEndY]);
    }

    // Update node positions
    const startNode = wall.group.findOne(`#${wall.identifier}_wall_node_start`) as Konva.Rect;
    const endNode = wall.group.findOne(`#${wall.identifier}_wall_node_end`) as Konva.Rect;
    
    if (startNode) {
      const localStartX = wall.startPoint.x - wall.center.x;
      const localStartY = wall.startPoint.y - wall.center.y;
      const nodeSize = (wall.nodeRadius * 2) / wall.scale;
      startNode.x(localStartX - nodeSize / 2);
      startNode.y(localStartY - nodeSize / 2);
    }

    if (endNode) {
      const localEndX = wall.endPoint.x - wall.center.x;
      const localEndY = wall.endPoint.y - wall.center.y;
      const nodeSize = (wall.nodeRadius * 2) / wall.scale;
      endNode.x(localEndX - nodeSize / 2);
      endNode.y(localEndY - nodeSize / 2);
    }

    // Update group position (center)
    wall.group.x(wall.center.x);
    wall.group.y(wall.center.y);

    // Batch draw
    this.konvaLayer?.batchDraw();
  }

  /**
   * Update wall line during drag: update trực tiếp vào line points
   * Nếu drag start node: update điểm đầu [x, y, x2, y2]
   * Nếu drag end node: update điểm cuối [x1, y1, x, y]
   */
  private updateWallLineDuringDrag(
    wall: WallEntity,
    isStart: boolean,  // true nếu drag start node, false nếu drag end node
    nodeLocalPos: Point2D  // Local position của node đang drag
  ): void {
    if (!wall.group) return;

    const wallLine = wall.group.findOne(`#${wall.identifier}_wall_line`) as Konva.Line;
    if (!wallLine) return;

    // Lấy current points của line
    const currentPoints = wallLine.points();
    
    // Update điểm tương ứng (start hoặc end)
    if (isStart) {
      // Drag start node: update điểm đầu [x, y, ...]
      currentPoints[0] = nodeLocalPos.x;
      currentPoints[1] = nodeLocalPos.y;
    } else {
      // Drag end node: update điểm cuối [..., x, y]
      currentPoints[2] = nodeLocalPos.x;
      currentPoints[3] = nodeLocalPos.y;
    }
    
    // Update line points
    wallLine.points(currentPoints);

    // Batch draw
    this.konvaLayer?.batchDraw();
  }

  // ============================================================================
  // Selection Management
  // ============================================================================

  clearSelection(): void {
    // Clear selectedIds
    this.selectedIds.clear();
    
    // Destroy transformer
    this.destroyTransformer();
    
    // Batch draw để update UI
    this.konvaLayer?.batchDraw();
    
    // Emit event để notify UI
    this.eventBus?.emit('entity-deselected', {
      entityId: null,
    });
  }

  // ============================================================================
  // Clear
  // ============================================================================

  clear(): void {
    super.clear();
  }
}

