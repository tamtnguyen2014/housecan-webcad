import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Category } from '../../../Services';
import { FloorPlan } from '../../domain/models/FloorPlan';
import { RoomData } from '../../types';

type RotationFurniture = {
  id?: string;
  identifier: string;
  type?: string;
  category?: Category;
  roomId?: string | null;
  transform?: number[] | any;
  rotate?: number;
};

interface RotationHelperDependencies {
  konvaGroup: Konva.Group;
  eventBus: EventBus;
  getScale: () => number;
  getFurniture: () => RotationFurniture[];
  // Room dependencies (optional)
  getRooms?: () => RoomData[];
  getRoomIdentifier?: (room: RoomData) => string;
  getFloorPlan?: () => FloorPlan | null;
  calculateArea?: (polygon: Array<{ x: number; y: number }>) => number;
}

interface RotationDragContext {
  rotationButton: Konva.Group;
  angleText: Konva.Text;
  furnitureGroup: Konva.Group;
  rotationControlGroup: Konva.Group;
  trackRadius: number;
  rect: Konva.Rect | null;
  arc: Konva.Arc | null;
}

export class RotationHelper {
  private rotationTrackCenter: { x: number; y: number } | null = null;
  private rotateStartAngle = 0;
  private initialRoomRotation = 0; // Lưu rotation ban đầu của room khi bắt đầu drag
  private animationFrameId: number | null = null; // Để tối ưu performance

  constructor(private readonly deps: RotationHelperDependencies) {}

  public setRotateMode(enabled: boolean): void {
    const { konvaGroup } = this.deps;

    konvaGroup.getChildren().forEach((child) => {
      if (!(child instanceof Konva.Group)) {
        return;
      }

      if (child.name() === 'rotation-control-group') {
        const rotationButton = child.findOne('.rotation-button') as Konva.Group;

        if (rotationButton) rotationButton.visible(enabled);
        return;
      }

      child.draggable(!enabled);
    });

    konvaGroup.getLayer()?.batchDraw();
  }

  public clearAllRotationControls(): void {
    const { konvaGroup } = this.deps;
    konvaGroup.getChildren().forEach((child) => {
      if (
        child instanceof Konva.Group &&
        child.name() === 'rotation-control-group'
      ) {
        child.destroy();
      }
    });
    konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Lưu góc quay hiện tại của tất cả furniture đang có rotation control visible
   */
  public saveCurrentRotations(): void {
    const { konvaGroup } = this.deps;
    konvaGroup.getChildren().forEach((child) => {
      if (
        child instanceof Konva.Group &&
        child.name() === 'rotation-control-group' &&
        child.visible()
      ) {
        // Lấy furnitureId từ rotation control group id
        const controlId = child.id();
        if (controlId && controlId.startsWith('rotation-control-')) {
          const furnitureId = controlId.replace('rotation-control-', '');

          // Tìm furniture group từ furnitureId
          const furnitureGroup = konvaGroup.findOne(
            `#${furnitureId}`
          ) as Konva.Group;
          if (furnitureGroup) {
            // Lấy góc quay hiện tại từ Konva group
            // Konva sử dụng góc quay theo chiều kim đồng hồ (clockwise)
            // Model sử dụng góc quay ngược chiều kim đồng hồ (counter-clockwise)
            // Cần đảo dấu khi lưu vào model
            const currentRotation = furnitureGroup.rotation();
            const modelRotation = -currentRotation; // Đảo dấu để phù hợp với model

            // Tìm furniture data và lưu góc quay
            const furnitureData = this.findFurniture(furnitureId);
            if (furnitureData) {
              (furnitureData as any).rotateAngle = modelRotation;
              if (typeof (furnitureData as any).rotate !== 'function') {
                (furnitureData as any).rotate = modelRotation;
              }
              console.log(
                `[ROTATION] Saved rotation for ${furnitureId}: Konva=${currentRotation}°, Model=${modelRotation}°`
              );
            }
          }
        }
      }
    });
  }

  public hideAllRotationControls(): void {
    // Lưu góc quay hiện tại trước khi ẩn rotation control
    this.saveCurrentRotations();

    const { konvaGroup } = this.deps;
    konvaGroup.getChildren().forEach((child) => {
      if (
        child instanceof Konva.Group &&
        child.name() === 'rotation-control-group'
      ) {
        child.visible(false);
      }
    });
    konvaGroup.getLayer()?.batchDraw();
  }

  public drawRotationControl(furnitureId: string): void {
    console.log(
      `[ROTATION] RotationHelper.drawRotationControl called with furnitureId: ${furnitureId}`
    );

    const { konvaGroup } = this.deps;

    // Kiểm tra xem rotation control đã tồn tại chưa
    const existingControl = konvaGroup.findOne(
      `#rotation-control-${furnitureId}`
    ) as Konva.Group;

    if (existingControl && existingControl.visible()) {
      // Nếu đã tồn tại và đang visible thì không làm gì (không toggle)
      console.log(
        `[ROTATION] Rotation control already visible for furniture: ${furnitureId}`
      );
      return;
    }

    // Nếu không tồn tại hoặc đang ẩn thì hiện nó
    // Clear rotation controls cũ trước khi vẽ mới
    this.clearAllRotationControls();

    const furniture = this.findFurniture(furnitureId);
    if (!furniture) {
      console.error(`[ROTATION] Furniture with id ${furnitureId} not found`);
      console.log(
        `[ROTATION] Available furniture:`,
        this.deps
          .getFurniture()
          .map((f) => ({ id: f.id, identifier: f.identifier }))
      );
      return;
    }
    console.log(`[ROTATION] Found furniture:`, {
      id: furniture.id,
      identifier: furniture.identifier,
      type: furniture.type,
    });

    // Thử tìm bằng id trước, nếu không tìm thấy thì thử bằng identifier
    let furnitureGroup = konvaGroup.findOne(`#${furniture.id}`) as Konva.Group;

    if (!furnitureGroup && furniture.identifier) {
      console.log(
        `[ROTATION] Not found with id ${furniture.id}, trying with identifier ${furniture.identifier}`
      );
      furnitureGroup = konvaGroup.findOne(
        `#${furniture.identifier}`
      ) as Konva.Group;
    }

    if (!furnitureGroup) {
      console.error(
        `[ROTATION] Furniture group not found with id ${furniture.id} or identifier ${furniture.identifier}`
      );
      console.log(
        `[ROTATION] Available groups in konvaGroup:`,
        konvaGroup.getChildren().map((c) => ({ id: c.id(), name: c.name() }))
      );
      return;
    }

    this.drawFurnitureRotationControl(furniture, furnitureGroup);
  }

  public drawRoomRotationControl(roomId: string): void {
    console.log(
      `[ROTATION] RotationHelper.drawRoomRotationControl called with roomId: ${roomId}`
    );

    if (
      !this.deps.getRooms ||
      !this.deps.getRoomIdentifier ||
      !this.deps.getFloorPlan
    ) {
      console.error(`[ROTATION] Room dependencies not provided`);
      return;
    }

    const { konvaGroup } = this.deps;

    // Kiểm tra xem rotation control đã tồn tại chưa
    const existingControl = konvaGroup.findOne(
      `#rotation-control-${roomId}`
    ) as Konva.Group;

    if (existingControl && existingControl.visible()) {
      // Nếu đã tồn tại và đang visible thì không làm gì (không toggle)
      console.log(
        `[ROTATION] Rotation control already visible for room: ${roomId}`
      );
      return;
    }

    // Nếu không tồn tại hoặc đang ẩn thì hiện nó
    // Clear rotation controls cũ trước khi vẽ mới
    this.clearAllRotationControls();

    // Tìm room bằng id hoặc identifier trong RoomRenderer.data (flow cũ)
    let room = this.deps
      .getRooms()
      .find(
        (r) =>
          r.id === roomId ||
          this.deps.getRoomIdentifier!(r) === roomId ||
          (r as any).identifier === roomId
      );

    let roomIdentifier = roomId;
    let roomGroup: Konva.Group | null = null;
    let roomCenter: { x: number; y: number } = { x: 0, y: 0 };
    const floorPlan = this.deps.getFloorPlan();

    // Nếu không tìm thấy trong RoomRenderer.data, tìm trong FloorPlan.entities (RoomEntity - flow mới)
    if (!room && floorPlan) {
      const roomEntities = floorPlan.getRoomEntities();
      // Tìm bằng cả identifier và id (vì roomId có thể là identifier hoặc id)
      const roomEntity = roomEntities.find(
        (re) => re.identifier === roomId || String(re.id) === roomId
      );

      if (roomEntity) {
        console.log(`[ROTATION] Found RoomEntity:`, {
          identifier: roomEntity.identifier,
          id: roomEntity.id,
          roomId: roomId,
        });
        // Tìm roomGroup trực tiếp từ Konva stage bằng identifier
        const stage = konvaGroup.getStage();
        if (stage) {
          roomGroup = stage.findOne(`#${roomEntity.identifier}`) as Konva.Group;
          if (roomGroup) {
            roomIdentifier = roomEntity.identifier;
            roomCenter = {
              x: roomEntity.center.x,
              y: roomEntity.center.y,
            };
            // Tạo fake room data để sử dụng trong rotation control
            room = {
              id: roomEntity.identifier,
              identifier: roomEntity.identifier,
              center: roomCenter,
            } as any;
            console.log(`[ROTATION] Found roomGroup for RoomEntity:`, {
              roomIdentifier,
              roomCenter,
            });
          } else {
            console.warn(`[ROTATION] RoomEntity found but roomGroup not found in stage with identifier: ${roomEntity.identifier}`);
          }
        }
      } else {
        console.log(`[ROTATION] RoomEntity not found with roomId: ${roomId}`, {
          availableIdentifiers: roomEntities.map((re) => ({
            identifier: re.identifier,
            id: re.id,
          })),
        });
      }
    }

    // Nếu vẫn không tìm thấy, thử tìm roomGroup trực tiếp từ Konva stage
    if (!roomGroup) {
      const stage = konvaGroup.getStage();
      if (stage) {
        roomGroup = stage.findOne(`#${roomId}`) as Konva.Group;
        if (roomGroup) {
          roomIdentifier = roomId;
          // Lấy center từ roomGroup position hoặc từ roomEntity
          if (floorPlan) {
            const roomEntities = floorPlan.getRoomEntities();
            // Tìm bằng cả identifier và id
            const roomEntity = roomEntities.find(
              (re) => re.identifier === roomId || String(re.id) === roomId
            );
            if (roomEntity) {
              roomCenter = {
                x: roomEntity.center.x,
                y: roomEntity.center.y,
              };
              console.log(`[ROTATION] Found RoomEntity for roomGroup, using center:`, roomCenter);
            } else {
              roomCenter = {
                x: roomGroup.position().x,
                y: roomGroup.position().y,
              };
              console.log(`[ROTATION] RoomEntity not found, using roomGroup position:`, roomCenter);
            }
          } else {
            roomCenter = {
              x: roomGroup.position().x,
              y: roomGroup.position().y,
            };
          }
          // Tạo fake room data để sử dụng trong rotation control
          room = {
            id: roomIdentifier,
            identifier: roomIdentifier,
            center: roomCenter,
          } as any;
        }
      }
    }

    if (!room) {
      console.error(
        `[ROTATION] Room with id ${roomId} not found in RoomRenderer.data or FloorPlan.entities`
      );
      console.log(
        `[ROTATION] Available room IDs in data:`,
        this.deps.getRooms().map((r) => ({
          id: r.id,
          identifier: this.deps.getRoomIdentifier!(r),
        }))
      );
      if (floorPlan) {
        const roomEntities = floorPlan.getRoomEntities();
        console.log(
          `[ROTATION] Available RoomEntity identifiers:`,
          roomEntities.map((re) => re.identifier)
        );
      }
      return;
    }

    if (!roomGroup) {
      // Thử tìm trong konvaGroup (flow cũ)
      roomIdentifier = this.deps.getRoomIdentifier(room);
      console.log(
        `[ROTATION] Trying to find roomGroup with identifier: ${roomIdentifier}`
      );
      roomGroup = konvaGroup.findOne(`#${roomIdentifier}`) as Konva.Group;

      // Nếu vẫn không tìm thấy, thử tìm trong stage
      if (!roomGroup) {
        const stage = konvaGroup.getStage();
        if (stage) {
          roomGroup = stage.findOne(`#${roomIdentifier}`) as Konva.Group;
          if (roomGroup) {
            console.log(
              `[ROTATION] Found roomGroup in stage with identifier: ${roomIdentifier}`
            );
          }
        }
      }
    }

    if (!roomGroup) {
      console.error(
        `[ROTATION] Room group with id ${roomIdentifier} not found in Konva stage`
      );
      console.log(
        `[ROTATION] Available groups in konvaGroup:`,
        konvaGroup.getChildren().map((c) => ({ id: c.id(), name: c.name() }))
      );
      return;
    }

    console.log(
      `[ROTATION] Found room and roomGroup, drawing rotation control for: ${roomIdentifier}`
    );

    // Đảm bảo room có center
    if (!room.center) {
      room.center = roomCenter;
    }

    // Kiểm tra roomGroup.position() trước khi sử dụng
    const groupPos = roomGroup.position();
    if (
      !groupPos ||
      typeof groupPos.x !== 'number' ||
      typeof groupPos.y !== 'number'
    ) {
      console.error('[ROTATION] Room group position is invalid:', groupPos);
      return;
    }

    // Tính cạnh dưới từ tất cả các children của roomGroup
    // Tìm maxY từ tất cả các shapes trong roomGroup
    let maxY = groupPos.y;
    roomGroup.getChildren().forEach((child) => {
      if (child instanceof Konva.Line || child instanceof Konva.Shape) {
        const childBbox = child.getClientRect();
        const childBottomY = childBbox.y + childBbox.height;
        if (childBottomY > maxY) {
          maxY = childBottomY;
        }
      }
    });

    // Nếu không tìm thấy từ children, sử dụng getClientRect của roomGroup
    if (maxY === groupPos.y) {
      const roomBbox = roomGroup.getClientRect();
      maxY = roomBbox.y + roomBbox.height;
    }

    // Tính height của room từ polygon để tạo đường thẳng dọc
    const roomBbox = roomGroup.getClientRect();
    const roomHeight = roomBbox.height / this.deps.getScale(); // Chuyển từ stage pixels sang local coordinates

    // Kích thước rotation control
    const trackRadius = 15 / this.deps.getScale(); // Giảm kích thước vòng tròn
    const buttonRadius = 8 / this.deps.getScale(); // Tăng kích thước nút để dễ nhìn hơn

    // Đặt track ở cạnh dưới với khoảng cách gần hơn
    const distanceFromBottom = 30 / this.deps.getScale(); // 30px trong stage (gần hơn)
    const trackYRelative = distanceFromBottom; // Y relative to rotationControlGroup

    // Tính vị trí bottom center trong stage coordinates để đặt rotationControlGroup
    const bottomCenterStage = {
      x: roomBbox.x + roomBbox.width / 2,
      y: roomBbox.y + roomBbox.height,
    };

    // Chuyển bottom center từ stage coordinates sang local coordinates của konvaGroup
    const konvaGroupTransform = konvaGroup.getAbsoluteTransform();
    const toKonvaGroupLocal = konvaGroupTransform.copy().invert();
    const bottomCenterLocal = toKonvaGroupLocal.point(bottomCenterStage);

    // Tạo rotation control group riêng biệt - đặt ở bottom center trong local coordinates
    const rotationControlGroup = new Konva.Group({
      x: bottomCenterLocal.x, // X của bottom center (local coordinates)
      y: bottomCenterLocal.y, // Y của bottom center (local coordinates)
      id: `rotation-control-${roomIdentifier}`,
      name: 'rotation-control-group',
      visible: true,
      listening: true,
    });

    // Click handler để stop propagation - tránh ẩn rotation control khi click vào group
    rotationControlGroup.on('click', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
    });

    // Rotation button - đặt gần bottom, chỉ cách một khoảng nhỏ
    const rotationButton = new Konva.Group({
      x: 0, // Relative to rotationControlGroup (center X)
      y: -distanceFromBottom, // Đặt ở phía trên bottom, cách một khoảng nhỏ (âm vì Y bị invert)
      listening: true,
      name: 'rotation-button',
      id: `button-${roomIdentifier}`,
      draggable: true,
    });

    // Green circular handle như trong hình - làm nổi bật hơn
    const buttonBg = new Konva.Circle({
      radius: buttonRadius,
      fill: '#22c55e', // Green color như trong hình
      stroke: '#ffffff',
      strokeWidth: 2 / this.deps.getScale(), // Tăng stroke width để nổi bật hơn
      shadowColor: 'rgba(0,0,0,0.5)',
      shadowBlur: 6,
      shadowOffset: { x: 2, y: 2 },
    });

    // Thêm highlight ring (vòng tròn highlight màu đỏ) để làm nổi bật nút
    const highlightRing = new Konva.Circle({
      radius: buttonRadius + 2 / this.deps.getScale(), // Lớn hơn button một chút
      fill: 'transparent',
      stroke: '#ef4444', // Màu đỏ như trong hình
      strokeWidth: 2 / this.deps.getScale(),
      opacity: 0.8,
    });

    rotationButton.add(buttonBg);
    rotationButton.add(highlightRing);

    // Text hiển thị thông tin room (tên, góc, diện tích) - đặt gần bottom
    const angleText = new Konva.Text({
      x: 0, // Relative to rotationControlGroup (center X)
      y: -distanceFromBottom / 2, // Đặt ở giữa khoảng cách từ bottom đến button
      text: '0°',
      fontSize: 12 / this.deps.getScale(),
      fontFamily: 'Arial, sans-serif',
      fill: '#374151',
      align: 'center',
      listening: false,
      name: 'angle-text',
      id: `angle-${roomIdentifier}`,
      fontStyle: 'bold',
      scaleX: 1,
      scaleY: -1,
    });

    // Click handler để stop propagation - tránh ẩn rotation control khi click vào button
    rotationButton.on('click', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
    });

    // Hover effects cho rotation button
    rotationButton.on('mouseenter', () => {
      buttonBg.fill('#16a34a'); // Darker green on hover
      highlightRing.opacity(1); // Tăng opacity khi hover để nổi bật hơn
      rotationButton.scale({ x: 1.3, y: 1.3 }); // Tăng scale khi hover
      rotationControlGroup.getLayer()?.batchDraw();
    });

    rotationButton.on('mouseleave', () => {
      buttonBg.fill('#22c55e'); // Green color như trong hình
      highlightRing.opacity(0.8); // Giảm opacity khi không hover
      rotationButton.scale({ x: 1, y: 1 });
      rotationControlGroup.getLayer()?.batchDraw();
    });

    // Drag start handler
    rotationButton.on('dragstart', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
      // Sử dụng rotationControlGroup position làm center (bottom center của room)
      const trackCenter = {
        x: rotationControlGroup.x(),
        y: rotationControlGroup.y(),
      };
      this.rotationTrackCenter = trackCenter;
      this.rotateStartAngle = this.calculateAngle(
        trackCenter,
        rotationButton.position()
      );

      // Sử dụng roomGroup và roomCenter đã tìm được
      // Kiểm tra roomGroup và room.center trước khi sử dụng
      if (roomGroup) {
        if (
          room.center &&
          typeof room.center.x === 'number' &&
          typeof room.center.y === 'number'
        ) {
          roomGroup.offsetX(room.center.x);
          roomGroup.offsetY(room.center.y);
        } else {
          console.warn('[ROTATION] Room center is invalid:', room.center);
          // Sử dụng vị trí của roomGroup làm center
          const groupPos = roomGroup.position();
          roomGroup.offsetX(groupPos.x);
          roomGroup.offsetY(groupPos.y);
        }
      } else {
        console.error('[ROTATION] Room group not found during dragstart');
      }

      // Start display angle text với thông tin room
      angleText.visible(true);
      const roomName = room.name || 'Room';
      const area =
        room.areaSquareMeters ??
        (this.deps.calculateArea
          ? this.deps.calculateArea(room.polygon || [])
          : 0);
      const areaText = area > 0 ? `${area.toFixed(2)} m²` : '';
      angleText.text(
        `${roomName}\nGóc: 0°${areaText ? `\nDiện tích: ${areaText}` : ''}`
      );
    });

    // Drag move handler - sử dụng requestAnimationFrame để tối ưu performance
    rotationButton.on('dragmove', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();

      // Hủy animation frame cũ nếu có
      if (this.animationFrameId !== null) {
        cancelAnimationFrame(this.animationFrameId);
      }

      // Sử dụng requestAnimationFrame để tối ưu performance
      this.animationFrameId = requestAnimationFrame(() => {
        const buttonPos = rotationButton.position();
        // Sử dụng rotationControlGroup position làm center (bottom center của room)
        const trackCenter = {
          x: rotationControlGroup.x(),
          y: rotationControlGroup.y(),
        };

        // Tính góc hiện tại từ button position
        const currentAngle = this.calculateAngle(
          trackCenter,
          rotationButton.position()
        );

        // Tính delta angle từ góc bắt đầu (tích lũy góc khi kéo nhiều vòng)
        let deltaAngle = currentAngle - this.rotateStartAngle;

        // Normalize deltaAngle về khoảng [-PI, PI] để xử lý trường hợp vượt qua 360 độ
        if (deltaAngle > Math.PI) {
          deltaAngle -= 2 * Math.PI;
        } else if (deltaAngle < -Math.PI) {
          deltaAngle += 2 * Math.PI;
        }

        // Tính tổng góc = rotation ban đầu của room + delta angle mới
        // Điều này cho phép tích lũy góc khi kéo nhiều vòng
        const totalAngleRadians = this.initialRoomRotation + deltaAngle;
        const totalAngleDegrees = totalAngleRadians * (180 / Math.PI);
        const angleInDegrees = Math.round(totalAngleDegrees);

        // Cập nhật text hiển thị thông tin room (tên, góc, diện tích)
        try {
          const roomName = room.name || 'Room';
          const area =
            room.areaSquareMeters ??
            (this.deps.calculateArea
              ? this.deps.calculateArea(room.polygon || [])
              : 0);
          const areaText = area > 0 ? `${area.toFixed(2)} m²` : '';
          angleText.text(
            `${roomName}\nGóc: ${angleInDegrees}°${areaText ? `\nDiện tích: ${areaText}` : ''}`
          );
        } catch (error) {
          console.error(
            '[ROTATION] Error updating angle text during dragmove:',
            error
          );
        }

        // Sử dụng roomGroup đã tìm được - áp dụng tổng góc để tích lũy khi kéo nhiều vòng
        if (roomGroup) {
          try {
            roomGroup.rotation(totalAngleDegrees);
            // Chỉ batchDraw một lần trong animationFrame
            const layer = roomGroup.getLayer();
            if (layer) {
              layer.batchDraw();
            }
          } catch (error) {
            console.error(
              '[ROTATION] Error rotating room group during dragmove:',
              error
            );
          }
        } else {
          console.error('[ROTATION] Room group not found during dragmove');
        }

        this.animationFrameId = null;
      });
    });

    // Drag end handler
    rotationButton.on('dragend', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
      if (!this.rotationTrackCenter) return;

      const finalAngle = this.calculateAngle(
        this.rotationTrackCenter,
        rotationButton.position()
      );
      let totalRotation = finalAngle;

      if (totalRotation > Math.PI) {
        totalRotation -= 2 * Math.PI;
      } else if (totalRotation < -Math.PI) {
        totalRotation += 2 * Math.PI;
      }

      // Reset visual rotation
      if (roomGroup) {
        try {
          roomGroup.rotation(0);
        } catch (error) {
          console.error(
            '[ROTATION] Error resetting room group rotation:',
            error
          );
        }
      }
      // Emit event
      if (Math.abs(totalRotation) > Math.PI / 180) {
        // Kiểm tra room.center trước khi sử dụng
        if (
          room.center &&
          typeof room.center.x === 'number' &&
          typeof room.center.y === 'number'
        ) {
          this.deps.eventBus.emit('room-rotated', {
            roomId: roomIdentifier,
            angle: totalRotation,
            center: { x: room.center.x, y: room.center.y, z: 0 },
          });
        } else {
          console.warn(
            '[ROTATION] Room center is invalid, using roomGroup position:',
            room.center
          );
          // Sử dụng vị trí của roomGroup làm center
          if (roomGroup) {
            const groupPos = roomGroup.position();
            this.deps.eventBus.emit('room-rotated', {
              roomId: roomIdentifier,
              angle: totalRotation,
              center: { x: groupPos.x, y: groupPos.y, z: 0 },
            });
          }
        }
      }

      // Reset state
      this.rotateStartAngle = 0;
      this.rotationTrackCenter = null;

      roomGroup?.getLayer()?.batchDraw();
    });

    // Thêm vào group
    rotationControlGroup.add(rotationButton);
    rotationControlGroup.add(angleText);

    // Ban đầu ẩn angle text
    angleText.visible(false);

    // Ban đầu hiển thị rotation control
    rotationButton.visible(true);

    // Thêm rotation control group vào main konva group
    konvaGroup.add(rotationControlGroup);

    // Đảm bảo layer được vẽ lại
    const layer = konvaGroup.getLayer();
    if (layer) {
      layer.batchDraw();
      console.log(
        `[ROTATION] Rotation control added and layer drawn for: ${roomIdentifier}`
      );
    } else {
      console.warn(`[ROTATION] Layer not found for rotation control`);
    }
  }

  public updateRotationControlPosition(roomId: string): void {
    console.log(
      `[ROTATION] updateRotationControlPosition called with roomId: ${roomId}`
    );

    if (
      !this.deps.getRooms ||
      !this.deps.getRoomIdentifier ||
      !this.deps.getFloorPlan
    ) {
      return;
    }

    const { konvaGroup } = this.deps;

    // Tìm rotation control đã tồn tại
    const rotationControlGroup = konvaGroup.findOne(
      `#rotation-control-${roomId}`
    ) as Konva.Group;

    if (!rotationControlGroup || !rotationControlGroup.visible()) {
      // Không có rotation control hoặc đang ẩn, không cần cập nhật
      return;
    }

    // Tìm room group
    const stage = konvaGroup.getStage();
    if (!stage) return;

    let roomGroup = stage.findOne(`#${roomId}`) as Konva.Group;
    if (!roomGroup) {
      // Thử tìm bằng identifier
      const floorPlan = this.deps.getFloorPlan();
      if (floorPlan) {
        const roomEntities = floorPlan.getRoomEntities();
        const roomEntity = roomEntities.find((re) => re.identifier === roomId);
        if (roomEntity) {
          roomGroup = stage.findOne(`#${roomEntity.identifier}`) as Konva.Group;
        }
      }
    }

    if (!roomGroup) {
      console.warn(
        `[ROTATION] Room group not found for updating rotation control position: ${roomId}`
      );
      return;
    }

    // Tính lại vị trí bottom center của room
    const roomBbox = roomGroup.getClientRect();
    const bottomCenterStage = {
      x: roomBbox.x + roomBbox.width / 2,
      y: roomBbox.y + roomBbox.height,
    };

    // Chuyển bottom center từ stage coordinates sang local coordinates của konvaGroup
    const konvaGroupTransform = konvaGroup.getAbsoluteTransform();
    const toKonvaGroupLocal = konvaGroupTransform.copy().invert();
    const bottomCenterLocal = toKonvaGroupLocal.point(bottomCenterStage);

    // Cập nhật vị trí của rotation control group
    rotationControlGroup.position({
      x: bottomCenterLocal.x,
      y: bottomCenterLocal.y,
    });

    // Cập nhật vị trí của rotation button (relative to rotationControlGroup)
    const rotationButton = rotationControlGroup.findOne(
      '.rotation-button'
    ) as Konva.Group;
    if (rotationButton) {
      const distanceFromBottom = 30 / this.deps.getScale();

      rotationButton.position({
        x: 0,
        y: -distanceFromBottom, // Đặt gần bottom, cách một khoảng nhỏ
      });
    }

    // Cập nhật vị trí của angle text (relative to rotationControlGroup)
    const angleText = rotationControlGroup.findOne('.angle-text') as Konva.Text;
    if (angleText) {
      const distanceFromBottom = 30 / this.deps.getScale();

      angleText.position({
        x: 0,
        y: -distanceFromBottom / 2, // Đặt ở giữa khoảng cách từ bottom đến button
      });
    }

    // Vẽ lại layer
    const layer = konvaGroup.getLayer();
    if (layer) {
      layer.batchDraw();
      console.log(
        `[ROTATION] Rotation control position updated for: ${roomId}`
      );
    }
  }

  private drawFurnitureRotationControl(
    furniture: RotationFurniture,
    furnitureGroup: Konva.Group
  ): void {
    const { konvaGroup } = this.deps;

    const furniturePos = furnitureGroup.position();

    // Tính bottom Y của furnitureGroup trong local coordinates
    // Sử dụng getClientRect để lấy bounding box chính xác
    const furnitureBbox = furnitureGroup.getClientRect();

    // Tính vị trí bottom center trong stage coordinates để đặt rotationControlGroup
    const bottomCenterStage = {
      x: furnitureBbox.x + furnitureBbox.width / 2,
      y: furnitureBbox.y + furnitureBbox.height,
    };

    // Chuyển bottom center từ stage coordinates sang local coordinates của konvaGroup
    // Vì rotationControlGroup sẽ được add vào konvaGroup (trong floorPlanGroup có scaleY = -100)
    const konvaGroupTransform = konvaGroup.getAbsoluteTransform();
    const toKonvaGroupLocal = konvaGroupTransform.copy().invert();
    const bottomCenterLocal = toKonvaGroupLocal.point(bottomCenterStage);

    // Lấy chiều cao của furniture trong local coordinates
    const furnitureHeight = furnitureBbox.height / this.deps.getScale(); // Convert from pixels to local meters

    // Tính kích thước trong local coordinates của floorPlanGroup
    // floorPlanGroup có scale = 100, nên 30px trong stage = 30/100 = 0.3 trong local
    // Vì scaleY = -100, cần chú ý dấu
    const trackRadius = 15 / this.deps.getScale(); // Giảm kích thước vòng tròn (chỉ dùng cho button)
    const buttonRadius = 8 / this.deps.getScale(); // Tăng kích thước nút để dễ nhìn hơn (từ 6 lên 8)

    // Đặt track ở cạnh dưới với khoảng cách gần hơn
    // Trong local coordinates, "dưới" là Y dương (vì scaleY = -100)
    // trackYRelative là relative position trong rotationControlGroup (0,0 = bottom center)
    const distanceFromBottom = 30 / this.deps.getScale(); // 30px trong stage (gần hơn)
    const trackYRelative = distanceFromBottom; // Y dương = phía dưới (không cần + trackRadius vì dùng Line)

    console.log(`[ROTATION] Position calculation:`, {
      furniturePos: furniturePos,
      furnitureBbox: furnitureBbox,
      bottomCenterStage: bottomCenterStage,
      bottomCenterLocal: bottomCenterLocal,
      trackYRelative,
      distanceFromBottom,
      trackRadius,
      furnitureHeight,
      identifier: furniture.identifier || furniture.id,
    });

    // Tìm rect và arc cho door (nếu có)
    let rect: Konva.Rect | null = null;
    let arc: Konva.Arc | null = null;

    if (furniture.type === 'door') {
      rect = furnitureGroup.findOne('.opening-rect') as Konva.Rect;
      arc = furnitureGroup.findOne('.opening-arc') as Konva.Arc;

      if (!arc) {
        // Một số door có thể có nhiều arc, thử tìm tất cả
        const arcs = furnitureGroup.find('.opening-arc');
        if (arcs.length > 0) {
          arc = arcs[0] as Konva.Arc;
        }
      }
    }

    // Đặt rotationControlGroup ở bottom center trong local coordinates của konvaGroup
    // Vì nó được add vào konvaGroup (trong floorPlanGroup), cần dùng local coordinates
    const rotationControlGroup = new Konva.Group({
      x: bottomCenterLocal.x, // X của bottom center (local coordinates của konvaGroup)
      y: bottomCenterLocal.y, // Y của bottom center (local coordinates của konvaGroup)
      id: `rotation-control-${furniture.identifier || furniture.id}`,
      name: 'rotation-control-group',
      visible: true, // Đảm bảo visible
      listening: true, // Đảm bảo có thể click
    });

    // Click handler để stop propagation - tránh ẩn rotation control khi click vào group
    rotationControlGroup.on('click', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
    });

    // Rotation button - đặt gần bottom, chỉ cách một khoảng nhỏ
    const rotationButton = new Konva.Group({
      x: 0,
      y: -distanceFromBottom, // Đặt ở phía trên bottom, cách một khoảng nhỏ (âm vì Y bị invert)
      listening: true,
      name: 'rotation-button',
      id: `button-${furniture.identifier || furniture.id}`,
      draggable: true,
    });

    // Green circular handle như trong hình - làm nổi bật hơn
    const buttonBg = new Konva.Circle({
      radius: buttonRadius,
      fill: '#22c55e', // Green color như trong hình
      stroke: '#ffffff',
      strokeWidth: 2 / this.deps.getScale(), // Tăng stroke width để nổi bật hơn
      shadowColor: 'rgba(0,0,0,0.5)',
      shadowBlur: 6,
      shadowOffset: { x: 2, y: 2 },
    });

    // Thêm highlight ring (vòng tròn highlight) để làm nổi bật nút
    const highlightRing = new Konva.Circle({
      radius: buttonRadius + 2 / this.deps.getScale(), // Lớn hơn button một chút
      fill: 'transparent',
      stroke: '#ef4444', // Màu đỏ như trong hình
      strokeWidth: 2 / this.deps.getScale(),
      opacity: 0.8,
    });

    rotationButton.add(buttonBg);
    rotationButton.add(highlightRing); // Thêm highlight ring

    // Click handler để stop propagation - tránh ẩn rotation control khi click vào button
    rotationButton.on('click', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
    });

    const angleText = new Konva.Text({
      x: 0,
      y: -distanceFromBottom / 2, // Đặt ở giữa khoảng cách từ bottom đến button
      text: '0°',
      fontSize: 12 / this.deps.getScale(),
      fontFamily: 'Arial, sans-serif',
      fill: '#374151',
      align: 'center',
      listening: false,
      name: 'angle-text',
      id: `angle-${furniture.identifier || furniture.id}`,
      fontStyle: 'bold',
      scaleX: 1,
      scaleY: -1, // Đảo ngược Y để text không bị ngược
    });

    // ... (rest of furniture rotation control code)
    rotationButton.on('mouseenter', () => {
      buttonBg.fill('#16a34a'); // Darker green on hover
      highlightRing.opacity(1); // Tăng opacity của highlight ring
      rotationButton.scale({ x: 1.3, y: 1.3 }); // Tăng scale khi hover
      rotationControlGroup.getLayer()?.batchDraw();
    });

    rotationButton.on('mouseleave', () => {
      buttonBg.fill('#22c55e'); // Green color như trong hình
      highlightRing.opacity(0.8); // Giảm opacity của highlight ring
      rotationButton.scale({ x: 1, y: 1 });
      rotationControlGroup.getLayer()?.batchDraw();
    });

    rotationButton.on('dragstart', (e) =>
      this.handleRotationDragStart(e, {
        rotationButton,
        angleText,
        furnitureGroup,
        rotationControlGroup,
        trackRadius,
        rect,
        arc,
      })
    );

    rotationButton.on('dragmove', (e) =>
      this.handleRotationDragMove(e, {
        rotationButton,
        angleText,
        furnitureGroup,
        rotationControlGroup,
        trackRadius,
        rect,
        arc,
      })
    );

    rotationButton.on('dragend', (e) => {
      // Lưu góc quay trước khi xử lý drag end
      // Konva sử dụng góc quay theo chiều kim đồng hồ (clockwise)
      // Model sử dụng góc quay ngược chiều kim đồng hồ (counter-clockwise)
      // Cần đảo dấu khi lưu vào model
      const currentRotation = furnitureGroup.rotation();
      const modelRotation = -currentRotation; // Đảo dấu để phù hợp với model
      const furnitureData = this.findFurniture(furnitureGroup.id());
      if (furnitureData) {
        (furnitureData as any).rotateAngle = modelRotation;
        if (typeof (furnitureData as any).rotate !== 'function') {
          (furnitureData as any).rotate = modelRotation;
        }
      }

      this.handleRotationDragEnd(e, {
        rotationButton,
        angleText,
        furnitureGroup,
        rotationControlGroup,
        trackRadius,
        rect,
        arc,
      });
    });

    rotationControlGroup.add(rotationButton);
    rotationControlGroup.add(angleText);

    angleText.visible(false);
    rotationButton.visible(true);
    rotationControlGroup.visible(true); // Đảm bảo group visible

    konvaGroup.add(rotationControlGroup);
    rotationControlGroup.moveToTop(); // Đảm bảo rotation control luôn ở trên cùng

    // Đảm bảo layer được vẽ lại
    const layer = konvaGroup.getLayer();
    if (layer) {
      layer.batchDraw();
      console.log(
        `[ROTATION] Rotation control added and layer drawn for furniture: ${furniture.identifier || furniture.id}`
      );
    } else {
      console.warn(`[ROTATION] Layer not found for rotation control`);
    }
  }

  private findFurniture(furnitureId: string): RotationFurniture | null {
    return (
      this.deps
        .getFurniture()
        .find(
          (f) =>
            f.id === furnitureId ||
            f.identifier === furnitureId ||
            String(f.id) === furnitureId ||
            String(f.identifier) === furnitureId
        ) || null
    );
  }

  private calculateAngle(
    center: { x: number; y: number },
    point: { x: number; y: number }
  ): number {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    let angle = Math.atan2(dy, dx);

    if (angle < 0) {
      angle += 2 * Math.PI;
    }

    angle = angle - Math.PI / 2;

    if (angle < 0) {
      angle += 2 * Math.PI;
    }

    return angle;
  }

  private handleRotationDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    context: RotationDragContext
  ): void {
    e.cancelBubble = true;
    e.evt.stopPropagation();

    // Sử dụng rotationControlGroup position làm center (bottom center của furniture)
    const trackCenter = {
      x: context.rotationControlGroup.x(),
      y: context.rotationControlGroup.y(),
    };

    this.rotationTrackCenter = trackCenter;
    this.rotateStartAngle = this.calculateAngle(
      trackCenter,
      context.rotationButton.position()
    );

    const furnitureData = this.findFurniture(context.furnitureGroup.id());
    if (!furnitureData) return;

    if (furnitureData.type === 'door') {
      e.target.setAttr('rectRef', context.rect);
      e.target.setAttr('arcRef', context.arc);
      e.target.setAttr('doorGroupRef', context.furnitureGroup);
    } else if (furnitureData.type === 'stair') {
      e.target.setAttr('stairGroupRef', context.furnitureGroup);
    }

    context.angleText.visible(true);
    context.angleText.text('0°');
  }

  private handleRotationDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    context: RotationDragContext
  ): void {
    e.cancelBubble = true;
    e.evt.stopPropagation();

    const buttonPos = context.rotationButton.position();
    const trackCenter = {
      x: context.rotationControlGroup.x(),
      y: context.rotationControlGroup.y(),
    };

    const dx = buttonPos.x - trackCenter.x;
    const dy = buttonPos.y - trackCenter.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > context.trackRadius) {
      const angle = Math.atan2(dy, dx);
      const newX = trackCenter.x + Math.cos(angle) * context.trackRadius;
      const newY = trackCenter.y + Math.sin(angle) * context.trackRadius;
      context.rotationButton.position({ x: newX, y: newY });
    }

    const currentAngle = this.calculateAngle(
      trackCenter,
      context.rotationButton.position()
    );
    const angleInDegrees = Math.round(currentAngle * (180 / Math.PI));
    let deltaAngle = currentAngle - this.rotateStartAngle;

    context.angleText.text(`${angleInDegrees}°`);

    const snapAngles = [
      0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225,
      240, 255, 270, 285, 300, 315, 330, 345,
    ];
    const snapThreshold = 5;

    for (const snapAngle of snapAngles) {
      if (Math.abs(angleInDegrees - snapAngle) < snapThreshold) {
        const snapRadians = (snapAngle * Math.PI) / 180;
        const snapX =
          trackCenter.x +
          Math.cos(snapRadians + Math.PI / 2) * context.trackRadius;
        const snapY =
          trackCenter.y +
          Math.sin(snapRadians + Math.PI / 2) * context.trackRadius;
        context.rotationButton.position({ x: snapX, y: snapY });
        context.angleText.text(`${snapAngle}°`);
        break;
      }
    }

    if (deltaAngle > Math.PI) {
      deltaAngle -= 2 * Math.PI;
    } else if (deltaAngle < -Math.PI) {
      deltaAngle += 2 * Math.PI;
    }

    context.furnitureGroup.rotation(angleInDegrees);
    context.furnitureGroup.getLayer()?.batchDraw();

    // Lưu góc quay hiện tại vào furniture data ngay khi drag
    // Konva sử dụng góc quay theo chiều kim đồng hồ (clockwise)
    // Model sử dụng góc quay ngược chiều kim đồng hồ (counter-clockwise)
    // Cần đảo dấu khi lưu vào model
    const furnitureData = this.findFurniture(context.furnitureGroup.id());
    if (furnitureData) {
      const modelRotation = -angleInDegrees; // Đảo dấu để phù hợp với model
      // Lưu góc quay hiện tại của Konva group vào rotateAngle
      (furnitureData as any).rotateAngle = modelRotation;
      // Cũng cập nhật rotate property nếu không phải function
      if (typeof (furnitureData as any).rotate !== 'function') {
        (furnitureData as any).rotate = modelRotation;
      }
    }
  }

  private handleRotationDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    context: RotationDragContext
  ): void {
    e.cancelBubble = true;
    e.evt.stopPropagation();

    if (!this.rotationTrackCenter) return;

    const finalAngle = this.calculateAngle(
      this.rotationTrackCenter,
      context.rotationButton.position()
    );
    let totalRotation = finalAngle;

    if (totalRotation > Math.PI) {
      totalRotation -= 2 * Math.PI;
    } else if (totalRotation < -Math.PI) {
      totalRotation += 2 * Math.PI;
    }

    const furnitureData = this.findFurniture(context.furnitureGroup.id());
    if (!furnitureData) return;

    const furnitureIdentifier =
      furnitureData.identifier || furnitureData.id || '';

    // Tính góc quay hiện tại từ transform (nếu có) hoặc từ rotate field
    let currentRotationDegrees = 0;
    if (
      furnitureData.transform &&
      Array.isArray(furnitureData.transform) &&
      furnitureData.transform.length === 16
    ) {
      const rotationRad = Math.atan2(
        furnitureData.transform[8],
        furnitureData.transform[10]
      );
      currentRotationDegrees = (rotationRad * 180) / Math.PI;
    } else if ((furnitureData as any).rotate !== undefined) {
      currentRotationDegrees = (furnitureData as any).rotate;
    }

    // Tính góc quay mới (tổng góc = góc ban đầu + delta)
    const newRotationDegrees =
      currentRotationDegrees + (totalRotation * 180) / Math.PI;

    // Lấy góc quay hiện tại từ Konva group (đã được cập nhật trong drag move)
    const currentGroupRotation = context.furnitureGroup.rotation();

    // Đảm bảo góc quay được lưu vào furniture data ngay khi drag end
    (furnitureData as any).rotateAngle = currentGroupRotation;
    if (typeof (furnitureData as any).rotate !== 'function') {
      (furnitureData as any).rotate = currentGroupRotation;
    }

    this.deps.eventBus.emit('furniture-rotated', {
      id: furnitureIdentifier,
      type: furnitureData.type || 'stair',
      angle: totalRotation,
      rotation: newRotationDegrees, // Góc quay mới (tổng)
      currentRotation: currentRotationDegrees, // Góc quay hiện tại
      roomId: furnitureData.roomId || null,
    });

    if (furnitureData?.type === 'door') {
      context.rotationButton.setAttr('rectRef', null);
      context.rotationButton.setAttr('arcRef', null);
      context.rotationButton.setAttr('doorGroupRef', null);
    } else if (furnitureData?.type === 'stair') {
      context.rotationButton.setAttr('stairGroupRef', null);
    }

    this.rotateStartAngle = 0;
    this.rotationTrackCenter = null;

    this.setRotateMode(false);
    context.rotationControlGroup.visible(false);

    this.deps.konvaGroup.getChildren().forEach((child) => {
      if (
        child instanceof Konva.Group &&
        child.name() === 'rotation-control-group'
      ) {
        child.visible(false);
      }
    });

    context.furnitureGroup?.getLayer()?.batchDraw();
  }
}
