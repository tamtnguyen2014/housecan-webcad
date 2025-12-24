import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Category } from '../../../Services';
import { FloorPlan } from '../../domain/models/FloorPlan';
import { RoomData } from '../../types';

type RotationFurniture = {
  id?: number;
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

  /**
   * DEPRECATED: Room rotation giờ sử dụng transformer của Konva (rotateEnabled: true)
   * Phương thức này được giữ lại để backward compatibility nhưng không làm gì
   * Room rotation được xử lý bởi Konva.Transformer trong RoomRenderer
   */
  public drawRoomRotationControl(roomId: string): void {
    // Room giờ sử dụng transformer của Konva để rotate, không cần rotation control riêng
    // Xem RoomRenderer.ts - transformer có rotateEnabled: true
    console.log(
      `[ROTATION] drawRoomRotationControl called for room ${roomId} - DEPRECATED (room now uses Konva.Transformer for rotation)`
    );
    return;
  }

  /**
   * DEPRECATED: Room rotation giờ sử dụng transformer của Konva (rotateEnabled: true)
   * Phương thức này được giữ lại để backward compatibility nhưng không làm gì
   * Room rotation position được cập nhật tự động bởi Konva.Transformer
   */
  public updateRotationControlPosition(roomId: string): void {
    // Room giờ sử dụng transformer của Konva để rotate, không cần cập nhật rotation control position
    // Transformer tự động cập nhật vị trí rotation handle
    console.log(
      `[ROTATION] updateRotationControlPosition called for room ${roomId} - DEPRECATED (room now uses Konva.Transformer)`
    );
    return;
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

      // this.handleRotationDragEnd(e, {
      //   rotationButton,
      //   angleText,
      //   furnitureGroup,
      //   rotationControlGroup,
      //   trackRadius,
      //   rect,
      //   arc,
      // });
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
            f.identifier === furnitureId ||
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

    // Emit event riêng cho stair rotation
    if (furnitureData?.type === 'stair') {
      this.deps.eventBus.emit('stair-rotated', {
        id: furnitureIdentifier,
        stairId: furnitureIdentifier,
        angle: totalRotation,
        rotation: newRotationDegrees, // Góc quay mới (tổng)
        currentRotation: currentRotationDegrees, // Góc quay hiện tại
        roomId: furnitureData.roomId || null,
        stair: furnitureData,
      });
      context.rotationButton.setAttr('stairGroupRef', null);
    } else if (furnitureData?.type === 'door') {
      context.rotationButton.setAttr('rectRef', null);
      context.rotationButton.setAttr('arcRef', null);
      context.rotationButton.setAttr('doorGroupRef', null);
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
