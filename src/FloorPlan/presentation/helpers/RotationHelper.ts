import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Category } from '../../../Services';
type RotationFurniture = {
  id?: string;
  identifier: string;
  type?: string;
  category?: Category;
  roomId?: string | null;
};

interface RotationHelperDependencies {
  konvaGroup: Konva.Group;
  eventBus: EventBus;
  getScale: () => number;
  getFurniture: () => RotationFurniture[];
}

interface RotationDragContext {
  rotationTrack: Konva.Circle;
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

  constructor(private readonly deps: RotationHelperDependencies) {}

  public setRotateMode(enabled: boolean): void {
    const { konvaGroup } = this.deps;

    konvaGroup.getChildren().forEach((child) => {
      if (!(child instanceof Konva.Group)) {
        return;
      }

      if (child.name() === 'rotation-control-group') {
        const rotationTrack = child.findOne('.rotation-track') as Konva.Circle;
        const rotationButton = child.findOne(
          '.rotation-button'
        ) as Konva.Circle;
        const centerDot = child.findOne('.center-dot') as Konva.Circle;

        if (rotationTrack) rotationTrack.visible(enabled);
        if (rotationButton) rotationButton.visible(enabled);
        if (centerDot) centerDot.visible(enabled);
        return;
      }

      child.draggable(!enabled);
    });

    konvaGroup.getLayer()?.batchDraw();
  }

  public drawRotationControl(furnitureId: string): void {
    const furniture = this.findFurniture(furnitureId);
    if (!furniture) {
      console.error(`furniture with id ${furnitureId} not found`);
      return;
    }

    const { konvaGroup } = this.deps;
    const furnitureGroup = konvaGroup.findOne(
      `#${furniture.id}`
    ) as Konva.Group;
    if (!furnitureGroup) return;

    const trackRadius = 30 / this.getScale();
    const buttonRadius = 8 / this.getScale();

    let rect: Konva.Rect | null = null;
    let arc: Konva.Arc | null = null;

    if (furniture.type === 'door') {
      rect = furnitureGroup.findOne('.opening-rect') as Konva.Rect;
      if (!rect) {
        console.error(`Opening rect not found for door ${furniture.id}`);
        return;
      }

      arc = rect.getAttr('arcRef') as Konva.Arc;
      if (!arc) {
        console.error(`Opening arc not found for door ${furniture.id}`);
        return;
      }
    }

    const rotationControlGroup = new Konva.Group({
      x: furnitureGroup.position().x,
      y: furnitureGroup.position().y,
      id: `rotation-control-${furniture.id}`,
      name: 'rotation-control-group',
    });

    const rotationTrack = new Konva.Circle({
      x: 0,
      y: 0,
      radius: trackRadius,
      stroke: '#3b82f6',
      strokeWidth: 3 / this.getScale(),
      dash: [8, 4],
      listening: false,
      name: 'rotation-track',
      id: `track-${furniture.id}`,
      opacity: 0.7,
    });

    const backgroundTrack = new Konva.Circle({
      x: 0,
      y: 0,
      radius: trackRadius,
      stroke: '#e5e7eb',
      strokeWidth: 2 / this.getScale(),
      listening: false,
      name: 'background-track',
      id: `bg-track-${furniture.id}`,
      opacity: 0.3,
    });

    const rotationButton = new Konva.Group({
      x: 0,
      y: trackRadius,
      listening: true,
      name: 'rotation-button',
      id: `button-${furniture.id}`,
      draggable: true,
    });

    const buttonBg = new Konva.Circle({
      radius: buttonRadius,
      fill: '#3b82f6',
      stroke: '#ffffff',
      strokeWidth: 2 / this.getScale(),
      shadowColor: 'rgba(0,0,0,0.3)',
      shadowBlur: 6,
      shadowOffset: { x: 2, y: 2 },
    });

    const rotationIcon = new Konva.Path({
      data: 'M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1zM3.5 6a.5.5 0 0 1 .5.5v1.5a.5.5 0 0 1-1 0V6.5a.5.5 0 0 1 .5-.5z',
      fill: '#ffffff',
      scale: { x: 0.8 / this.getScale(), y: 0.8 / this.getScale() },
      offsetX: 8,
      offsetY: 8,
    });

    rotationButton.add(buttonBg);
    rotationButton.add(rotationIcon);

    const angleText = new Konva.Text({
      x: 0,
      y: 0,
      text: '0°',
      fontSize: 12 / this.getScale(),
      fontFamily: 'Arial, sans-serif',
      fill: '#374151',
      align: 'center',
      listening: false,
      name: 'angle-text',
      id: `angle-${furniture.id}`,
      fontStyle: 'bold',
      scaleX: 1,
      scaleY: -1,
    });

    const centerDot = new Konva.Circle({
      x: 0,
      y: 0,
      fill: '#3b82f6',
      listening: false,
      name: 'center-dot',
      id: `center-${furniture.id}`,
      shadowColor: 'rgba(59, 130, 246, 0.5)',
      shadowBlur: 4,
      shadowOffset: { x: 0, y: 0 },
    });

    const cancelButton = new Konva.Group({
      x: 0,
      y: 0,
      name: 'rotation-cancel-button',
      listening: true,
    });

    const cancelBg = new Konva.Circle({
      radius: 12 / this.getScale(),
      fill: '#ef4444',
      stroke: '#ffffff',
      strokeWidth: 2 / this.getScale(),
      shadowColor: 'rgba(0,0,0,0.25)',
      shadowBlur: 4,
      shadowOffset: { x: 1, y: 1 },
    });

    const cancelText = new Konva.Text({
      text: '✕',
      fontSize: 16 / this.getScale(),
      fontFamily: 'Arial, sans-serif',
      fill: '#ffffff',
      align: 'center',
      verticalAlign: 'middle',
      listening: false,
      scaleY: -1,
    });

    cancelButton.add(cancelBg);
    cancelButton.add(cancelText);
    cancelText.x(0);
    cancelText.y(0);
    cancelText.offsetX(cancelText.width() / 2);
    cancelText.offsetY(cancelText.height() / 2);

    rotationButton.on('mouseenter', () => {
      buttonBg.fill('#ff8c42');
      rotationButton.scale({ x: 1.2, y: 1.2 });
      centerDot.fill('#1d4ed8');
      rotationControlGroup.getLayer()?.batchDraw();
    });

    rotationButton.on('mouseleave', () => {
      buttonBg.fill('#ff6b35');
      rotationButton.scale({ x: 1, y: 1 });
      centerDot.fill('#3b82f6');
      rotationControlGroup.getLayer()?.batchDraw();
    });

    cancelButton.on('mouseenter', () => {
      cancelBg.fill('#f87171');
      rotationControlGroup.getLayer()?.batchDraw();
    });

    cancelButton.on('mouseleave', () => {
      cancelBg.fill('#ef4444');
      rotationControlGroup.getLayer()?.batchDraw();
    });

    cancelButton.on('click tap', () => {
      this.setRotateMode(false);
      rotationControlGroup.destroy();
      konvaGroup.getLayer()?.batchDraw();

      this.deps.eventBus.emit('furniture-rotation-cancelled', {
        id: furniture.id,
        type: furniture.type,
      });
    });

    this.setRotateMode(true);

    rotationButton.on('dragstart', (e) =>
      this.handleRotationDragStart(e, {
        rotationTrack,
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
        rotationTrack,
        rotationButton,
        angleText,
        furnitureGroup,
        rotationControlGroup,
        trackRadius,
        rect,
        arc,
      })
    );

    rotationButton.on('dragend', (e) =>
      this.handleRotationDragEnd(e, {
        rotationTrack,
        rotationButton,
        angleText,
        furnitureGroup,
        rotationControlGroup,
        trackRadius,
        rect,
        arc,
      })
    );

    rotationControlGroup.add(cancelButton);
    rotationControlGroup.add(rotationTrack);
    rotationControlGroup.add(rotationButton);
    rotationControlGroup.add(centerDot);
    rotationControlGroup.add(backgroundTrack);
    rotationControlGroup.add(angleText);

    angleText.visible(false);
    rotationTrack.visible(true);
    rotationButton.visible(true);
    centerDot.visible(true);

    konvaGroup.add(rotationControlGroup);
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

  private getScale(): number {
    return this.deps.getScale();
  }

  private findFurniture(id: string): RotationFurniture | undefined {
    return this.deps
      .getFurniture()
      .find((item) => item.id === id || item.identifier === id);
  }

  private handleRotationDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    context: RotationDragContext
  ): void {
    e.cancelBubble = true;
    e.evt.stopPropagation();

    const trackCenter = {
      x: context.rotationTrack.x(),
      y: context.rotationTrack.y(),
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
      x: context.rotationTrack.x(),
      y: context.rotationTrack.y(),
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
    let detailFurnitureGroup: Konva.Group | null = null;

    if (furnitureData?.type === 'door') {
      detailFurnitureGroup = context.rotationButton.getAttr(
        'doorGroupRef'
      ) as Konva.Group;
    } else if (furnitureData?.type === 'stair') {
      detailFurnitureGroup = context.rotationButton.getAttr(
        'stairGroupRef'
      ) as Konva.Group;
    }

    const finalRotationDegrees = totalRotation * (180 / Math.PI);
    if (detailFurnitureGroup && Math.abs(totalRotation) > Math.PI / 180) {
      detailFurnitureGroup.getLayer()?.batchDraw();
      const currentRotation = detailFurnitureGroup.rotation();

      this.deps.eventBus.emit('furniture-rotated', {
        id: furnitureData?.id ?? furnitureData?.identifier,
        type: furnitureData?.type,
        angle: totalRotation,
        rotation: finalRotationDegrees,
        currentRotation,
        roomId: furnitureData?.roomId || null,
      });

      console.log(
        `Furniture ${furnitureData?.id ?? furnitureData?.identifier} rotated by ${((totalRotation * 180) / Math.PI).toFixed(2)}°`
      );
    }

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

    detailFurnitureGroup?.getLayer()?.batchDraw();
  }
}
