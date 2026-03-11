// src/Optiframe/Handler/WallHandler.ts
import { StructureHandler } from './StructureHandler';
import { WallEntity, BaseEntity, PillarEntity } from '../Entity';
import Konva from 'konva';
import { Point2D, MathUtils } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { Category, StructureItem, BaseItem } from '../../Services';
import { WALL_COLOR } from '../Entity/WallEntity';
import { WallType } from '../Types';
import { convertEntityToJson } from '../Utils/TypeUtils';
import { RoomHandler } from './RoomHandler';
import * as THREE from 'three';
import { v4 as uuidv4 } from 'uuid';
import { LineEq } from './DimensionHandler';


/**
 * Handler cho WallEntity
 * Kế thừa từ StructureHandler (abstract class)
 * Xử lý tạo WallEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class WallHandler extends StructureHandler<WallEntity> {
  private static instance: WallHandler | null = null;
  // State để track node dragging
  private nodeDragState: Map<string, { isStart: boolean; initialPoint: Point2D; originPoint: Point2D }> = new Map();
  // State để track khi đang rotate
  private isRotating: boolean = false;

  private hRefLine: Konva.Line | null = null;
  private vRefLine: Konva.Line | null = null;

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

  getAllEntities(): WallEntity[] {
    return this.entities.getAll() as WallEntity[];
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
    wallEntity.object_id = uuidv4();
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
  // Override setupStructureEventHandlers to add snap logic for wall
  // ============================================================================

  /**
   * Override setupStructureEventHandlers để thêm snap logic cho wall khi drag
   */
  protected setupStructureEventHandlers(group: Konva.Group, entity: WallEntity): void {
    group.off('click');
    group.off('dragstart');
    group.off('dragmove');
    group.off('dragend');
    group.off('contextmenu');
    group.off('mousedown');
    group.off('dblclick');

    // Enable dragging for wall (similar to FacilityHandler)
    group.draggable(true);

    // [SNAP] Capture snapHandler reference before using in callback
    const snapHandler = this.snapHandler;

    // [SNAP] Set dragBoundFunc để snap wall đến điểm grid gần nhất (similar to FacilityHandler)
    group.dragBoundFunc((pos) => {
      // [ROTATION] Nếu đang rotate thì TẮT snap để di chuyển tự do
      if (this.isRotating) {
        console.log('[WALL ROTATION] Đang ROTATE - KHÔNG snap, di chuyển tự do');
        return pos;
      }

      // Check if snapHandler exists and snap is enabled
      if (!snapHandler || !snapHandler.canSnap()) {
        if (!snapHandler) {
          console.log('[WALL SNAP] SnapHandler not initialized, free movement');
        }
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

      // Wall snap by center point (không cần width/height vì wall snap theo tâm)
      const snappedPos = snapHelperInstance.applySnapWithStageTransform(
        pos,
        stage,
        'wall',  // Category để SnapHelper biết snap theo logic wall
        undefined  // Không cần options vì wall snap trực tiếp theo center
      );

      console.log('[WALL SNAP] Snapping wall', {
        wallId: entity.identifier,
        originalPos: pos,
        snappedPos: snappedPos,
        length: entity.length,
        deltaX: (snappedPos.x - pos.x).toFixed(2),
        deltaY: (snappedPos.y - pos.y).toFixed(2)
      });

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

      // [SNAP] Set dragBoundFunc để snap node
      startNode.dragBoundFunc((pos) => {
        return this.calculateNodeSnapPosition(startNode, pos, wall, true);
      });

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

      // [SNAP] Set dragBoundFunc để snap node
      endNode.dragBoundFunc((pos) => {
        return this.calculateNodeSnapPosition(endNode, pos, wall, false);
      });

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
    const originPoint = isStart ? wall.endPoint : wall.startPoint;

    // Lưu state để dùng trong drag move và drag end
    const nodeId = `${wall.identifier}_${isStart ? 'start' : 'end'}`;
    this.nodeDragState.set(nodeId, {
      isStart,
      initialPoint: { ...nodePoint },
      originPoint: { ...originPoint }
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

    // Khi dragBoundFunc chạy, rect.getAbsolutePosition() có thể chưa update ngay. 
    // Tuy nhiên evt.target sẽ mang pos hiện tại. Ta lấy worldPos từ getAbsolutePosition để vẽ lại line
    const nodeWorldPos = rect.getAbsolutePosition();

    // Lấy transform nghịch đảo của group để chuyển đổi worldPos thành local pos hiển thị line
    const transform = wall.group?.getAbsoluteTransform().copy().invert();
    const nodeLocalPos = transform ? transform.point(nodeWorldPos) : rect.position();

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
    const stage = rect.getStage();
    const stageScale = stage?.scaleX() || 1;
    const stagePos = stage?.position() || { x: 0, y: 0 };

    // Điểm dứt drag cuối cùng nằm ở tọa độ màn hình, phải đẩy ngược về World Pixels (unscaled)
    const stagePoint = rect.getAbsolutePosition();
    const worldPixels = {
      x: (stagePoint.x - stagePos.x) / stageScale,
      y: (stagePoint.y - stagePos.y) / stageScale
    };

    // Đổi World Pixels -> sang hệ Local Meters của Data (chia cho 100)
    const finalMeters = this.snapHandler.convertToLocalCoordinates(worldPixels);

    // Cực kỳ quan trọng: Do Y màn hình hướng xuống, nhưng Data lưu Y là -Z hệ toạ độ 3D. Cần đảo dấu!
    finalMeters.y = -finalMeters.y;

    // Final update: update startPoint hoặc endPoint
    if (isStart) {
      wall.startPoint = finalMeters;
    } else {
      wall.endPoint = finalMeters;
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

    this.hideReferenceLines();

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

    // Update group position (center)
    wall.group.x(wall.center.x);
    wall.group.y(wall.center.y);
    wall.group.rotation(wall.rotation || 0);

    // Update line points - NOW relative to rotated group
    // Points should be flat: [-length/2, 0, length/2, 0]
    const wallLine = wall.group.findOne(`#${wall.identifier}_wall_line`) as Konva.Line;
    if (wallLine) {
      const halfLength = wall.length / 2;
      wallLine.points([-halfLength, 0, halfLength, 0]);
      // Reset line transform if it was changed by transformer
      wallLine.position({ x: 0, y: 0 });
      wallLine.rotation(0);
      wallLine.scale({ x: 1, y: 1 });
    }

    // Update node positions - also relative to rotated group
    const startNode = wall.group.findOne(`#${wall.identifier}_wall_node_start`) as Konva.Rect;
    const endNode = wall.group.findOne(`#${wall.identifier}_wall_node_end`) as Konva.Rect;

    const halfLength = wall.length / 2;

    if (startNode) {
      const nodeSize = (wall.nodeRadius * 2) / wall.scale;
      startNode.x(-halfLength);
      startNode.y(0);
    }

    if (endNode) {
      const nodeSize = (wall.nodeRadius * 2) / wall.scale;
      endNode.x(halfLength);
      endNode.y(0);
    }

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
  // Node Drag Snapping System
  // ============================================================================

  private calculateNodeSnapPosition(node: Konva.Rect, pos: Point2D, wall: WallEntity, isStart: boolean): Point2D {
    const stage = node.getStage();
    if (!stage) return pos;

    const snapHandler = this.snapHandler;
    if (!snapHandler || !snapHandler.canSnap()) return pos;

    const nodeId = `${wall.identifier}_${isStart ? 'start' : 'end'}`;
    const dragState = this.nodeDragState.get(nodeId);
    if (!dragState) return pos;

    // pos passed by dragBoundFunc is the absolute Stage position (screen pixels including pan & zoom)
    const stageScale = stage.scaleX();
    const stagePos = stage.position();
    const currentWorldPos = {
      x: (pos.x - stagePos.x) / stageScale,
      y: (pos.y - stagePos.y) / stageScale
    };

    const originPoint = dragState.originPoint; // true static end/start in Meters (negative Y)
    // IMPORTANT: Data of the wall is using 3D inverted Z-axis for its Y coordinates.
    // Hence we negate the originPoint.y to correctly match the mouse pixel coordinates on the screen.
    const worldOrigin = snapHandler.convertToWorldCoordinates({
      x: originPoint.x,
      y: -originPoint.y
    }); // to World Pixels

    this.hideReferenceLines();

    let resultWorldPos = { ...currentWorldPos };
    let isWallSnapped = false;
    let isAxisSnapped = false;
    let isAxisXSnapped = false;
    let isAxisYSnapped = false;

    // The thresholds are now evaluated in World Pixels
    const AXIS_SNAP_THRESHOLD = 20 / stageScale; // scale dynamic threshold
    const WALL_SNAP_THRESHOLD = 40 / stageScale;

    // 1. Wall-to-Wall Snap
    let bestWallDist = WALL_SNAP_THRESHOLD;
    let bestSegment: { start: Point2D, end: Point2D } | null = null;
    let wallSnapPoint: Point2D | null = null;

    const otherWalls = this.getAllEntities().filter(w => w.identifier !== wall.identifier && w.isVisible);
    for (const w of otherWalls) {
      const wStartWorld = snapHandler.convertToWorldCoordinates({
        x: w.startPoint.x,
        y: -w.startPoint.y
      });
      const wEndWorld = snapHandler.convertToWorldCoordinates({
        x: w.endPoint.x,
        y: -w.endPoint.y
      });
      const p = this.projectPointOntoSegment(currentWorldPos, wStartWorld, wEndWorld);
      if (p) {
        const dist = Math.sqrt(Math.pow(currentWorldPos.x - p.x, 2) + Math.pow(currentWorldPos.y - p.y, 2));
        if (dist < bestWallDist) {
          bestWallDist = dist;
          bestSegment = { start: wStartWorld, end: wEndWorld };
          wallSnapPoint = p;
        }
      }
    }

    if (bestSegment && wallSnapPoint) {
      isWallSnapped = true;

      // Lấy Grid Snap của toạ độ chuột, sau đó chiếu (project) điểm đó lên bề mặt tường
      let gridSnapped = { ...currentWorldPos };
      const snapHelperInstance = snapHandler.getSnapHelper();
      if (snapHelperInstance) {
        const snapped = snapHelperInstance.findNearestSnapPoint(
          currentWorldPos,
          snapHelperInstance.currentGridSpacing,
          'wall'
        );
        if (snapped) gridSnapped = snapped;
      }

      // 1. Uu tiên hít giao điểm Reference Line lên mặt tường
      let axisProjected: Point2D | null = null;
      const snapXOrigin = Math.abs(currentWorldPos.x - worldOrigin.x) < AXIS_SNAP_THRESHOLD ? { x: worldOrigin.x, y: currentWorldPos.y } : null;
      const snapYOrigin = Math.abs(currentWorldPos.y - worldOrigin.y) < AXIS_SNAP_THRESHOLD ? { x: currentWorldPos.x, y: worldOrigin.y } : null;

      if (snapXOrigin || snapYOrigin) {
        if (snapXOrigin) {
          const dx = bestSegment.end.x - bestSegment.start.x;
          const dy = bestSegment.end.y - bestSegment.start.y;
          if (Math.abs(dx) > 0.001) {
            const t = (snapXOrigin.x - bestSegment.start.x) / dx;
            if (t >= 0 && t <= 1) {
              const intersectionY = bestSegment.start.y + t * dy;
              // Khoảnh cách đo dọc theo tường chứ không lấy trung tâm chuột chiếu vuông góc làm mất hít
              const distToWallHit = Math.sqrt(Math.pow(snapXOrigin.x - wallSnapPoint.x, 2) + Math.pow(intersectionY - wallSnapPoint.y, 2));
              if (distToWallHit < WALL_SNAP_THRESHOLD * 2) {
                axisProjected = { x: snapXOrigin.x, y: intersectionY };
                isAxisXSnapped = true;
              }
            }
          }
        }
        if (snapYOrigin && !axisProjected) {
          const dx = bestSegment.end.x - bestSegment.start.x;
          const dy = bestSegment.end.y - bestSegment.start.y;
          if (Math.abs(dy) > 0.001) {
            const t = (snapYOrigin.y - bestSegment.start.y) / dy;
            if (t >= 0 && t <= 1) {
              const intersectionX = bestSegment.start.x + t * dx;
              const distToWallHit = Math.sqrt(Math.pow(intersectionX - wallSnapPoint.x, 2) + Math.pow(snapYOrigin.y - wallSnapPoint.y, 2));
              if (distToWallHit < WALL_SNAP_THRESHOLD * 2) {
                axisProjected = { x: intersectionX, y: snapYOrigin.y };
                isAxisYSnapped = true;
              }
            }
          }
        }
      }

      const gridProjected = this.projectPointOntoSegment(gridSnapped, bestSegment.start, bestSegment.end);
      resultWorldPos = axisProjected || gridProjected || wallSnapPoint;
    }
    // 2. Axis Snap
    else {
      const dx = Math.abs(currentWorldPos.x - worldOrigin.x);
      const dy = Math.abs(currentWorldPos.y - worldOrigin.y);

      if (dx < AXIS_SNAP_THRESHOLD || dy < AXIS_SNAP_THRESHOLD) {
        isAxisSnapped = true;
        if (dx < dy) {
          // Snap Vertical (Lock X to origin)
          resultWorldPos.x = worldOrigin.x;
          resultWorldPos.y = currentWorldPos.y;
        } else {
          // Snap Horizontal (Lock Y to origin)
          resultWorldPos.y = worldOrigin.y;
          resultWorldPos.x = currentWorldPos.x;
        }
      }
    }

    // 3. Grid Snap áp cho điểm hiện tại (trực tiếp trên world pixels)
    if (!isWallSnapped) {
      const snapHelperInstance = snapHandler.getSnapHelper();
      if (snapHelperInstance) {
        const snappedGridPos = snapHelperInstance.findNearestSnapPoint(
          resultWorldPos,
          snapHelperInstance.currentGridSpacing,
          'wall'
        );
        if (snappedGridPos) {
          resultWorldPos = snappedGridPos;
        }
      }
    }

    // Bẻ lại toạ độ trục nếu Grid Snap làm sai lệch vị trí đường gióng
    if (isAxisSnapped && !isWallSnapped) {
      const dx = Math.abs(currentWorldPos.x - worldOrigin.x);
      const dy = Math.abs(currentWorldPos.y - worldOrigin.y);
      if (dx < dy) {
        resultWorldPos.x = worldOrigin.x;
      } else {
        resultWorldPos.y = worldOrigin.y;
      }
    }

    // Update Reference Lines
    this.updateReferenceLines(resultWorldPos, worldOrigin, isAxisSnapped || isAxisXSnapped || isAxisYSnapped);

    // Convert back to Absolute Stage coordinate
    return {
      x: resultWorldPos.x * stageScale + stagePos.x,
      y: resultWorldPos.y * stageScale + stagePos.y
    };
  }

  private projectPointOntoSegment(p: Point2D, start: Point2D, end: Point2D): Point2D | null {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return null;

    let t = ((p.x - start.x) * dx + (p.y - start.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return {
      x: start.x + t * dx,
      y: start.y + t * dy
    };
  }

  private updateReferenceLines(currentWorldPos: Point2D, worldOrigin: Point2D, show: boolean) {
    const stageScale = this.konvaGroup?.getStage()?.scaleX() || 1;

    if (!this.hRefLine && this.konvaGroup) {
      this.hRefLine = new Konva.Line({
        stroke: '#4ade80', strokeWidth: 2 / stageScale,
        dash: [4 / stageScale, 4 / stageScale], listening: false, visible: false
      });
      // Thêm vào background layer hoặc tương đương để hiện phía sau
      this.konvaLayer?.add(this.hRefLine);
    }
    if (!this.vRefLine && this.konvaGroup) {
      this.vRefLine = new Konva.Line({
        stroke: '#4ade80', strokeWidth: 2 / stageScale,
        dash: [4 / stageScale, 4 / stageScale], listening: false, visible: false
      });
      this.konvaLayer?.add(this.vRefLine);
    }

    if (show && this.hRefLine && this.vRefLine) {
      this.hRefLine.strokeWidth(2 / stageScale);
      this.hRefLine.dash([4 / stageScale, 4 / stageScale]);
      this.vRefLine.strokeWidth(2 / stageScale);
      this.vRefLine.dash([4 / stageScale, 4 / stageScale]);

      const isVertical = Math.abs(currentWorldPos.x - worldOrigin.x) < 0.01;
      const isHorizontal = Math.abs(currentWorldPos.y - worldOrigin.y) < 0.01;

      // Kéo đường từ điểm gốc đến vô tận
      if (isVertical) {
        this.vRefLine.points([worldOrigin.x, -100000, currentWorldPos.x, 100000]);
        this.vRefLine.visible(true);
        this.hRefLine.visible(false);
      } else if (isHorizontal) {
        this.hRefLine.points([-100000, worldOrigin.y, 100000, currentWorldPos.y]);
        this.hRefLine.visible(true);
        this.vRefLine.visible(false);
      } else {
        this.vRefLine.visible(false);
        this.hRefLine.visible(false);
      }
    } else {
      this.hideReferenceLines();
    }
  }

  private hideReferenceLines() {
    if (this.hRefLine) this.hRefLine.visible(false);
    if (this.vRefLine) this.vRefLine.visible(false);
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
  // Wall Interaction & Transformer
  // ============================================================================

  /**
   * Override handleDragStart to add wall-specific logic and logging
   */
  protected handleDragStart(e: Konva.KonvaEventObject<DragEvent>, entity: WallEntity): void {
    if (!this.selectionEnabled) {
      e.evt.preventDefault();
      return;
    }

    const wallGroup = e.target as Konva.Group;
    const wallEntity = this.entities.items.find((w) => w.identifier === entity.identifier);

    if (wallEntity) {
      // Backup state for undo/redo
      this.backupState = {
        entity: {
          position: { ...wallEntity.center },
          rotation: wallEntity.rotation || 0,
          dimensions: {
            width: 0,
            height: 0
          }
        },
        groupAttrs: wallGroup.toObject().attrs,
        childrenAttrs: wallGroup.getChildren().map(child => child.toObject().attrs)
      };

      console.log('[WALL DRAG START]', {
        wallId: wallEntity.identifier,
        startCenter: wallEntity.center,
        startRotation: wallEntity.rotation,
        startPoint: wallEntity.startPoint,
        endPoint: wallEntity.endPoint,
        length: wallEntity.length
      });
    }

    wallGroup.setAttr('startPos', { x: wallGroup.x(), y: wallGroup.y() });
  }

  /**
   * Override handleDragMove to add wall-specific logic and logging
   */
  protected handleDragMove(e: Konva.KonvaEventObject<DragEvent>, entity: WallEntity): void {
    const wallGroup = e.target as Konva.Group;

    // Detect room containment during drag
    const mousePoint = this.getMousePointFromEvent(e);
    if (mousePoint) {
      this.detectEntityContainment(mousePoint, entity);
    }

    // console.log('[WALL DRAG MOVE]', {
    //   wallId: entity.identifier,
    //   currentCenter: { x: wallGroup.x(), y: wallGroup.y() },
    //   rotation: wallGroup.rotation()
    // });
  }

  /**
   * Override handleDragEnd to add wall-specific logic and logging
   */
  protected handleDragEnd(e: Konva.KonvaEventObject<DragEvent>, entity: WallEntity): void {
    const wallGroup = e.target as Konva.Group;
    const wallEntity = this.entities.items.find((w) => w.identifier === entity.identifier);

    if (!wallEntity) return;

    // Get new position from group
    const newCenter = { x: wallGroup.x(), y: wallGroup.y() };
    const newRotation = wallGroup.rotation();

    // Calculate delta movement
    const deltaX = newCenter.x - wallEntity.center.x;
    const deltaY = newCenter.y - wallEntity.center.y;

    // Update wall center
    wallEntity.center = newCenter;
    wallEntity.rotation = newRotation;

    // Update startPoint and endPoint based on delta movement
    wallEntity.startPoint = {
      x: wallEntity.startPoint.x + deltaX,
      y: wallEntity.startPoint.y + deltaY
    };
    wallEntity.endPoint = {
      x: wallEntity.endPoint.x + deltaX,
      y: wallEntity.endPoint.y + deltaY
    };

    // Update transform matrix
    const angleRad = Math.atan2(
      wallEntity.endPoint.y - wallEntity.startPoint.y,
      wallEntity.endPoint.x - wallEntity.startPoint.x
    );
    const transform = new THREE.Matrix4();
    transform.makeRotationY(angleRad);
    transform.setPosition(wallEntity.center.x, 0, -wallEntity.center.y);
    wallEntity.transform = transform;

    // Detect containment with mouse point
    const mousePoint = this.getMousePointFromEvent(e);
    if (mousePoint) {
      this.detectEntityContainment(mousePoint, wallEntity);
    }

    // Commit command for undo/redo
    if (this.backupState) {
      this.commitTransformCommand(wallEntity, wallGroup, null);
    }

    // Emit events
    this.emitDataChangedEvent(wallEntity.id, wallEntity);

    const roomHandler = RoomHandler.getInstance();
    const roomEntity = roomHandler?.findRoomContainingPoint(newCenter.x, newCenter.y);
    const nextContainerId = roomEntity?.identifier ?? null;

    this.emitMovedEvent(
      wallEntity.identifier,
      newCenter.x,
      newCenter.y,
      newRotation,
      wallEntity,
      nextContainerId
    );

    console.log('[WALL DRAG END]', {
      wallId: wallEntity.identifier,
      newCenter: wallEntity.center,
      newRotation: wallEntity.rotation,
      newStartPoint: wallEntity.startPoint,
      newEndPoint: wallEntity.endPoint,
      deltaMovement: { x: deltaX, y: deltaY },
      containerId: nextContainerId,
      wallData: convertEntityToJson(wallEntity)
    });
  }

  protected handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>, entity: WallEntity): void {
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

  protected handleClick(e: Konva.KonvaEventObject<MouseEvent>, entity: WallEntity): void {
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

  protected _updateTransformer(): void {
    this.destroyTransformer();
    if (this.selectedIds.size === 1) {
      const entityId = this.selectedIds.values().next().value;
      if (!entityId) return;

      const entity = this.entities.getByIdentifier(entityId);
      if (!entity) return;

      // Only apply transformer for INTERNAL walls (newly drawn)
      if (entity.wallType !== WallType.INTERNAL) {
        return;
      }

      if (entity.group) {
        // Find the wall line inside the group
        const wallLine = entity.group.findOne(`#${entity.identifier}_wall_line`);
        if (wallLine) {
          // Transformer removed as per requirement, nodes will handle resizing
          // this.createTransformer(wallLine as Konva.Line, entity);
        }
      }
    }

    this.konvaLayer?.batchDraw();
  }

  protected createTransformer(
    targetData: Konva.Line,
    entity: WallEntity
  ): void {
    // Capture snapHandler reference for use in anchorDragBoundFunc (giống Room)
    const snapHandler = this.snapHandler;

    this.transformer = new Konva.Transformer({
      nodes: [targetData],
      keepRatio: false,
      enabledAnchors: ['middle-left', 'middle-right'], // Only allowing length change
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
          console.log('[WALL ROTATION] anchorDragBoundFunc called nhưng đang ROTATE - KHÔNG snap');
          return newAbsPos;
        }

        console.log('[WALL RESIZE] Đang kéo anchor để RESIZE - CÓ snap');

        // Apply snap when dragging resize anchors
        if (!snapHandler || !snapHandler.canSnap()) {
          return newAbsPos;
        }

        // newAbsPos is already in pixels (world coordinates), apply snap directly
        const snappedPos = snapHandler.applySnap(newAbsPos, 'wall');
        console.log('[WALL RESIZE] Snapping anchor:', {
          original: newAbsPos,
          snapped: snappedPos,
          delta: { x: snappedPos.x - newAbsPos.x, y: snappedPos.y - newAbsPos.y }
        });
        return snappedPos;
      },
    });

    // Detect rotation start
    this.transformer.on('transformstart', () => {
      // Check if đang rotate hay resize bằng cách kiểm tra activeAnchor
      const activeAnchor = this.transformer?.getActiveAnchor();

      // DEBUG: Log để xem activeAnchor thực sự là gì
      console.log('[WALL TRANSFORM] transformstart - activeAnchor:', activeAnchor, 'type:', typeof activeAnchor);

      // Check nhiều tên có thể cho rotation anchor
      if (activeAnchor === 'rotater' || activeAnchor === 'rotate' || !activeAnchor) {
        this.isRotating = true;
        console.log('[WALL ROTATION] BẮT ĐẦU ROTATE - Snap bị TẮT', { activeAnchor });
      } else {
        this.isRotating = false;
        console.log('[WALL RESIZE] BẮT ĐẦU RESIZE - Snap BẬT', { anchor: activeAnchor });
      }
    });

    // Detect rotation/transform end
    this.transformer.on('transformend', () => {
      if (this.isRotating) {
        console.log('[WALL ROTATION] KẾT THÚC ROTATE - Snap được BẬT lại');
        this.isRotating = false;
      } else {
        console.log('[WALL RESIZE] KẾT THÚC RESIZE');
      }
      this.handleTransformEnd(targetData, entity);
    });

    const layer = this.konvaLayer || this.konvaGroup?.getLayer();
    if (layer) {
      layer.add(this.transformer);
      this.transformer.moveToTop();
      layer.batchDraw();
    }
  }

  protected handleTransformEnd(line: Konva.Line, entity: WallEntity): void {
    // 1. Get the group (parent)
    const group = line.getParent() as Konva.Group;
    if (!group) return;

    // 2. Calculate the new World Transform of the LINE (Line Transform * Group Transform)
    // But wait, the transformer is attached to the Line, so the Line itself has changed its transform relative to the Group.
    // Also the Group might have its own position/rotation.
    // We need to calculate the new Start and End points in World Coordinates based on the Line's new transform AND Group's transform.

    // However, simpler approach:
    // The Line was originally from (x1, y1) to (x2, y2) in LOCAL group space.
    // After transform, it has new scale, rotation, position in LOCAL group space.
    // We need to map the new apparent start/end points back to World Space.

    // Points of line are [x1, y1, x2, y2]. Usually [ -L/2, 0, L/2, 0 ] or similar relative to center if generated that way.
    // Let's check createGroup in WallEntity.
    // localStartX = start - center (World to Local)
    // It constructs line using these local points.

    // Get the generic "points" of the line
    const points = line.points(); // [x1, y1, x2, y2]

    // Create vectors for start and end in LOCAL line space
    // (Actually the points are in Line's local space if Line has no transform, but Line MIGHT have transform now)
    const startVec = new Konva.Transform().point({ x: points[0], y: points[1] });
    const endVec = new Konva.Transform().point({ x: points[2], y: points[3] });

    // Apply Line's new transform (relative to Group)
    const lineTransform = line.getTransform();
    const startInGroup = lineTransform.point(startVec);
    const endInGroup = lineTransform.point(endVec);

    // Apply Group's transform (relative to World/Stage)
    const groupTransform = group.getAbsoluteTransform(); // Wait, Absolute is to Stage. 
    // We want World Coordinates (Stage coordinates usually / scale ?? No, Stage is World).
    // Wait, check coordinate system.
    // Entity properties (startPoint, endPoint) are in "Model" coordinates (usually same as Stage but might be scaled?).
    // In rendering `createGroup`, `x: this.center.x`. So Group is in Model Space.
    // But usually we convert to View Space?
    // `createGroup(scale)`... `x: this.center.x`. It uses `this.center.x`.
    // If `scale` is passed, does it scale positions?
    // `render` calls `createGroup(scale)`.
    // But `this.center.x` is used directly.
    // `wallLine` strokeWidth uses `thickness / scale`.
    // This suggests `this.center` is in Stage/View coordinates?
    // Or `this.center` is Model, and View is 1:1?
    // Let's verify `RoomHandler` logic or similar.
    // `startPoint` and `endPoint` are used to calc local points.
    // If `this.center` is used for `group.x`, then `group.x` is in the same unit as `this.center`.

    // So, `group.getTransform()` gives transform from Group Local to Parent (Layer/Stage).
    // So `startInWorld = group.getTransform().point(startInGroup)`.

    const startInWorld = group.getTransform().point(startInGroup);
    const endInWorld = group.getTransform().point(endInGroup);

    // 3. Update Entity Properties from new World Points

    // Calculate new Center
    const newCenterX = (startInWorld.x + endInWorld.x) / 2;
    const newCenterY = (startInWorld.y + endInWorld.y) / 2;

    entity.center = { x: newCenterX, y: newCenterY };

    // Calculate new Length
    const dx = endInWorld.x - startInWorld.x;
    const dy = endInWorld.y - startInWorld.y;
    const newLength = Math.sqrt(dx * dx + dy * dy);
    entity.length = newLength;

    // Calculate new Rotation
    // Math.atan2(dy, dx) is angle of vector.
    // Standard rotation is usually degrees.
    let newRotation = Math.atan2(dy, dx) * 180 / Math.PI;
    // Adjust if needed (Wall might be defined differently? Wall usually aligns with positive X?)
    // Standard Konva rotation 0 is positive X.
    entity.rotation = newRotation;

    // Update endpoints
    entity.startPoint = { x: startInWorld.x, y: startInWorld.y };
    entity.endPoint = { x: endInWorld.x, y: endInWorld.y };

    // 4. Update Transform Matrix
    const angleRad = (entity.rotation * Math.PI) / 180;
    const transform = new THREE.Matrix4();
    transform.makeRotationY(angleRad); // Check Y vs Z. In 2D plan, usually Y rotation corresponds to Plan Rotation.
    // WallEntity uses: `makeRotationY`.
    transform.setPosition(entity.center.x, 0, -entity.center.y); // Note the -y for Z specific logic often used
    entity.transform = transform;


    // 5. Reset Visuals
    // We have updated the Entity Data. Now we want to "Reset" the view to be clean.
    // i.e. The Group should move to new Center/Rotation, and Line should go back to default identity transform inside group.
    // Otherwise transforms stack up.

    // Reset Line Transform
    line.position({ x: 0, y: 0 });
    line.rotation(0);
    line.scale({ x: 1, y: 1 });

    // We need to update the points of the line to match new length (centered) or just redraw.
    // `updateWallVisual` usually redraws/updates points?
    // Let's check `updateWallVisual`.
    // If not available, we trigger re-render or update group attrs.

    // `calculateTwoWallEnds` might be redundant if we just set them, but good to ensure consistency.
    entity.calculateTwoWallEnds();

    this.updateWallVisual(entity); // This should reposition group and update line points

    // 6. Emit Events
    this.emitDataChangedEvent(entity.id, entity);
  }

  // ============================================================================
  // Override Event Emitters for Wall-Specific Events
  // ============================================================================

  /**
   * Override emitMovedEvent to emit wall-specific events with detailed wall data
   */
  protected emitMovedEvent(
    id: string,
    x: number,
    y: number,
    rotation: number,
    entity: WallEntity,
    containerId: string | null
  ): void {
    // Emit generic entity-moved event (for base system)
    this.eventBus?.emit('entity-moved', {
      id,
      x,
      y,
      rotation,
      entity: convertEntityToJson(entity),
      containerId
    });

    // Emit wall-specific moved event with full wall data
    this.eventBus?.emit('wall-moved', {
      wallId: id,
      center: { x, y },
      rotation,
      startPoint: entity.startPoint,
      endPoint: entity.endPoint,
      length: entity.length,
      thickness: entity.thickness,
      wallData: convertEntityToJson(entity),
      containerId
    });

    console.log('[WALL MOVED EVENT]', {
      wallId: id,
      center: { x, y },
      rotation,
      startPoint: entity.startPoint,
      endPoint: entity.endPoint,
      length: entity.length?.toFixed(2),
      containerId
    });
  }

  clear(): void {
    super.clear();
  }

  public intersect(wall1: LineEq, wall2: LineEq): { hit: boolean; pt?: Point2D } {
    // Tính định thức (Determinant) D
    const denom = wall1.A * wall2.B - wall2.A * wall1.B;

    // Nếu D = 0 (hoặc xấp xỉ 0 do sai số dấu phẩy động) thì 2 đường thẳng song song hoặc trùng nhau
    if (Math.abs(denom) < 1e-3) {
      return { hit: false };
    }

    // Áp dụng định lý Cramer để tìm x và y
    // Dx = B1*C2 - B2*C1
    const x = (wall1.B * wall2.C - wall2.B * wall1.C) / denom;

    // Dy = C1*A2 - C2*A1
    const y = (wall1.C * wall2.A - wall2.C * wall1.A) / denom;
    return { hit: true, pt: { x, y } };
  }
  public calculatePointDistance(point1: Point2D, point2: Point2D): number {
    return Math.sqrt(
      Math.pow(point1.x - point2.x, 2) +
      Math.pow(point1.y - point2.y, 2)
    );
  }

  updateConnectedWalls(wall1: WallEntity, wall2: WallEntity): { hit: boolean; pt?: Point2D, wall1: WallEntity, wall2: WallEntity, removeWallEntitys: WallEntity[], removePoints: Point2D[], addPoints?: Point2D[] | null, addWallEntitys?: WallEntity[] | null } {
    if (!wall1 || !wall2 || wall1.identifier === wall2.identifier) {
      return { hit: false, wall1, wall2, removeWallEntitys: [], removePoints: [] };
    }

    const wallEq1 = new LineEq(wall1.startPoint, wall1.endPoint);
    const wallEq2 = new LineEq(wall2.startPoint, wall2.endPoint);
    const intersectPoint = this.intersect(wallEq1, wallEq2);
    const isCollinear = this.checkIsCollinear(wall1, wall2, wallEq1, intersectPoint);
    const isStandaloneAndRoom = (!wall1.parentIdentifier && wall2.parentIdentifier) || (wall1.parentIdentifier && !wall2.parentIdentifier);

    if (isStandaloneAndRoom) {
      return this.mergeIntersectingStandaloneAndRoomWalls(wall1, wall2, intersectPoint.pt, isCollinear);
    }

    if (isCollinear) {
      return this.mergeCollinearWalls(wall1, wall2);
    }


    if (!intersectPoint.hit || !intersectPoint.pt) {
      return { hit: false, wall1, wall2, removeWallEntitys: [], removePoints: [] };
    }

    return this.mergeIntersectingWalls(wall1, wall2, intersectPoint.pt);
  }


  /**
   * Kiểm tra xem 2 đoạn tường có thẳng hàng vói nhau không.
   * Dùng cho việc ghép dồn các tường nối đuôi nhau thành một.
   */
  private checkIsCollinear(wall1: WallEntity, wall2: WallEntity, wallEq1: LineEq, intersectPoint: { hit: boolean; pt?: Point2D }): boolean {
    if (!intersectPoint.hit || !intersectPoint.pt) {
      // TH1: 2 đường thẳng song song hoặc trùng/thẳng hàng (denom <= 1e-9)
      const distToLine = Math.abs(wallEq1.A * wall2.startPoint.x + wallEq1.B * wall2.startPoint.y + wallEq1.C);
      return distToLine < 1e-2;
    }

    // TH2: Có điểm giao cắt. Kiểm tra xem điểm cắt và 2 mút ngoài cùng có tạo thành đường thẳng không.
    const validPt = intersectPoint.pt;
    const getFarPoint = (wall: WallEntity) => {
      const distStart = this.calculatePointDistance(wall.startPoint, validPt);
      const distEnd = this.calculatePointDistance(wall.endPoint, validPt);
      return distStart > distEnd ? wall.startPoint : wall.endPoint;
    };

    const wall1OtherPoint = getFarPoint(wall1);
    const wall2OtherPoint = getFarPoint(wall2);

    const lineOfOthers = new LineEq(wall1OtherPoint, wall2OtherPoint);
    const dist = Math.abs(lineOfOthers.A * validPt.x + lineOfOthers.B * validPt.y + lineOfOthers.C);
    return dist < 1e-2;
  }

  /**
   * Xử lý gom nhóm (merge) 2 tường thẳng hàng thành 1 bức tường duy nhất.
   */
  private mergeCollinearWalls(wall1: WallEntity, wall2: WallEntity) {
    const points = [wall1.startPoint, wall1.endPoint, wall2.startPoint, wall2.endPoint];
    let maxDist = 0;
    let p1 = points[0];
    let p2 = points[1];

    // Tìm 2 điểm xa nhất trong 4 đầu mút để làm điểm chốt mới
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const d = this.calculatePointDistance(points[i], points[j]);
        if (d > maxDist) {
          maxDist = d;
          p1 = points[i];
          p2 = points[j];
        }
      }
    }

    const oldPoints = [
      { ...wall1.startPoint }, { ...wall1.endPoint },
      { ...wall2.startPoint }, { ...wall2.endPoint }
    ];

    const connectedWallsAtOldPoints = this.getAllEntities().filter(w =>
      w.identifier !== wall1.identifier &&
      w.identifier !== wall2.identifier &&
      oldPoints.some(oldP => this.checkPointConnectToWall(oldP, w))
    );

    // Kéo giãn wall1
    wall1.startPoint = { x: p1.x, y: p1.y };
    wall1.endPoint = { x: p2.x, y: p2.y };
    this.updateWallFromPoints(wall1);

    const removeWallEntitys: WallEntity[] = [];
    connectedWallsAtOldPoints.forEach(w => {
      if (this.checkWallInsideWall(w, wall1) && !removeWallEntitys.find(rw => rw.identifier === w.identifier)) {
        removeWallEntitys.push(w);
      }
    });

    this.updateWallTransforms(wall1);
    removeWallEntitys.push(wall2);

    const newEndpoints = [{ x: p1.x, y: p1.y }, { x: p2.x, y: p2.y }];
    const removePoints = oldPoints.filter(op =>
      !newEndpoints.some(np => Math.abs(op.x - np.x) < 1e-2 && Math.abs(op.y - np.y) < 1e-2)
    );

    return { hit: true, pt: wall1.center, wall1, wall2, removeWallEntitys, removePoints };
  }



  /**
   * Nối tạo gọc giao nhau bình thường giữa 2 đoạn tường
   */
  private mergeIntersectingWalls(wall1: WallEntity, wall2: WallEntity, pt: Point2D) {
    const removePoints: Point2D[] = [];
    let addPoints: Point2D[] = [pt];
    const removeWallEntitys: WallEntity[] = [];
    const addWallEntitys: WallEntity[] = [];
    const isTwoWallReadyToConnect = this.checkWallReadyToConnect(wall1) && this.checkWallReadyToConnect(wall2);
    if (!isTwoWallReadyToConnect) {
      return { hit: false, pt, wall1, wall2, removeWallEntitys, removePoints, addPoint: null };
    }

    const connectWallToIntersection = (wall: WallEntity) => {
      const isStartReady = this.checkPointReadyToConnect(wall.startPoint, wall.identifier);
      const isEndReady = this.checkPointReadyToConnect(wall.endPoint, wall.identifier);

      let pointToUpdate: 'start' | 'end' | null = null;
      if (isStartReady && isEndReady) {
        const distStart = this.calculatePointDistance(wall.startPoint, pt);
        const distEnd = this.calculatePointDistance(wall.endPoint, pt);
        pointToUpdate = distStart < distEnd ? 'start' : 'end';
      } else if (this.isSamePoint(wall.startPoint, pt)) {
        return
      } else if (this.isSamePoint(wall.endPoint, pt)) {
        return
      } else if (isStartReady) {
        pointToUpdate = 'start';
      } else if (isEndReady) {
        pointToUpdate = 'end';
      } else {
        return;
      }
      const oldPoint = pointToUpdate === 'start' ? { ...wall.startPoint } : { ...wall.endPoint };
      removePoints.push(oldPoint);

      const connectedWallsAtOldPoint = this.getAllEntities().filter(w =>
        w.identifier !== wall1.identifier &&
        w.identifier !== wall2.identifier &&
        this.checkPointConnectToWall(oldPoint, w)
      );

      if (pointToUpdate === 'start') {
        wall.startPoint = { x: pt.x, y: pt.y };
      } else {
        wall.endPoint = { x: pt.x, y: pt.y };
      }

      this.updateWallFromPoints(wall);

      connectedWallsAtOldPoint.forEach(w => {
        if (this.checkWallInsideWall(w, wall) && !removeWallEntitys.find(rw => rw.identifier === w.identifier)) {
          removeWallEntitys.push(w);
        }
      });

      this.updateWallTransforms(wall);
    };

    if (this.isSamePoint(wall1.startPoint, pt)
      || this.isSamePoint(wall1.endPoint, pt)
      || this.isSamePoint(wall2.startPoint, pt)
      || this.isSamePoint(wall2.endPoint, pt)) {

      addPoints = [];
    }

    connectWallToIntersection(wall1);
    connectWallToIntersection(wall2);

    for (const wallEntity of removeWallEntitys) {
      this.removeEntity(wallEntity.identifier);
    }

    return { hit: true, pt, wall1, wall2, removeWallEntitys, removePoints, addPoints, addWallEntitys };
  }

  /**
   * Xử lý gom nhóm (merge) 2 tường (1 standalone và 1 room).
   */
  private mergeIntersectingStandaloneAndRoomWalls(wall1: WallEntity, wall2: WallEntity, intersectPt: Point2D | undefined, isCollinear: boolean) {
    const standaloneWall = !wall1.parentIdentifier ? wall1 : wall2;
    const roomWall = wall1.parentIdentifier ? wall1 : wall2;
    const roomEntity = wall1.parent ? wall1.parent : wall2.parent;
    const isScanData = wall1.isScanData || wall2.isScanData;

    if (isCollinear) {
      // if (this.checkWallInsideWall(standaloneWall, roomWall)) {
      //   // Tường standalone nằm trong tường của room
      //   const removeWallEntitys = [standaloneWall];
      //   this.removeEntity(standaloneWall.identifier);
      //   return { hit: true, pt: standaloneWall.center, wall1, wall2, removeWallEntitys, removePoints: [], addPoints: [], addWallEntitys: [] };
      // } else if (this.checkWallInsideWall(roomWall, standaloneWall)) {
      //   // Tường room nằm trong tường standalone
      //   const removeWallEntitys = [roomWall];
      //   const addWallEntitys = [standaloneWall];
      //   standaloneWall.parentIdentifier = roomWall.parentIdentifier;
      //   if (standaloneWall.group) {
      //     standaloneWall.group.destroy();
      //     standaloneWall.group = null;
      //   }
      //   const removePoints = [{ ...roomWall.startPoint }, { ...roomWall.endPoint }];
      //   const addPoints = [{ ...standaloneWall.startPoint }, { ...standaloneWall.endPoint }];
      //   this.removeEntity(roomWall.identifier);
      //   this.removeEntity(standaloneWall.identifier);
      //   standaloneWall.isRemoved = false;
      //   return { hit: true, pt: standaloneWall.center, wall1, wall2, removeWallEntitys, removePoints, addPoints, addWallEntitys };
      // } else {
      //   // Mở rộng room wall
      //   const points = [standaloneWall.startPoint, standaloneWall.endPoint, roomWall.startPoint, roomWall.endPoint];
      //   let maxDist = 0;
      //   let p1 = points[0];
      //   let p2 = points[1];

      //   for (let i = 0; i < points.length; i++) {
      //     for (let j = i + 1; j < points.length; j++) {
      //       const d = this.calculatePointDistance(points[i], points[j]);
      //       if (d > maxDist) {
      //         maxDist = d;
      //         p1 = points[i];
      //         p2 = points[j];
      //       }
      //     }
      //   }

      //   const oldStart = { ...roomWall.startPoint };
      //   const oldEnd = { ...roomWall.endPoint };

      //   roomWall.startPoint = { x: p1.x, y: p1.y };
      //   roomWall.endPoint = { x: p2.x, y: p2.y };
      //   this.updateWallFromPoints(roomWall);
      //   this.updateWallTransforms(roomWall);

      //   const removePoints = [oldStart, oldEnd];
      //   const addPoints = [{ ...roomWall.startPoint }, { ...roomWall.endPoint }];
      //   const removeWallEntitys = [standaloneWall];
      //   this.removeEntity(standaloneWall.identifier);

      //   return { hit: true, pt: roomWall.center, wall1, wall2, removeWallEntitys, removePoints, addPoints, addWallEntitys: [] };
      // }
    }

    if (!intersectPt) {
      return { hit: false, wall1, wall2, removeWallEntitys: [], removePoints: [] };
    }

    const pt = intersectPt;
    const removePoints: Point2D[] = [];
    let addPoints: Point2D[] = [];
    const removeWallEntitys: WallEntity[] = [];
    const addWallEntitys: WallEntity[] = [];

    const isTwoWallReadyToConnect = this.checkWallReadyToConnect(wall1) && this.checkWallReadyToConnect(wall2);
    if (!isTwoWallReadyToConnect) {
      return { hit: false, pt, wall1, wall2, removeWallEntitys, removePoints, addPoints: null, addWallEntitys: null };
    }



    const connectWallToIntersection = (wall: WallEntity, isRoomWall: boolean) => {
      let isStartReady = true
      let isEndReady = true
      if (wall.parentIdentifier) {
        isStartReady = this.checkPointReadyToConnect(wall.startPoint, wall.identifier);
        isEndReady = this.checkPointReadyToConnect(wall.endPoint, wall.identifier);
      }

      let pointToUpdate: 'start' | 'end' | null = null;
      if (isStartReady && isEndReady) {
        const distStart = this.calculatePointDistance(wall.startPoint, pt);
        const distEnd = this.calculatePointDistance(wall.endPoint, pt);
        pointToUpdate = distStart < distEnd ? 'start' : 'end';
      } else if (isStartReady) {
        pointToUpdate = 'start';
      } else if (isEndReady) {
        pointToUpdate = 'end';
      } else {
        return;
      }

      const oldPoint = pointToUpdate === 'start' ? { ...wall.startPoint } : { ...wall.endPoint };

      if (isRoomWall) {
        removePoints.push(oldPoint);
      }

      const connectedWallsAtOldPoint = this.getAllEntities().filter(w =>
        w.identifier !== wall1.identifier &&
        w.identifier !== wall2.identifier &&
        this.checkPointConnectToWall(oldPoint, w)
      );

      if (pointToUpdate === 'start') {
        wall.startPoint = { x: pt.x, y: pt.y };
      } else {
        wall.endPoint = { x: pt.x, y: pt.y };
      }

      this.updateWallFromPoints(wall);

      connectedWallsAtOldPoint.forEach(w => {
        if (this.checkWallInsideWall(w, wall) && !removeWallEntitys.find(rw => rw.identifier === w.identifier)) {
          removeWallEntitys.push(w);
        }
      });

      this.updateWallTransforms(wall);
    };

    connectWallToIntersection(standaloneWall, false);
    connectWallToIntersection(roomWall, true);

    // Tường standalone được assign parentIdentifier của room và gộp vào list
    standaloneWall.parentIdentifier = roomWall.parentIdentifier;
    standaloneWall.parent = roomEntity;
    standaloneWall.isScanData = isScanData;
    standaloneWall.wallType = roomWall.wallType;
    addWallEntitys.push(standaloneWall);

    const standaloneOtherPoint = this.isSamePoint(standaloneWall.startPoint, pt)
      ? standaloneWall.endPoint
      : standaloneWall.startPoint;

    addPoints = [{ ...pt }, { ...standaloneOtherPoint }];

    standaloneWall.isRemoved = false;
    standaloneWall.group?.destroy();
    standaloneWall.group = null;

    return { hit: true, pt, wall1, wall2, removeWallEntitys, removePoints, addPoints, addWallEntitys };
  }

  /**
   * Helper cập nhật matrix 3D và giao diện 2D
   */
  private updateWallTransforms(wall: WallEntity) {
    const angleRad = ((wall.rotation || 0) * Math.PI) / 180;
    const transform = new THREE.Matrix4();
    transform.makeRotationY(angleRad);
    transform.setPosition(wall.center.x, 0, -wall.center.y);
    wall.transform = transform;

    this.updateWallVisual(wall);
    this.emitDataChangedEvent(wall.id, wall);
  }

  checkPointConnectToWall(point: Point2D, wall: WallEntity): boolean {
    if (!wall.parentIdentifier) {
      return false;
    }
    return this.isSamePoint(wall.startPoint, point) || this.isSamePoint(wall.endPoint, point);
  }

  checkPointAlreadyConnectedToInvisible(point: Point2D, ignoreWallId?: string): WallEntity | null {
    const invisibleWalls = this.getAllEntities().filter((wall) => !wall.isVisible && wall.identifier !== ignoreWallId);
    return invisibleWalls.find((wall) => this.checkPointConnectToWall(point, wall)) || null;
  }

  checkPointAlreadyConnectedToVisibleWall(point: Point2D, ignoreWallId?: string): WallEntity | null {
    const walls = this.getAllEntities().filter((wall) => wall.isVisible && wall.identifier !== ignoreWallId && wall.parentIdentifier);
    return walls.find((wall) => this.checkPointConnectToWall(point, wall)) || null;
  }

  // Check point ready not connect to any wall or only connect to one invisible wall
  checkPointReadyToConnect(point: Point2D, ignoreWallId?: string): boolean {
    const wall = this.checkPointAlreadyConnectedToVisibleWall(point, ignoreWallId);
    return !wall;
  }

  checkWallReadyToConnect(wall: WallEntity): boolean {
    const isStartReadyToConnect = this.checkPointReadyToConnect(wall.startPoint, wall.identifier);
    const isEndReadyToConnect = this.checkPointReadyToConnect(wall.endPoint, wall.identifier);
    return isStartReadyToConnect || isEndReadyToConnect;
  }

  /**
   * Helper: Kiểm tra xem 1 điểm có nằm trên một đoạn thẳng hay không (có xét sai số).
   */
  isPointOnSegment(point: Point2D, lineStart: Point2D, lineEnd: Point2D, tolerance = 1e-4): boolean {
    const d1 = this.calculatePointDistance(point, lineStart);
    const d2 = this.calculatePointDistance(point, lineEnd);
    const lineLength = this.calculatePointDistance(lineStart, lineEnd);
    return Math.abs((d1 + d2) - lineLength) <= tolerance;
  }

  /**
   * Kiểm tra xem đoạn tường (wall1) có nằm hoàn toàn bên trong đoạn tường (wall2) hay không.
   * Dùng để biết tường con có bị lọt hoàn toàn vào tường cha để gộp/xoá.
   */
  checkWallInsideWall(wall1: WallEntity, wall2: WallEntity): boolean {
    if (!wall1 || !wall2) return false;

    // Cả startPoint và endPoint đều phải nằm trên đường thẳng của Wall2 
    const isStartInside = this.isPointOnSegment(wall1.startPoint, wall2.startPoint, wall2.endPoint);
    const isEndInside = this.isPointOnSegment(wall1.endPoint, wall2.startPoint, wall2.endPoint);

    return isStartInside && isEndInside;
  }

  private isSamePoint(point1: Point2D, point2: Point2D): boolean {
    const dx = point1.x - point2.x;
    const dy = point1.y - point2.y;
    const tolerance = 0.1;
    return Math.sqrt(dx * dx + dy * dy) < tolerance;
  }
}
