import { BaseEntity } from "./BaseEntity";
import { StructureItem, StructureKey, Category } from "../../Services";
import { IWall, IEntity } from "../Interfaces";
import { WallType } from "../Types";
import { MathUtils, Point2D } from "../Utils";
import { IGroupEntity } from "../Properties";
import Konva from "konva";
import * as THREE from 'three';

export const WALL_COLOR = '#4a5568';
export const WALL_NODE_COLOR = '#ef4444';
export const WALL_NODE_STROKE_COLOR = '#ffffff';
export const WALL_HOVER_COLOR = '#22c55e'; // Màu xanh lá khi hover
export class WallEntity extends BaseEntity implements IWall, IGroupEntity {
  wallType: WallType = WallType.INTERNAL;
  center: Point2D = { x: 0, y: 0 };
  group: Konva.Group | null = null;
  transform: THREE.Matrix4 = new THREE.Matrix4();
  rotation: number | null = null;
  parentIdentifier: string = '';
  project_room_id: string | null = null;
  parent: IEntity | null = null;
  startPoint: Point2D = { x: 0, y: 0 };
  endPoint: Point2D = { x: 0, y: 0 };
  color: string = WALL_COLOR;
  thickness: number = 10;
  length: number = 100;
  nodeRadius: number = 5;
  scale: number = 100;
  height: number = 0;
  
  // Visibility state - true: hiển thị, false: ẩn
  isVisible: boolean = true;
  // Hover state - để theo dõi trạng thái hover
  private isHovered: boolean = false;
  // Lưu màu gốc khi hover
  private originalColor: string = WALL_COLOR;
  // Reference đến Konva.Line được tạo trong RoomEntity.drawWalls()
  konvaLine: Konva.Line | null = null;

  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
    this.category = Category.WALL; // Set category để convertEntityToJson có thể nhận diện
  }

  // ============================================================================
  // Wall Setup
  // ============================================================================

  setWall(wallType: WallType, color: string, length?: number, thickness?: number, nodeRadius?: number) {
    this.wallType = wallType;
    this.color = color;
    this.length = length || this.length;
    this.thickness = thickness || this.thickness;
    this.nodeRadius = nodeRadius || this.nodeRadius;
    this.calculateTwoWallEnds();
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  render(scale: number): Konva.Group | null {
    console.log('[WallEntity] render called:', {
      identifier: this.identifier,
      center: this.center,
      startPoint: this.startPoint,
      endPoint: this.endPoint,
      length: this.length,
      scale: scale
    });

    if (this.wallType === WallType.INTERNAL) {
      this.createGroup(scale);
    }

    console.log('[WallEntity] render completed, group:', this.group ? 'created' : 'null');
    return this.group;
  }

  createGroup(scale: number): void {
    // ✅ Nếu group đã tồn tại và đã được add vào parent, reuse group
    // Không cần tạo lại để tránh memory leak và mất handlers
    if (this.group && this.group.getParent()) {
      return;
    }

    // Tạo group mới chỉ khi chưa có hoặc chưa được add vào parent
    this.group = new Konva.Group({
      x: this.center.x,
      y: this.center.y,
      id: this.identifier,
      draggable: true,
      name: `${this.identifier}_wall_group`,
    });

    // Convert startPoint và endPoint từ world coordinates sang local coordinates (relative to center)
    const localStartX = (this.startPoint.x - this.center.x);
    const localStartY = (this.startPoint.y - this.center.y);
    const localEndX = (this.endPoint.x - this.center.x);
    const localEndY = (this.endPoint.y - this.center.y);

    // Create wall line với local coordinates
    const wallLine = new Konva.Line({
      points: [localStartX, localStartY, localEndX, localEndY],
      stroke: this.color || WALL_COLOR,
      strokeWidth: this.thickness / this.scale,
      lineCap: 'square',
      lineJoin: 'miter',
      listening: true,
      draggable: false, // Line không draggable
      name: `${this.identifier}_wall_line`,
      id: `${this.identifier}_wall_line`
    })
    this.group.add(wallLine)

    // Add 2 nodes at ends (hình vuông) với local coordinates
    const nodeSize = (this.nodeRadius * 2) / this.scale;
    const startNode = new Konva.Rect({
      x: localStartX - nodeSize / 2,
      y: localStartY - nodeSize / 2,
      width: nodeSize,
      height: nodeSize,
      fill: '#666666',
      stroke: WALL_NODE_STROKE_COLOR,
      strokeWidth: 1 / this.scale,
      listening: true,
      id: `${this.identifier}_wall_node_start`,
      name: `${this.identifier}_wall_node_start`,
      draggable: true
    })
    const endNode = new Konva.Rect({
      x: localEndX - nodeSize / 2,
      y: localEndY - nodeSize / 2,
      width: nodeSize,
      height: nodeSize,
      fill: '#666666',
      stroke: WALL_NODE_STROKE_COLOR,
      strokeWidth: 1 / this.scale,
      listening: true,
      id: `${this.identifier}_wall_node_end`,
      name: `${this.identifier}_wall_node_end`,
      draggable: true
    })
    this.group.add(startNode)
    this.group.add(endNode)

    // Apply visibility state
    this.group.opacity(this.isVisible ? 1 : 0);

    // Setup default hover events
    this.setupHoverEvents();
  }

  /**
   * Setup hover events cho wall group
   * Được gọi sau khi tạo group hoặc khi cần reset events
   */
  setupHoverEvents(): void {
    if (!this.group) return;

    // Remove existing listeners để tránh duplicate
    this.group.off('mouseenter');
    this.group.off('mouseleave');

    // Add hover events
    this.group.on('mouseenter', () => {
      this.onHoverEnter();
    });

    this.group.on('mouseleave', () => {
      this.onHoverLeave();
    });
  }

  // ============================================================================
  // Geometry Calculation
  // ============================================================================

  /**
   * Tính toán tọa độ hai đầu mút của tường
 * @param {number} posX - Vị trí X trung tâm
 * @param {number} posY - Vị trí Y trung tâm
 * @param {number} width - Chiều dài tường
 * @param {number} rotation - Góc xoay
 * @returns {Object} Tọa độ hai đầu tường
 */
  calculateTwoWallEnds(): boolean {
    if (!this.transform || !this.length) return false;
    const transformData = MathUtils.extractTransformData(this.transform)
    const halfLength = this.length / 2
    const radians = (transformData.rotation * Math.PI) / 180
    this.startPoint.x = transformData.posX - halfLength * Math.cos(radians);
    this.startPoint.y = transformData.posZ - halfLength * Math.sin(radians);
    this.endPoint.x = transformData.posX + halfLength * Math.cos(radians);
    this.endPoint.y = transformData.posZ + halfLength * Math.sin(radians);
    return true;
  }
  calculateWallPoint(): { center: Point2D; startPoint: Point2D, endPoint: Point2D } {
    const centerX = this.transform.elements[12];
    const centerZ = -this.transform.elements[14];

    const rotation = (Math.atan2(this.transform.elements[8], this.transform.elements[10]) * 180) / Math.PI;

    const halfLength = this.length / 2;
    const radians = (rotation * Math.PI) / 180;

    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const startPointX = centerX - halfLength * cos ;
    const startPointY = centerZ - halfLength * sin ;

    const endPointX = centerX + halfLength * cos;
    const endPointY = centerZ + halfLength * sin;
    return {
      center: { x: centerX, y: centerZ },
      startPoint: { x: startPointX, y: startPointY },
      endPoint: { x: endPointX, y: endPointY },
    }
  }

  // ============================================================================
  // Hover Wall - Hiện tường với màu xanh lá khi đưa chuột vào
  // ============================================================================

  /**
   * Xử lý khi hover vào tường
   * Tường sẽ hiển thị với màu xanh lá bất kể trạng thái visible
   */
  onHoverEnter(): void {
    if (this.isHovered) return; // Đã hover rồi thì không làm gì
    
    this.isHovered = true;
    this.originalColor = this.color;
    
    // Xử lý cho konvaLine (được tạo trong RoomEntity.drawWalls)
    if (this.konvaLine) {
      this.konvaLine.stroke(WALL_HOVER_COLOR);
      this.konvaLine.opacity(1);
      this.konvaLine.getLayer()?.batchDraw();
      console.log('[WallEntity.onHoverEnter] Wall hover activated:', this.identifier);
      return;
    }
    
    // Xử lý cho group (WallEntity riêng biệt)
    if (this.group) {
      // Lưu lại opacity hiện tại và set opacity = 1 để luôn hiện khi hover
      const wallLine = this.group.findOne(`.${this.identifier}_wall_line`) as Konva.Line;
      if (wallLine) {
        wallLine.stroke(WALL_HOVER_COLOR);
        wallLine.opacity(1);
      }
      
      // Hiện các nodes khi hover
      const startNode = this.group.findOne(`#${this.identifier}_wall_node_start`) as Konva.Rect;
      const endNode = this.group.findOne(`#${this.identifier}_wall_node_end`) as Konva.Rect;
      if (startNode) {
        startNode.fill(WALL_HOVER_COLOR);
        startNode.opacity(1);
      }
      if (endNode) {
        endNode.fill(WALL_HOVER_COLOR);
        endNode.opacity(1);
      }
      
      // Set opacity cho group để luôn hiện khi hover
      this.group.opacity(1);
      this.group.getLayer()?.batchDraw();
    }
  }

  /**
   * Xử lý khi hover ra khỏi tường
   * Trả lại trạng thái hiển thị ban đầu dựa trên isVisible
   */
  onHoverLeave(): void {
    if (!this.isHovered) return;
    
    this.isHovered = false;
    
    // Xử lý cho konvaLine (được tạo trong RoomEntity.drawWalls)
    if (this.konvaLine) {
      this.konvaLine.stroke(this.originalColor || this.color);
      this.konvaLine.opacity(this.isVisible ? 1 : 0);
      this.konvaLine.getLayer()?.batchDraw();
      console.log('[WallEntity.onHoverLeave] Wall hover deactivated:', this.identifier, 'visible:', this.isVisible);
      return;
    }
    
    // Xử lý cho group (WallEntity riêng biệt)
    if (this.group) {
      const wallLine = this.group.findOne(`.${this.identifier}_wall_line`) as Konva.Line;
      if (wallLine) {
        wallLine.stroke(this.originalColor || this.color);
        wallLine.opacity(this.isVisible ? 1 : 0);
      }
      
      const startNode = this.group.findOne(`#${this.identifier}_wall_node_start`) as Konva.Rect;
      const endNode = this.group.findOne(`#${this.identifier}_wall_node_end`) as Konva.Rect;
      if (startNode) {
        startNode.fill('#666666');
        startNode.opacity(this.isVisible ? 1 : 0);
      }
      if (endNode) {
        endNode.fill('#666666');
        endNode.opacity(this.isVisible ? 1 : 0);
      }
      
      // Restore opacity based on visibility
      this.group.opacity(this.isVisible ? 1 : 0);
      this.group.getLayer()?.batchDraw();
    }
  }

  /**
   * Kiểm tra xem tường có đang được hover không
   */
  getIsHovered(): boolean {
    return this.isHovered;
  }

  // ============================================================================
  // Change WallEntity - Điều khiển hiển thị/ẩn tường
  // ============================================================================

  /**
   * Set trạng thái hiển thị của tường
   * @param visible - true: hiển thị, false: ẩn
   */
  setVisible(visible: boolean): void {
    this.isVisible = visible;
    console.log('[WallEntity.setVisible] Setting visibility:', this.identifier, 'visible:', visible);
    
    // Xử lý cho konvaLine (được tạo trong RoomEntity.drawWalls)
    if (this.konvaLine && !this.isHovered) {
      this.konvaLine.opacity(visible ? 1 : 0);
      this.konvaLine.getLayer()?.batchDraw();
      console.log('[WallEntity.setVisible] Updated konvaLine opacity:', visible ? 1 : 0);
      return;
    }
    
    // Xử lý cho group (WallEntity riêng biệt)
    if (this.group && !this.isHovered) {
      // Chỉ thay đổi opacity nếu không đang hover
      this.group.opacity(visible ? 1 : 0);
      this.group.getLayer()?.batchDraw();
    }
  }

  /**
   * Toggle trạng thái hiển thị
   * @returns Trạng thái mới sau khi toggle
   */
  toggleVisible(): boolean {
    this.setVisible(!this.isVisible);
    return this.isVisible;
  }

  /**
   * Lấy trạng thái hiển thị hiện tại
   */
  getIsVisible(): boolean {
    return this.isVisible;
  }


}