import Konva from 'konva';
import { RoomEntity, WallEntity } from '../../../Optiframe/Entity';
import { EventBus } from '../../core/EventBus';
import { EditMode } from '../../types';
import { RoomHandler } from '../../../Optiframe/Handler/RoomHandler';
import { WallHandler } from '../../../Optiframe/Handler/WallHandler';
import { MathUtils } from '../../../Optiframe/Utils/MathUtils';
import { EditWallCommand } from '../../../Manager/Command/EditWallCommand';
import { Invoker } from '../../../Manager/Command/Invoker';

export class WallEditTool {
  private stage: Konva.Stage;
  private layer: Konva.Layer;
  private currentRoom: RoomEntity | null = null;
  private previewNode: Konva.Circle | null = null; // Visual feedback cho split point
  // private wallEntities: WallEntity[] = [];
  private invoker: Invoker;
  private wallMergeList: WallEntity[] = [];
  private stageClickHandler:
    | ((e: Konva.KonvaEventObject<MouseEvent>) => void)
    | null = null;

  constructor(stage: Konva.Stage, layer: Konva.Layer, invoker: Invoker) {
    this.stage = stage;
    this.layer = layer;
    this.invoker = invoker;
    // Khởi tạo visual feedback (ẩn đi)
    this.createPreviewNode();
  }

  private createPreviewNode(): void {
    this.previewNode = new Konva.Circle({
      radius: 5,
      fill: '#00ff00',
      stroke: 'black',
      strokeWidth: 1,
      visible: false,
      listening: false,
    });
    this.layer.add(this.previewNode);
  }

  // API cho khách hàng sử dụng
  public activate(roomId: string, mode: EditMode) {
    this.deactivate(false, mode); // Cleanup trước
    const roomHandler = RoomHandler.getInstance();
    const wallHandler = WallHandler.getInstance();
    roomHandler.deactiveRoomEventHanlders();
    wallHandler.setSelectionEnabled(false);
    // Logic lấy room...
    this.currentRoom = roomHandler.getEntity(roomId);

    // this.wallEntities = wallHandler.getAllEntities();
    if (!this.currentRoom && mode !== EditMode.CONNECT_WALL_STANDALONE) return;

    // Setup events dựa trên mode
    this.bindEvents(mode);

    // Thêm global click listener trên stage để deactivate khi click ra ngoài
    this.stageClickHandler = (e: Konva.KonvaEventObject<MouseEvent>) => {
      // Kiểm tra xem có phải click vào wall không
      const target = e.target;
      const isWallClick = wallHandler
        ?.getAllEntities()
        .some((wall) => wall.konvaLine === target);

      // Nếu không phải click vào wall, deactivate tool
      if (!isWallClick && mode !== EditMode.CONNECT_WALL_STANDALONE) {
        this.deactivate(true, mode); // emitEvent = true
      }
    };

    this.stage.on('click.wallToolGlobal', this.stageClickHandler);
  }

  public deactivate(emitEvent: boolean = false, mode: string) {
    this.unbindEvents(mode);

    // Unbind global stage click listener
    if (this.stageClickHandler) {
      this.stage.off('click.wallToolGlobal', this.stageClickHandler);
      this.stageClickHandler = null;
    }

    if (this.previewNode) this.previewNode.visible(false);
    this.currentRoom = null;
    this.wallMergeList = [];
    const roomHandler = RoomHandler.getInstance();
    roomHandler.activeRoomEventHanlders();
    const wallHandler = WallHandler.getInstance();
    wallHandler.setSelectionEnabled(true);
    this.layer.batchDraw();
    if (emitEvent) {
      EventBus.getInstance().emit('wall-edit-deactivated');
    }
  }

  private bindEvents(mode: EditMode) {
    if (
      mode === EditMode.CONNECT_WALL_STANDALONE ||
      mode === EditMode.CONNECT
    ) {
      const wallHandler = WallHandler.getInstance();
      const allWalls = wallHandler.getAllEntities();
      allWalls.forEach((wall) => {
        if (wall.parentIdentifier) return; // Chỉ cho thao tác edit các wall standalone
        const shape = wall.group?.getChildren()[0] as Konva.Line;
        if (!shape) return;
        // Click Action
        // 1. Hover Effects - Rất quan trọng cho UX
        shape.on('mouseenter.wallTool', () => {
          document.body.style.cursor = 'pointer';
          this.highlightWall(shape, mode);
        });

        shape.on('mouseleave.wallTool', () => {
          document.body.style.cursor = 'default';
          this.resetWallStyle(shape, wall);
          if (this.previewNode) this.previewNode.visible(false);
        });

        // 3. Click Action
        shape.on('click.wallTool', (e) => {
          e.cancelBubble = true;
          this.executeAction(mode, wall);
        });
      });
    }
    if (!this.currentRoom) return;
    this.currentRoom.wallEntities.forEach((wall) => {
      const shape = wall.konvaLine;
      if (!shape) return;

      // 1. Hover Effects - Rất quan trọng cho UX
      shape.on('mouseenter.wallTool', () => {
        document.body.style.cursor =
          mode === EditMode.ADD_POINT ? 'crosshair' : 'pointer';
        this.highlightWall(shape, mode);
      });

      shape.on('mouseleave.wallTool', () => {
        document.body.style.cursor = 'default';
        this.resetWallStyle(shape, wall);
        if (this.previewNode) this.previewNode.visible(false);
      });

      // 2. Logic cho Add Point (Preview)
      if (mode === EditMode.ADD_POINT) {
        shape.on('mousemove.wallTool', () => {
          this.updateSplitPreview(wall);
        });
      }

      // 3. Click Action
      shape.on('click.wallTool', (e) => {
        e.cancelBubble = true;
        this.executeAction(mode, wall);
      });
    });
  }

  private unbindEvents(mode: string) {
    if (
      mode === EditMode.CONNECT_WALL_STANDALONE ||
      mode === EditMode.CONNECT
    ) {
      const wallHandler = WallHandler.getInstance();
      const allWalls = wallHandler.getAllEntities();
      allWalls.forEach((wall) => {
        if (wall.parentIdentifier) return; // Chỉ cho thao tác edit các wall standalone
        const shape = wall.group?.getChildren()[0] as Konva.Line;
        if (shape) {
          shape.off('.wallTool');
        }
      });
      return;
    }
    if (!this.currentRoom) return;
    this.currentRoom.wallEntities.forEach((wall) => {
      const shape = wall.konvaLine;
      if (shape) {
        shape.off('.wallTool');
      }
    });
    document.body.style.cursor = 'default';
  }

  // Logic hiển thị điểm cắt dự kiến (Pro UX)
  private updateSplitPreview(wall: WallEntity) {
    if (!this.previewNode) return;
    if (!this.currentRoom || !this.currentRoom.group) return;

    const stagePointerPos = this.stage.getPointerPosition();
    if (!stagePointerPos) return;

    // Convert từ stage coordinates sang group's local coordinates if needed
    // Assuming previewNode is on layer directly (World coordinates visual)
    // Need matching world coordinates for wall

    // Wall points are in Local coordinates relative to Room Group usually
    // But let's work with what we have.
    // RoomHandler methods typically handle local/world conversions.
    // Let's project pointer to line segment in Screen Space or World Space?

    // Let's assume Room Group transformation applies.
    const group = this.currentRoom.group;
    const groupTransform = group.getAbsoluteTransform().copy();
    groupTransform.invert();
    const localPos = groupTransform.point(stagePointerPos);

    const { point: closestPoint } = MathUtils.pointToLineSegmentDistance(
      localPos.x,
      localPos.y,
      wall.startPoint.x,
      wall.startPoint.y,
      wall.endPoint.x,
      wall.endPoint.y
    );

    // Transform closestPoint back to World Space to place the Preview Node on Layer
    const worldPos = group.getAbsoluteTransform().point(closestPoint);

    this.previewNode.position(worldPos);
    this.previewNode.visible(true);
    this.layer.batchDraw();
  }

  private executeAction(mode: EditMode, wall: WallEntity) {
    if (!this.currentRoom && mode !== EditMode.CONNECT_WALL_STANDALONE) return;
    const roomHandler = RoomHandler.getInstance();
    const wallHandler = WallHandler.getInstance();

    let command: EditWallCommand = new EditWallCommand(
      wall,
      this.currentRoom || new RoomEntity(),
      roomHandler,
      EditMode.OFF,
      wallHandler
    );
    if (!this.currentRoom) {
      this.currentRoom = new RoomEntity();
    }
    switch (mode) {
      case EditMode.REMOVE:
        command.setMode(mode);
        command.setCallback(() => {
          this.resetWallStyle(wall.konvaLine!, wall);
        });
        this.invoker.setCommand(command);
        this.invoker.executeCommand();
        EventBus.getInstance().emit('auto-dimension-refresh');
        this.deactivate(true, mode);
        break;
      case EditMode.ADD:
        command.setMode(mode);
        command.setCallback(() => {
          this.resetWallStyle(wall.konvaLine!, wall);
        });
        this.invoker.setCommand(command);
        this.invoker.executeCommand();
        EventBus.getInstance().emit('auto-dimension-refresh');
        this.resetWallStyle(wall.konvaLine!, wall);
        this.deactivate(true, mode);
        break;
      case EditMode.ADD_POINT:
        // Lấy vị trí từ previewNode (đang ở World Space)
        // Cần convert về Local Space để pass vào RoomHandler

        const worldPos = this.previewNode?.position();
        if (worldPos && this.currentRoom.group) {
          const groupTransform = this.currentRoom.group
            .getAbsoluteTransform()
            .copy();
          groupTransform.invert();
          const localPos = groupTransform.point(worldPos);
          const roomIdentifiers = this.currentRoom.identifier;
          command.setMode(mode);
          command.setPoint(localPos);
          command.setCallback(() => {
            // Re-init tool để cập nhật lại danh sách tường mới
            this.activate(roomIdentifiers, mode);
          });

          this.invoker.setCommand(command);
          this.invoker.executeCommand();
          EventBus.getInstance().emit('auto-dimension-refresh');
          this.deactivate(true, mode);
        }
        break;

      case EditMode.CONNECT:
        this.wallMergeList.push(wall);
        if (this.wallMergeList.length === 2) {
          // command.setMode(mode);
          // command.setCallback(() => {
          //   this.resetWallStyle(wall.konvaLine!, wall);
          // });
          // this.invoker.setCommand(command);
          // this.invoker.executeCommand();
          if (!this.wallMergeList[0].parentIdentifier) {
            const wallStandAlone = this.wallMergeList[0];
            this.wallMergeList[0] = this.wallMergeList[1];
            this.wallMergeList[1] = wallStandAlone;
          }
          const result = wallHandler.updateConnectedWalls(
            this.wallMergeList[0],
            this.wallMergeList[1]
          );
          const removeWallEntitys = result.removeWallEntitys;
          const removePoints = result.removePoints;
          const addPoints = result.addPoints;
          const addWallEntitys = result.addWallEntitys;

          let pointIndexAdd = -1;

          if (removeWallEntitys.length > 0) {
            let listRemoveWallIdentifiers: string[] = [];
            removeWallEntitys.forEach((wall) => {
              listRemoveWallIdentifiers.push(wall.identifier);
            });
            this.currentRoom.wallEntities =
              this.currentRoom.wallEntities.filter(
                (wall) => !listRemoveWallIdentifiers.includes(wall.identifier)
              );
            roomHandler.render(this.currentRoom);
          }

          if (removePoints.length > 0) {
            for (let i = 0; i < removePoints.length; i++) {
              const pointIndexRemove = roomHandler.getPointIndexFromPolygon(
                removePoints[i],
                this.currentRoom!
              );
              console.log('[debug] pointIndexRemove: ', pointIndexRemove);
              if (pointIndexAdd === -1) {
                pointIndexAdd = pointIndexRemove;
              } else if (pointIndexRemove < pointIndexAdd) {
                pointIndexAdd = pointIndexRemove;
              }
              roomHandler.removePointFromPolygon(
                removePoints[i],
                this.wallMergeList[0].identifier,
                this.currentRoom!,
                false
              );
            }
          }

          if (addPoints && addPoints.length > 0) {
            if (pointIndexAdd >= 0) {
              for (let i = 0; i < addPoints.length; i++) {
                roomHandler.createNewPointForPolygon(
                  addPoints[i],
                  this.wallMergeList[0].identifier,
                  this.currentRoom!,
                  false,
                  pointIndexAdd + i
                );
              }
            }
          }

          if (addWallEntitys && addWallEntitys.length > 0) {
            this.currentRoom.wallEntities.push(...addWallEntitys);
            roomHandler.render(this.currentRoom);
          }

          const hiddenWalls = this.currentRoom.getHiddenWalls();
          hiddenWalls.forEach((hiddenWall) => {
            this.currentRoom?.setVisibleWallNodes(true, hiddenWall.identifier);
          });

          roomHandler.render(this.currentRoom);

          this.wallMergeList = [];
          this.deactivate(true, mode);
        }
        this.resetWallStyle(wall.konvaLine!, wall);
        break;

      case EditMode.CONNECT_WALL_STANDALONE:
        this.wallMergeList.push(wall);
        if (this.wallMergeList.length === 2) {
          const result = wallHandler.updateConnectedWalls(
            this.wallMergeList[0],
            this.wallMergeList[1]
          );
          this.wallMergeList = [];
          this.deactivate(true, mode);
        }
        break;
    }
  }

  private highlightWall(shape: Konva.Line, mode: EditMode) {
    if (mode === EditMode.REMOVE) {
      shape.stroke('red');
    } else if (mode === EditMode.ADD) {
      shape.stroke('green');
    } else if (
      mode === EditMode.CONNECT ||
      mode === EditMode.CONNECT_WALL_STANDALONE
    ) {
      shape.stroke('blue');
    }
    this.layer.batchDraw();
  }

  private resetWallStyle(shape: Konva.Line, wall: WallEntity) {
    // Restore original stroke
    if (shape) {
      shape.stroke(wall.isScanData ? '#B4B4B4' : wall.color || '#B4B4B4');
      shape.dash([]);
    } else {
      shape = wall.group?.getChildren()[0] as Konva.Line;
      shape.stroke(wall.isScanData ? '#B4B4B4' : wall.color || '#B4B4B4');
      shape.dash([]);
    }

    this.layer.batchDraw();
  }
}
