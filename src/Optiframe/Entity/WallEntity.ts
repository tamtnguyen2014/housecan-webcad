import { BaseEntity } from "./BaseEntity";
import { StructureItem, StructureKey } from "../../Services";
import { IWall } from "../Interfaces/IWall";
import { IEntity } from "../Interfaces/IEntity";
import { WallType } from "../Types/WallTypes";
import { MathUtils, Point2D } from "../Utils/MathUtils";
import { IGroupEntity } from "../Properties/IGroupEntity";
import Konva from "konva";
import * as THREE from 'three';

export const WALL_COLOR = '#4a5568';
export const WALL_NODE_COLOR = '#ef4444';
export const WALL_NODE_STROKE_COLOR = '#ffffff';
export class WallEntity extends BaseEntity implements IWall, IGroupEntity {
    wallType: WallType = WallType.INTERNAL;
    center: Point2D = { x: 0, y: 0 };
    group: Konva.Group | null = null;
    transform: THREE.Matrix4 = new THREE.Matrix4();
    rotation: number | null = null;
    parentIdentifier: string = '';
    parent: IEntity | null = null;
    startPoint: Point2D = { x: 0, y: 0 };
    endPoint: Point2D = { x: 0, y: 0 };
    color: string = WALL_COLOR;
    thickness: number = 10;
    length: number = 100;
    nodeRadius: number = 5;
    scale: number = 100;
    height: number = 0;

    // ============================================================================
    // Constructor & Initialization
    // ============================================================================

    constructor() {
        super();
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
        if (this.wallType === WallType.INTERNAL) {
            this.createGroup(scale);
        }        
        return this.group;
    }

    createGroup(scale: number): void {
        this.group = new Konva.Group({
          x: this.center.x,
          y: this.center.y,        
          id: this.identifier,
          draggable: true,
          name: `${this.identifier}_wall_group`,
          scaleX: this.scale,
          scaleY: -this.scale,
        });
        // Create wall line (horizontal by default)
        const wallLine = new Konva.Line({
          points: [this.startPoint.x, this.startPoint.y, this.endPoint.x, this.endPoint.y],
          stroke: WALL_COLOR,
          strokeWidth: this.thickness / this.scale,
          lineCap: 'round',
          lineJoin: 'round',
          listening: true,
          name: `${this.identifier}_wall_line`
        })
        this.group.add(wallLine)
        
        // Add 2 nodes at ends
        const startNode = new Konva.Circle({
          x: this.startPoint.x,
          y: this.startPoint.y,
          radius: this.nodeRadius/this.scale,
          fill: WALL_NODE_COLOR,
          stroke: WALL_NODE_STROKE_COLOR,
          strokeWidth: 1/this.scale,
          listening: true,
          name: `${this.identifier}_wall_node_start`,
          draggable: true
        })
        const endNode = new Konva.Circle({
          x: this.endPoint.x,
          y: this.endPoint.y,
          radius: this.nodeRadius/this.scale,
          fill: WALL_NODE_COLOR,
          stroke: WALL_NODE_STROKE_COLOR,
          strokeWidth: 1/this.scale,
          listening: true,
          name: `${this.identifier}_wall_node_end`,
          draggable: true
        })
        this.group.add(startNode)
        this.group.add(endNode)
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
  calculateWallPoint():{center:Point2D; startPoint:Point2D, endPoint: Point2D}{
    const centerX = this.transform.elements[12];
    const centerZ = -this.transform.elements[14]; 

    const rotation =(Math.atan2(this.transform.elements[8], this.transform.elements[10]) * 180) / Math.PI;

    const halfLength = this.length / 2;
    const radians = (rotation * Math.PI) / 180;

    const startPointX = centerX - halfLength * Math.cos(radians);
    const startPointY = centerZ - halfLength * Math.sin(radians);

    const endPointX = centerX + halfLength * Math.cos(radians);
    const endPointY = centerZ + halfLength * Math.sin(radians);
    return {
      center: {x:centerX, y: centerZ},
      startPoint: {x:startPointX, y: startPointY},
      endPoint: {x:endPointX, y: endPointY},
    }
  }
}