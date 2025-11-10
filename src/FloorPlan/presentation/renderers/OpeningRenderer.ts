import Konva from 'konva';
import * as THREE from 'three';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { Opening } from '../../domain/models/RoomElements';
import { BaseRenderer } from './BaseRenderer';
import { EventBus } from '../../core/EventBus';
import { createDoorGroup, getDoorDimensions } from '../drawing/DrawingHelper';
import { RawOpening } from '../../types';
import { FloorPlan } from '../../domain/models/FloorPlan';
import {
  setupDuplicateAndZOrderHandlers,
  createZOrderHandler,
} from '../helpers/Duplicate_Front_Back';

export class OpeningRenderer extends BaseRenderer<RawOpening> {
  private isFixedDepth: boolean;
  protected transformer: Konva.Transformer | null = null;
  protected selectedIds: Set<string> = new Set();
  public floorPlan: FloorPlan | null = null; // Add floorPlan reference

  constructor(
    data: RawOpening[],
    group: Konva.Group,
    eventBus: EventBus,
    scale: number,
    floorPlan?: FloorPlan | null
  ) {
    super(data, group, eventBus, scale);
    this.isFixedDepth = true; // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
    this.floorPlan = floorPlan || null; // Store floorPlan reference

    // [REFACTOR] Sử dụng helper function để setup tất cả event handlers cho duplicate, bring-to-front, send-to-back
    const zOrderHandler = createZOrderHandler(() => this.konvaGroup);

    setupDuplicateAndZOrderHandlers(this.eventBus, 'opening', {
      findItem: (id) =>
        this.data.find((o) => o.id === id || (o as any).identifier === id),
      addItem: (item) => this.data.push(item),
      drawAll: () => this.drawAll(),
      getKonvaGroup: () => this.konvaGroup,
      handleZOrderChange: zOrderHandler,
      drawSingleItem: (item) => this.drawSingleOpening(item),
      elementType: 'opening',
      emitDuplicateEvent: (eventName, payload) =>
        this.eventBus.emit(eventName, payload),
    });
  }

  drawAll(): void {
    // console.log('🚪 OpeningRenderer: drawAll() called with', this.data.length, 'openings')

    // Clear existing doors trước khi render mới
    this.konvaGroup.destroyChildren();

    // Không cần background toàn màn hình

    this.data.forEach((opening) => {
      // Debug: Render all doors (both JSON and USER_DRAWING)

      // Extract position from transform matrix
      const transformData = MathUtils.extractTransformData(
        opening.transform.elements || opening.transform
      );

      // console.log('🚪 OpeningRenderer: Drawing opening with:', {
      //   id: opening.id,
      //   hasXY: !!(opening.x !== undefined && opening.y !== undefined),
      //   x: opening.x,
      //   y: opening.y,
      //   dimensions: opening.dimensions,
      //   _rawDimensions: opening._rawDimensions,
      //   transformData: transformData,
      //   source: (opening.x !== undefined && opening.y !== undefined) ? 'USER_DRAWING' : 'JSON_FILE'
      // })

      let doorGroup: Konva.Group;

      // Determine door type (single or double)
      const openingName = opening.name || opening.identifier || 'single door';

      // Kiểm tra doorType từ doorData trước
      let doorType: 'single' | 'double';
      if (opening.doorType) {
        doorType = opening.doorType;
      } else {
        // Fallback: check name
        doorType = openingName.toLowerCase().includes('double')
          ? 'double'
          : 'single';
      }

      // Get door dimensions - use opening.width/height if available, otherwise use default
      const defaultDimensions = getDoorDimensions({
        key: doorType === 'double' ? 'door_double' : 'door_single',
        name: doorType === 'double' ? 'double door' : 'single door',
      });
      const width = opening.width || defaultDimensions.width;
      const height = opening.height || defaultDimensions.height;

      // console.log('🚪 [OPENING RENDER] Scale and dimensions:', {
      //   scale: this.scale,
      //   width,
      //   height,
      //   doorType,
      //   openingName,
      //   openingWidth: opening.width,
      //   openingHeight: opening.height,
      //   defaultWidth: defaultDimensions.width,
      //   defaultHeight: defaultDimensions.height,
      //   isDouble: openingName.toLowerCase().includes('double')
      // })

      // Door từ user drawing (có x, y properties)
      if (opening.x !== undefined && opening.y !== undefined) {
        // console.log('🚪 [OPENING RENDER] Using createDoorGroup for user-drawn door:', {
        //   originalX: opening.x,
        //   originalY: opening.y,
        //   id: opening.id,
        //   doorType
        // })

        // Use createDoorGroup for user-drawn doors
        doorGroup = createDoorGroup({
          x: opening.x,
          y: opening.y,
          width: width,
          height: height,
          type: doorType,
          scale: this.scale, // Pass scale to handle conversion
        });

        doorGroup.name(`opening-${opening.id}`);
        doorGroup.id(opening.id);
        doorGroup.listening(true);
        doorGroup.draggable(true);

        // Add event listeners to group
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
      } else {
        console.log('🔄 OpeningRenderer: Drawing opening from JSON file:')
        // Door từ JSON file (sử dụng transform) - keep existing logic for now
        const rotation = transformData.rotation;
        const finalWidth = Math.max((opening.width * 100) / this.scale, 10);
        const finalDepth = this.isFixedDepth
          ? Math.max(ViewerConfig.WALL.THICKNESS / this.scale, 2)
          : Math.max(
              (opening.thickness * 100) / this.scale,
              ViewerConfig.WALL.THICKNESS / this.scale
            );
        console.log('🔄 OpeningRenderer: Final depth:', finalDepth);
        console.log('🔄 OpeningRenderer: Final width:', finalWidth);
        doorGroup = new Konva.Group({
          x: transformData.posX + finalDepth,
          y: transformData.posZ,
          rotation: rotation,
          offsetX: finalWidth / 2,
          offsetY: finalDepth / 2,
          listening: true,
          draggable: true,
          name: `opening-${opening.id}`,
          id: opening.id,
        });

        // Create manual rect and arc for JSON doors
        const rect = new Konva.Rect({
          x: 0,
          y: 0,
          width: finalWidth / 20,
          height: finalDepth / 20,
          fill: 'rgba(255, 0, 0, 0.2)',
          stroke: '#9ca3af',
          strokeWidth: 0.02,
          listening: true,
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

        doorGroup.add(rect);
        doorGroup.add(arc);
      }

      // Add event listeners to group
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

      // Thêm doorGroup vào konvaGroup
      this.konvaGroup.add(doorGroup);
    });

    // Log Stage and Group AFTER rendering openings
    // console.log('🚪 [OPENING RENDERED]')
    // const stage = this.konvaGroup.getStage()
    // console.log('  Stage:', stage)
    // console.log('  konvaGroup:', this.konvaGroup)
    // console.log('  konvaGroup children:', this.konvaGroup.children.length)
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

    const dimensions = getDoorDimensions({
      key: doorType === 'double' ? 'door_double' : 'door_single',
      name: openingName,
    });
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

    const { id } = opening;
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
    // batchDraw() is now called inside _updateTransformer(), no need to call here
  }

  public handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    opening: RawOpening
  ): void {}

  /**
   * Handle drag move
   */
  public handleDragMove(e: Konva.KonvaEventObject<DragEvent>): void {}

  /**
   * Handle drag end
   */
  public handleDragEnd(e: Konva.KonvaEventObject<DragEvent>): void {
    const doorGroup = e.target as Konva.Group;
    const doorId = doorGroup.id();
    const door = this.data.find((d) => d.id === doorId);
    if (!door) return;

    // Lấy vị trí mới sau khi drag
    const newX = doorGroup.x();
    const newY = doorGroup.y();

    console.log('[DOOR] Door dragged to new position:', { x: newX, y: newY });

    // Step 1: Update position in renderer's local data (this.data)
    if (door.x !== undefined && door.y !== undefined) {
      // Door từ user drawing - cập nhật x, y (stage coordinates)
      door.x = newX * 100 + 50; // Convert back to stage coords (scale factor 100)
      door.y = -newY * 100; // Convert back với scaleY âm
    } else {
      // Door từ JSON - cập nhật transform matrix
      if (door.transform) {
        // Handle both Matrix4 object and plain array
        if (Array.isArray(door.transform)) {
          // Plain array - direct access
          door.transform[12] = newX; // posX
          door.transform[14] = -newY; // posZ (negative because of scaleY = -1)
        } else {
          // Three.js Matrix4 object - access elements property
          const elements = door.transform.elements;
          elements[12] = newX; // posX
          elements[14] = -newY; // posZ (negative because of scaleY = -1)
        }
      }
    }

    // Step 2: Update position in FloorPlan model (source of truth)
    if (this.floorPlan) {
      // Find the opening in FloorPlan.openings (standalone openings)
      let opening = this.floorPlan.openings.find(
        (o) => o.id === doorId || (o as any).identifier === doorId
      );

      // If not found in standalone openings, search in rooms
      if (!opening) {
        for (const room of this.floorPlan.rooms) {
          // Check in room doors
          opening = room.doors.find(
            (d) => d.id === doorId || (d as any).identifier === doorId
          );
          if (opening) break;

          // Check in room windows
          if (!opening) {
            opening = room.windows.find(
              (w) => w.id === doorId || (w as any).identifier === doorId
            );
          }
          if (opening) break;

          // Check in room openings
          if (!opening) {
            opening = room.openings.find(
              (o) => o.id === doorId || (o as any).identifier === doorId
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
          console.log(
            '[DOOR] Updated user-drawn door position in FloorPlan model:',
            {
              id: doorId,
              x: door.x,
              y: door.y,
            }
          );
        } else {
          // Update the transform matrix
          if (opening.transform) {
            // Update the position in the transform matrix
            const position = new THREE.Vector3(newX, 0, -newY);
            opening.transform.setPosition(position);
            console.log('[DOOR] Updated door transform in FloorPlan model:', {
              id: doorId,
              x: newX,
              y: newY,
            });
          }
        }
      } else {
        console.warn('[DOOR] Door not found in FloorPlan model:', doorId);
      }
    }

    // Step 3: Emit event để notify outside
    this.eventBus.emit('opening-moved', {
      id: doorId,
      x: newX,
      y: newY,
      door: door,
      roomId: door.parentIdentifier || null,
    });
  }

  /**
   * Clear all selections
   */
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
      if (!doorId) {
        return;
      }
      const doorExists = this.data.find((d) => d.id === doorId);
      if (!doorExists) {
        this.selectedIds.delete(doorId);
        return;
      }

      const doorGroup = this.konvaGroup.findOne(`#${doorId}`) as Konva.Group;

      if (doorGroup) {
        const rect = doorGroup.findOne('.opening-rect') as Konva.Rect;

        if (rect) {
          this.transformer = new Konva.Transformer({
            nodes: [rect],
            keepRatio: false,
            borderDash: [3, 3],
            rotateEnabled: false,
            centeredScaling: false,
            flipEnabled: false,
            enabledAnchors: ['middle-left', 'middle-right'],
          });

          this.transformer.on('transform', () => {
            const currentScaleX = rect.scaleX();
            if (currentScaleX < 0) {
              rect.scaleX(0.01);
              return;
            }

            const isSmallCoordSystem = rect.width() < 10; // JSON doors use small coords (like 0.5)
            const baseWidth = rect.width();
            const newWidth = baseWidth * currentScaleX;

            const arc = rect.getAttr('arcRef') as Konva.Arc;
            if (arc) {
              if (isSmallCoordSystem) {
                arc.outerRadius(newWidth - 0.02);
                arc.x(0.02);
              } else {
                arc.outerRadius(newWidth);
                arc.x(newWidth);
              }
            }

            const arc2 = rect.getAttr('arcRef2') as Konva.Arc;
            if (arc2) {
              const halfWidth = newWidth / 2;
              if (isSmallCoordSystem) {
                arc.outerRadius(halfWidth - 0.01);
                arc.x(halfWidth + 0.01);
                arc2.outerRadius(halfWidth - 0.01);
                arc2.x(0.01);
              } else {
                // UI door coordinate system
                arc.outerRadius(halfWidth);
                arc.x(newWidth);
                arc2.outerRadius(halfWidth);
                arc2.x(0);
              }
            }

            rect.getLayer()?.batchDraw();
          });

          // Add transformend event to persist size changes
          this.transformer.on('transformend', () => {
            
            const currentScaleX = rect.scaleX();

            if (currentScaleX <= 0) return;

            const doorId = doorGroup.id();

            // ✅ VALIDATION: Check if door still exists in data
            const doorInData = this.data.find((d) => d.id === doorId);
            if (!doorInData) {
              return;
            }

            const isSmallCoordSystem = rect.width() < 10;
            const baseWidth = rect.width();
            const finalWidth = baseWidth * currentScaleX;

            // Calculate actual dimensions based on coordinate system
            let actualWidth: number;
            if (isSmallCoordSystem) {
              // JSON door coordinate system - convert back to original units
              actualWidth = finalWidth * 20; // Reverse the /20 division
            } else {
              // UI door coordinate system - use as-is
              actualWidth = finalWidth;
            }

            // ✅ Step 1: Update renderer's local data (this.data)
            const door = this.data.find((d) => d.id === doorId);

            if (door) {
              door.width = actualWidth;
              // Update raw dimensions if they exist
              if (door._rawDimensions) {
                door._rawDimensions.d1 = actualWidth;
              }
              // Update dimensions array if it exists
              if (door.dimensions) {
                door.dimensions[0] = actualWidth;
              }
            }

            // ✅ Step 2: Update FloorPlan model (source of truth)
            if (this.floorPlan) {
              // Find the opening in FloorPlan model
              let opening = this.floorPlan.openings.find(
                (o) => o.id === doorId || (o as any).identifier === doorId
              );

              // If not found in standalone openings, search in rooms
              if (!opening) {
                for (const room of this.floorPlan.rooms) {
                  opening = room.doors.find(
                    (d) => d.id === doorId || (d as any).identifier === doorId
                  );
                  if (opening) {
                    break;
                  }

                  if (!opening) {
                    opening = room.windows.find(
                      (w) => w.id === doorId || (w as any).identifier === doorId
                    );
                    if (opening) {
                      console.log('🔍 Found in room windows:', room.name);
                      break;
                    }
                  }

                  if (!opening) {
                    opening = room.openings.find(
                      (o) => o.id === doorId || (o as any).identifier === doorId
                    );
                    if (opening) {
                      console.log('🔍 Found in room openings:', room.id);
                      break;
                    }
                  }
                }
              }

              // Update the opening's dimensions in FloorPlan model
              if (opening) {
                const rawDims = (opening as any)._rawDimensions;
                if (rawDims) {
                  rawDims.d1 = actualWidth;
                }
              }
            }

            // ✅ Step 3: Normalize Konva properties to prevent accumulation
            rect.scaleX(1);
            rect.width(isSmallCoordSystem ? finalWidth : actualWidth);

            // ✅ Step 4: Emit event for external listeners
            this.eventBus.emit('opening-resized', {
              id: doorId,
              width: actualWidth,
              door: door,
            });

            rect.getLayer()?.batchDraw();
          });
          this.konvaGroup.getLayer()?.add(this.transformer);
        }
      }
    }

    // Trigger redraw after transformer update
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Destroy current transformer
   */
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
      // [ADD] (lý do thay đổi: đảm bảo duplicate hoạt động cả khi chỉ có identifier)
      openingId: (openingData as any).id || (openingData as any).identifier,
      openingData: openingData,
      top: mousePos.y,
      left: mousePos.x,
    });
  }

  protected getType(): string {
    return 'opening';
  }
}
