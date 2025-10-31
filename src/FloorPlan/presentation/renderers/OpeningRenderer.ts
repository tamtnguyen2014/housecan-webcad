import Konva from 'konva';
import * as THREE from 'three';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { Opening } from '../../domain/models/RoomElements';
import { BaseRenderer } from './BaseRenderer';
import { EventBus } from '../../core/EventBus';
import { createDoorGroup, getDoorDimensions } from '../drawing/DoorHelper';
import { RawOpening } from '../../types';
import { FloorPlan } from '../../domain/models/FloorPlan';

export class OpeningRenderer extends BaseRenderer<RawOpening> {
  private isFixedDepth: boolean;
  protected transformer: Konva.Transformer | null = null;
  protected selectedIds: Set<string> = new Set();
  public floorPlan: FloorPlan | null = null; // ✅ Add floorPlan reference

  constructor(
    data: RawOpening[],
    group: Konva.Group,
    eventBus: EventBus,
    scale: number,
    floorPlan?: FloorPlan | null
  ) {
    super(data, group, eventBus, scale);
    this.isFixedDepth = true; // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
    this.floorPlan = floorPlan || null; // ✅ Store floorPlan reference
  }

  drawAll(): void {
    this.konvaGroup.destroyChildren();

    this.data.forEach((opening) => {
      this.drawSingleOpening(opening);
    });
  }

  updateData(newData: RawOpening[]): void {
    this.data = newData;
  }

  drawSingleOpening(opening: RawOpening): void {

      const transform = opening.transform;
      
      // Handle both Matrix4 object and plain array
      const transformArray = Array.isArray(transform) 
        ? transform 
        : transform.toArray();
      const transformData = MathUtils.extractTransformData(transformArray);
      let doorGroup: Konva.Group;
      const openingName = opening.name || 'single door';

      let doorType: 'single' | 'double';
      if (opening.doorType) {
        doorType = opening.doorType;
      } else {
        doorType = openingName.toLowerCase().includes('double')
          ? 'double'
          : 'single';
      }

      const dimensions = getDoorDimensions({ name: openingName });
      const width = dimensions.width;
      const height = dimensions.height;

      if (opening.x !== undefined && opening.y !== undefined) {
        const doorId = opening.id || opening.identifier;
        doorGroup = createDoorGroup({
          x: opening.x,
          y: opening.y,
          width: width,
          height: height,
          type: doorType,
          scale: this.scale, 
        });

        doorGroup.name(`opening-${doorId}`);
        doorGroup.id(doorId);
        doorGroup.listening(true);
        doorGroup.draggable(true);

        
      } else {
        const rotation = transformData.rotation;
        const finalWidth = Math.max((opening.width * 100) / this.scale, 10);
        const finalDepth = this.isFixedDepth
          ? Math.max(ViewerConfig.WALL.THICKNESS / this.scale, 2)
          : Math.max(
              (opening.thickness * 100) / this.scale,
              ViewerConfig.WALL.THICKNESS / this.scale
            );

        doorGroup = new Konva.Group({
          x: transformData.posX,
          y: transformData.posZ,
          rotation: rotation,
          offsetX: finalWidth / 2,
          offsetY: finalDepth / 2,
          listening: true,
          draggable: true,
          name: `opening-${opening.id}`,
          id: opening.id,
        });

        const rect = new Konva.Rect({
          x: 0,
          y: 0,
          width: finalWidth / 20,
          height: finalDepth / 20,
          fill: 'rgba(255, 0, 0, 0.2)',
          stroke: '#9ca3af',
          strokeWidth: 0.02,
          listening: true,
          name: 'opening-rect', 
        });

        const arc = new Konva.Arc({
          x: 0.02,
          y: finalDepth / 20,
          innerRadius: 0,
          outerRadius: finalWidth / 20 - 0.02,
          angle: 30,
          fill: undefined,
          stroke: '#9ca3af',
          strokeWidth: 0.02,
          listening: true,
          name: 'opening-arc',
        });

        rect.setAttr('arcRef', arc);

        doorGroup.add(rect);
        doorGroup.add(arc);
      }

      doorGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) =>
        this.handleClick(e, opening)
      );
      doorGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) =>
        this.handleDragStart(e, opening)
      );
      doorGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) =>
        this.handleDragMove(e)
      );
      doorGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) =>
        this.handleDragEnd(e)
      );
      doorGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) =>
        this.handleOpeningContextMenu(e, opening)
      );
      this.konvaGroup.add(doorGroup);
  }

  public handleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    opening: RawOpening
  ): void {
    
    e.cancelBubble = true;

    console.log(this.selectedIds)
    const id = opening.id;    
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(id)) {
        this.clearSelection();
      }
    }

    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
      this.eventBus.emit('door-deselected', { doorId: id });
    } else {
      this.selectedIds.add(id);
      this.eventBus.emit('door-selected', { doorId: id, doorData: opening });
    }

    this._updateTransformer();
    this.konvaGroup.getLayer()?.batchDraw();
  }


  public handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    opening: RawOpening
  ): void {

  }

  public handleDragMove(e: Konva.KonvaEventObject<DragEvent>): void {

  }

  public handleDragEnd(e: Konva.KonvaEventObject<DragEvent>): void {
    const doorGroup = e.target as Konva.Group
    const doorId = doorGroup.id()
    const door = this.data.find(d => d.id === doorId)
    if (!door) return

    // Lấy vị trí mới sau khi drag
    const newX = doorGroup.x()
    const newY = doorGroup.y()

    console.log('🚪 Door dragged to new position:', { x: newX, y: newY })
    
    // ✅ Step 1: Update position in renderer's local data (this.data)
    if (door.x !== undefined && door.y !== undefined) {
      // Door từ user drawing - cập nhật x, y (stage coordinates)
      door.x = newX * 100 + 50  // Convert back to stage coords (scale factor 100)
      door.y = -newY * 100       // Convert back với scaleY âm
    } else {
      // Door từ JSON - cập nhật transform matrix
      if (door.transform) {
        // Handle both Matrix4 object and plain array
        if (Array.isArray(door.transform)) {
          // Plain array - direct access
          door.transform[12] = newX;   // posX
          door.transform[14] = -newY;  // posZ (negative because of scaleY = -1)
        } else {
          // Three.js Matrix4 object - access elements property
          const elements = door.transform.elements;
          elements[12] = newX;   // posX
          elements[14] = -newY;  // posZ (negative because of scaleY = -1)
        }
      }
    }

    // ✅ Step 2: Update position in FloorPlan model (source of truth)
    if (this.floorPlan) {
      // Find the opening in FloorPlan.openings (standalone openings)
      let opening = this.floorPlan.openings.find(
        o => o.id === doorId || (o as any).identifier === doorId
      );

      // If not found in standalone openings, search in rooms
      if (!opening) {
        for (const room of this.floorPlan.rooms) {
          // Check in room doors
          opening = room.doors.find(
            d => d.id === doorId || (d as any).identifier === doorId
          );
          if (opening) break;

          // Check in room windows
          if (!opening) {
            opening = room.windows.find(
              w => w.id === doorId || (w as any).identifier === doorId
            );
          }
          if (opening) break;

          // Check in room openings
          if (!opening) {
            opening = room.openings.find(
              o => o.id === doorId || (o as any).identifier === doorId
            );
          }
          if (opening) break;
        }
      }

      // Update the opening's transform in FloorPlan model
      if (opening) {
        if (door.x !== undefined && door.y !== undefined) {
          // Store x, y properties on the ArchitecturalElement
          (opening as any).x = door.x;
          (opening as any).y = door.y;
          console.log('🚪 Updated user-drawn door position in FloorPlan model:', {
            id: doorId,
            x: door.x,
            y: door.y
          });
        } else {
          // Update the transform matrix
          if (opening.transform) {
            // Update the position in the transform matrix
            const position = new THREE.Vector3(newX, 0, -newY);
            opening.transform.setPosition(position);
            console.log('🚪 Updated door transform in FloorPlan model:', {
              id: doorId,
              x: newX,
              y: newY
            });
          }
        }
      } else {
        console.warn('🚪 Door not found in FloorPlan model:', doorId);
      }
    }
    
    // ✅ Step 3: Emit event để notify outside
    this.eventBus.emit('opening-moved', {
      id: doorId,
      x: newX,
      y: newY,
      door: door,
      roomId: door.parentIdentifier || null
    })
  }

  public clearSelection(): void {
    if (this.selectedIds.size > 0) {
      this.selectedIds.clear();
      this._updateTransformer();
      this.eventBus.emit('door-deselected', { doorId: null });
    }
  }


  private _updateTransformer(): void {
    this._destroyTransformer();
    if (this.selectedIds.size === 1) {
      const doorId = this.selectedIds.values().next().value;
      const doorGroup = this.konvaGroup.findOne(`#${doorId}`) as Konva.Group;
      
      if (doorGroup) {
        const rect = doorGroup.findOne('.opening-rect') as Konva.Rect;
        
        if (rect) {
          
          const minWidth = 0.1; // Minimum width to prevent crossing - increased for safety

          this.transformer = new Konva.Transformer({
            nodes: [rect],
            keepRatio: false,
            borderDash: [3, 3],
            rotateEnabled: false,
            centeredScaling: false,
            flipEnabled: false, 
            enabledAnchors: ['middle-left', 'middle-right'],

            boundBoxFunc: (oldBox, newBox) => {
              const minBoxWidth = minWidth * Math.abs(rect.scaleX() || 1);
              if (Math.abs(newBox.width) < minBoxWidth) {
                return oldBox;
              }
              return newBox;
            },
          });

          
          this.transformer.on('transform', () => {
            const arc = rect.getAttr('arcRef') as Konva.Arc;
            if (arc) {
              
              const currentScaleX = rect.scaleX();
              if (currentScaleX < 0) {
                rect.scaleX(0.01); 
                return;
              }
              const newWidth = rect.width() * rect.scaleX();

              if (newWidth >= minWidth) {
                arc.outerRadius(newWidth);
                arc.x(rect.x() + 0.02);
                arc.getLayer()?.batchDraw();
              }
            }
          });

          // Listen to transform end to apply the scale to actual dimensions
          this.transformer.on('transformend', () => {
            const arc = rect.getAttr('arcRef') as Konva.Arc;
            if (arc) {
              // Apply scale to actual dimensions
              const scaleX = rect.scaleX();
              const newWidth = rect.width() * scaleX;

              // Ensure final width doesn't go below minimum
              if (newWidth >= minWidth) {
                // Store the current position before modifying dimensions
                const currentX = rect.x();
                const currentY = rect.y();

                // Apply the scaled width to actual width and reset scale
                rect.width(newWidth);
                rect.scaleX(1);

                // Restore the position to prevent jumping
                rect.x(currentX);
                rect.y(currentY);

                // Update arc with final width and position
                arc.outerRadius(rect.width());
                arc.x(rect.x() + 0.02);
                arc.getLayer()?.batchDraw();

              } else {
                // Revert to previous state if too small
                rect.scaleX(1);
              }
            }
          });

          this.konvaGroup.getLayer()?.add(this.transformer);
        } 
      }
    }
  } 
  private _destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }

  
  private handleOpeningContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    openingData: RawOpening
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

    this.eventBus.emit('opening-context-menu', {
      openingId: openingData.id,
      openingData: openingData,
      top: mousePos.y,
      left: mousePos.x,
    });
  }

  protected getType(): string {
    return 'opening';
  }
}
