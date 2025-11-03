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

    // [REFACTOR] (lý do thay đổi: loại bỏ code duplicate bằng cách tạo helper method chung)
    // Listen to context menu actions for openings (doors)
    this.eventBus.on(
      'opening-bring-to-front',
      (payload: { openingId: string }) => {
        this._handleZOrderChange(payload.openingId, 'front');
      }
    );

    this.eventBus.on(
      'opening-send-to-back',
      (payload: { openingId: string }) => {
        this._handleZOrderChange(payload.openingId, 'back');
      }
    );

    this.eventBus.on('opening-duplicate', (payload: { openingId: string }) => {
      console.log('[OpeningRenderer] opening-duplicate:', payload.openingId);
      const original = this.data.find(
        (o) =>
          o.id === payload.openingId ||
          (o as any).identifier === payload.openingId
      );
      if (!original) return;

      const newId = `${payload.openingId}-copy-${Date.now()}`;
      const clone: RawOpening = {
        ...(original as any),
        id: newId,
        identifier: newId,
      } as RawOpening;

      // Offset position for clones
      if (
        (original as any).x !== undefined &&
        (original as any).y !== undefined
      ) {
        (clone as any).x = (original as any).x + 20;
        (clone as any).y = (original as any).y + 20;
      } else if ((original as any).transform) {
        // Shift transform matrix by small delta
        const t = Array.isArray((original as any).transform)
          ? [...(original as any).transform]
          : [...(original as any).transform.elements];
        if (t.length >= 16) {
          t[12] = (t[12] || 0) + 20;
          t[14] = (t[14] || 0) + 20;
        }
        // Preserve same shape of transform as original
        (clone as any).transform = Array.isArray((original as any).transform)
          ? t
          : { ...(original as any).transform, elements: t };

        // Re-expose x/y computed from transform to draw via x/y branch (icon style)
        const td = MathUtils.extractTransformData(t);
        (clone as any).x = td.posX;
        (clone as any).y = td.posZ;
      }

      this.data.push(clone);
      console.log('[OpeningRenderer] duplicated opening created:', clone);
      this.drawSingleOpening(clone);
      this.konvaGroup.getLayer()?.batchDraw();
      // [ADD] (lý do thay đổi: làm nổi bật đối tượng vừa được tạo)
      const newGroup = this.konvaGroup.findOne(`#${clone.id}`) as Konva.Group;
      if (newGroup) this._flashHighlight(newGroup, '#3b82f6');
    });
  }

  // [REFACTOR] (lý do thay đổi: tạo helper method để xử lý thay đổi z-order tránh code duplicate)
  // Chức năng: xử lý thay đổi thứ tự z-index (bring to front hoặc send to back)
  private _handleZOrderChange(
    openingId: string,
    action: 'front' | 'back'
  ): void {
    const doorGroup = this.konvaGroup.findOne(`#${openingId}`) as Konva.Group;
    if (!doorGroup) return;

    // Di chuyển theo z-order dựa trên action
    if (action === 'front') {
      doorGroup.moveToTop();
    } else {
      doorGroup.moveToBottom();
    }

    // Redraw layer để hiển thị thay đổi
    doorGroup.getLayer()?.batchDraw();

    // [ADD] (lý do: cung cấp phản hồi trực quan cho người dùng)
    // Highlight màu xanh cho bring to front, màu cam cho send to back
    const highlightColor = action === 'front' ? '#22c55e' : '#f59e0b';
    this._flashHighlight(doorGroup, highlightColor);
  }

  // [ADD] (lý do thay đổi: hiệu ứng trực quan khi Bring/Send/Duplicate)
  // Chức năng: tạo hiệu ứng flash highlight ngắn để người dùng thấy kết quả action
  private _flashHighlight(target: Konva.Group, color: string) {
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
      name: 'opening-flash-overlay',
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
        // Door từ JSON file (sử dụng transform) - keep existing logic for now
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
