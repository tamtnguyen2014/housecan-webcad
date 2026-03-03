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
  private invoker: Invoker;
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
    this.deactivate(); // Cleanup trước
    const roomHandler = RoomHandler.getInstance();
    roomHandler.deactiveRoomEventHanlders();
    // Logic lấy room...
    this.currentRoom = roomHandler.getEntity(roomId);
    if (!this.currentRoom) return;

    // Setup events dựa trên mode
    this.bindEvents(mode);

    // Thêm global click listener trên stage để deactivate khi click ra ngoài
    this.stageClickHandler = (e: Konva.KonvaEventObject<MouseEvent>) => {
      // Kiểm tra xem có phải click vào wall không
      const target = e.target;
      const isWallClick = this.currentRoom?.wallEntities.some(
        (wall) => wall.konvaLine === target
      );

      // Nếu không phải click vào wall, deactivate tool
      if (!isWallClick) {
        this.deactivate(true); // emitEvent = true
      }
    };

    this.stage.on('click.wallToolGlobal', this.stageClickHandler);
  }

  public deactivate(emitEvent: boolean = false) {
    this.unbindEvents();

    // Unbind global stage click listener
    if (this.stageClickHandler) {
      this.stage.off('click.wallToolGlobal', this.stageClickHandler);
      this.stageClickHandler = null;
    }

    if (this.previewNode) this.previewNode.visible(false);
    this.currentRoom = null;
    const roomHandler = RoomHandler.getInstance();
    roomHandler.activeRoomEventHanlders();
    this.layer.batchDraw();
    if (emitEvent) {
      EventBus.getInstance().emit('wall-edit-deactivated');
    }
  }

  private bindEvents(mode: EditMode) {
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

  private unbindEvents() {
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
    if (!this.currentRoom) return;
    const roomHandler = RoomHandler.getInstance();
    let command: EditWallCommand = new EditWallCommand(
      wall,
      this.currentRoom,
      roomHandler,
      EditMode.OFF
    );
    switch (mode) {
      case EditMode.REMOVE:
        command.setMode(mode);
        command.setCallback(() => {
          this.resetWallStyle(wall.konvaLine!, wall);
        });
        this.invoker.setCommand(command);
        this.invoker.executeCommand();
        this.deactivate(true);
        break;
      case EditMode.ADD:
        command.setMode(mode);
        command.setCallback(() => {
          this.resetWallStyle(wall.konvaLine!, wall);
        });
        this.invoker.setCommand(command);
        this.invoker.executeCommand();
        this.resetWallStyle(wall.konvaLine!, wall);
        this.deactivate(true);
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
          this.deactivate(true);
        }

        break;
    }
  }

  private highlightWall(shape: Konva.Line, mode: EditMode) {
    if (mode === EditMode.REMOVE) {
      shape.stroke('red');
    } else if (mode === EditMode.ADD) {
      shape.stroke('green');
    }
    this.layer.batchDraw();
  }

  private resetWallStyle(shape: Konva.Line, wall: WallEntity) {
    // Restore original stroke
    shape.stroke(wall.isScanData ? '#B4B4B4' : wall.color || '#B4B4B4');
    shape.dash([]);
    this.layer.batchDraw();
  }
}
