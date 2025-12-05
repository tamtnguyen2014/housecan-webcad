import Konva from 'konva';
import { BaseRenderer } from './BaseRenderer';
import {
  ShapeData,
  RectangleData,
  CircleData,
  OvalData,
  TriangleData,
  LineData,
  ArrowData,
  TextData,
  FreeDrawData,
} from '../../types/ShapeData';
import { EventBus } from '../../core/EventBus';
import { convertShapeDataToJson } from '../../../Optiframe/Utils/TypeUtils';
export class ShapeRenderer extends BaseRenderer<ShapeData> {
  private isDrawingMode: boolean = false;

  constructor(
    data: ShapeData[],
    konvaGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    super(data, konvaGroup, eventBus, scale);
  }

  protected drawSingle(shapeData: ShapeData): Konva.Shape {
    let shape: Konva.Shape;

    switch (shapeData.type) {
      case 'rect_stroke':
      case 'rect_fill':
        shape = this.drawRectangle(shapeData as RectangleData);
        break;
      case 'circle_stroke':
      case 'circle_fill':
        shape = this.drawCircle(shapeData as CircleData);
        break;
      case 'oval_stroke':
      case 'oval_fill':
        shape = this.drawOval(shapeData as OvalData);
        break;
      case 'triangle_stroke':
      case 'triangle_fill':
        shape = this.drawTriangle(shapeData as TriangleData);
        break;
      case 'line':
        shape = this.drawLine(shapeData as LineData);
        break;
      case 'arrow':
        shape = this.drawArrow(shapeData as ArrowData);
        break;
      case 'text':
        shape = this.drawText(shapeData as TextData);
        break;
      case 'free_draw':
        shape = this.drawFreeDraw(shapeData as FreeDrawData);
        break;
      default:
        throw new Error(`Unknown shape type: ${(shapeData as any).type}`);
    }

    // Apply common properties
    shape.id(shapeData.identifier);
    shape.draggable(shapeData.draggable ?? true);
    shape.rotation(shapeData.rotation ?? 0);
    shape.scaleX(shapeData.scaleX ?? 1);
    shape.scaleY(shapeData.scaleY ?? 1);

    shape.listening(!this.isDrawingMode);

    // --- Event Listeners ---
    shape.on('click', (e) => {
      // Stop propagation so we don't click the stage immediately
      e.cancelBubble = true;
      this.handleShapeClick(shapeData.identifier, e);
    });

    shape.on('dragstart', () => this.onShapeDragStart(shapeData.identifier));
    shape.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.onShapeDragEnd(shapeData.identifier, e.target as Konva.Shape)
    );

    // Updated transform handler to sync data
    shape.on('transformend', () =>
      this.handleTransformEnd(shapeData.identifier, shape)
    );

    // Thêm listener cho sự kiện transform trong lúc resize (chỉ cho text)
    if (shapeData.type === 'text') {
      shape.on('transform', () =>
        this.handleTextTransform(
          shapeData.identifier,
          shape as Konva.Text,
          shapeData as TextData
        )
      );
    }

    shape.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) =>
      this.handleShapeContextMenu(e, shapeData)
    );

    // Specific logic for Text Double Click
    if (shapeData.type === 'text') {
      shape.on('dblclick dbltap', (e) => {
        e.cancelBubble = true;
        this.handleTextDblClick(shape as Konva.Text, shapeData as TextData);
      });
    }
    console.log(
      `Shape ${shapeData.type} (${shapeData.id}) listening:`,
      shape.listening(),
      ' visible:',
      shape.visible()
    );
    return shape;
  }

  // --- Transformer Logic ---
  protected updateTransformer(): void {
    // 1. Clean up existing transformer
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }

    // 2. If no selection, redraw layer and return
    if (this.selectedIds.size === 0) {
      this.konvaGroup.getLayer()?.batchDraw();
      return;
    }

    // 3. Find selected nodes
    const selectedNodes = Array.from(this.selectedIds)
      .map((id) => this.konvaGroup.findOne(`#${id}`))
      .filter((node): node is Konva.Shape => !!node);

    if (selectedNodes.length === 0) return;

    // 4. Determine Anchor Logic
    const node = selectedNodes[0];

    // Check Types
    const isText = node instanceof Konva.Text;
    const isLineOrArrow =
      node instanceof Konva.Line || node instanceof Konva.Arrow;

    // Define anchors based on type
    let enabledAnchors: string[] = [];

    if (isLineOrArrow) {
      // For Lines/Arrows: Only show corners.
      // Middle anchors distort slope/thickness in confusing ways.
      enabledAnchors = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    } else if (isText) {
      // For Text: Usually don't need top/bottom center (vertical stretching)
      enabledAnchors = [
        'middle-left',
        'middle-right',
        'top-left',
        'top-right',
        'bottom-left',
        'bottom-right',
      ];
    } else {
      // For Rect/Circle/Oval: Show all
      enabledAnchors = [
        'top-left',
        'top-center',
        'top-right',
        'middle-right',
        'middle-left',
        'bottom-left',
        'bottom-center',
        'bottom-right',
      ];
    }

    // 5. Create Transformer
    this.transformer = new Konva.Transformer({
      nodes: selectedNodes,
      centeredScaling: false,
      rotationSnaps: [0, 90, 180, 270],
      enabledAnchors: enabledAnchors, // Apply the specific anchors

      // Optional: Keep ratio false allows you to freely change the slope of the line/arrow
      // by dragging a corner. If true, it locks the angle.
      keepRatio: false,

      boundBoxFunc: (oldBox, newBox) => {
        // Prevent shrinking to 0
        if (newBox.width < 5 || newBox.height < 5) {
          return oldBox;
        }
        return newBox;
      },
    });

    this.konvaGroup.getLayer()?.add(this.transformer);
    this.konvaGroup.getLayer()?.batchDraw();
  }

  // --- Text Editing Logic (The TextArea Overlay) ---
  private handleTextDblClick(textNode: Konva.Text, data: TextData): void {
    // Hide node and transformer while editing
    textNode.hide();
    if (this.transformer) this.transformer.hide();

    const layer = this.konvaGroup.getLayer();
    const stage = layer?.getStage();
    if (!stage || !layer) return;

    layer.batchDraw();

    // Calculate position
    const textPosition = textNode.absolutePosition();
    const stageBox = stage.container().getBoundingClientRect();

    const areaPosition = {
      x: stageBox.left + textPosition.x,
      y: stageBox.top + textPosition.y,
    };

    // Create Textarea
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);

    // Initial value
    textarea.value = textNode.text();

    // Style the textarea to match the Konva Text
    textarea.style.position = 'absolute';
    textarea.style.top = areaPosition.y + 'px';
    textarea.style.left = areaPosition.x + 'px';

    // Calculate width/height based on scale
    // Note: textNode.width() is the box width.
    // textNode.scaleX() includes the stage scale and group scale
    const absScale = textNode.getAbsoluteScale();
    textarea.style.width = textNode.width() * absScale.x + 'px';

    // Height needs to be auto to accommodate lines, but start with current height
    // Since you use negative ScaleY in drawing helper, we use Math.abs
    textarea.style.height = textNode.height() * Math.abs(absScale.y) + 5 + 'px';

    textarea.style.fontSize = textNode.fontSize() * Math.abs(absScale.y) + 'px';
    textarea.style.border = 'none';
    textarea.style.padding = '0px';
    textarea.style.margin = '0px';
    textarea.style.overflow = 'hidden';
    textarea.style.background = 'none';
    textarea.style.outline = 'none';
    textarea.style.resize = 'none';
    textarea.style.lineHeight = textNode.lineHeight().toString();
    textarea.style.fontFamily = textNode.fontFamily();
    textarea.style.textAlign = textNode.align();
    textarea.style.color = textNode.fill() as string;

    // Handle Rotation
    const rotation = textNode.getAbsoluteRotation();
    let transform = '';
    if (rotation) {
      transform += 'rotateZ(' + rotation + 'deg)';
    }

    // Adjust for the negative scale Y if necessary
    // (If your app flips Y, the textarea might appear upside down without this,
    // or perfectly fine depending on CSS transform origin. Usually this is enough:)
    textarea.style.transformOrigin = 'left top';
    textarea.style.transform = transform;

    // Auto-focus and select
    textarea.focus();

    // --- Helper to resize textarea as user types ---
    const updateTextareaSize = () => {
      textarea.style.height = 'auto';
      textarea.style.height = textarea.scrollHeight + 'px';
    };

    textarea.addEventListener('keydown', () => {
      updateTextareaSize();
    });

    // --- Cleanup & Save Function ---
    const removeTextarea = () => {
      // Update Konva Node
      const newText = textarea.value;
      textNode.text(newText);

      // Show Node & Transformer again
      textNode.show();
      if (this.transformer) {
        this.transformer.show();
        this.transformer.forceUpdate(); // recalculate bounds
      }
      layer.batchDraw();

      // Remove DOM element
      if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
      }

      // Emit update event to persist data
      if (newText !== data.text) {
        this.eventBus.emit('shape-update-property', {
          id: data.id,
          properties: { text: newText },
          shapeData: convertShapeDataToJson(data),
        });
        // Also update local data reference
        data.text = newText;
      }
    };

    // --- Finish Editing Triggers ---

    // 1. Enter key (optional: Shift+Enter for new line)
    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault(); // prevent newline
        removeTextarea();
      }
      if (e.key === 'Escape') {
        // Revert changes? Or just close. Here we just close (save).
        removeTextarea();
      }
    });

    // 2. Click outside
    // We use a small timeout to ensure we don't catch the initial click
    setTimeout(() => {
      const handleOutsideClick = (e: MouseEvent) => {
        if (e.target !== textarea) {
          removeTextarea();
          window.removeEventListener('click', handleOutsideClick);
        }
      };
      window.addEventListener('click', handleOutsideClick);
    }, 10);
  }

  // Thêm method mới để xử lý transform trong lúc resize cho text
  private handleTextTransform(
    shapeId: string,
    textNode: Konva.Text,
    textData: TextData
  ): void {
    // Lấy scale hiện tại từ transformer
    const currentScaleX = textNode.scaleX();
    const currentScaleY = textNode.scaleY();

    // Lấy scale ban đầu từ data (scale cố định cho text)
    const originalScaleX = textData.scaleX ?? 1;
    const originalScaleY = textData.scaleY ?? -1; // Giữ nguyên scaleY âm

    // Nếu scale đã thay đổi (do transformer), cần chuyển đổi thành width/height
    if (
      currentScaleX !== originalScaleX ||
      Math.abs(currentScaleY) !== Math.abs(originalScaleY)
    ) {
      // Tính width mới dựa trên scaleX
      const newWidth = textNode.width() * (currentScaleX / originalScaleX);
      const newHeight = textNode.height() * (currentScaleY / originalScaleY);
      // Cập nhật width và reset scale về giá trị ban đầu
      textNode.width(newWidth);
      textNode.height(newHeight);
      textNode.scaleX(originalScaleX);
      textNode.scaleY(originalScaleY);

      // Force update transformer để hiển thị đúng bounds
      if (this.transformer) {
        this.transformer.forceUpdate();
      }

      textNode.getLayer()?.batchDraw();
    }
  }

  // --- Handlers ---

  private handleTransformEnd(shapeId: string, shape: Konva.Shape): void {
    const shapeData = this.data.find((s) => s.identifier === shapeId);
    if (!shapeData) return;
    if (
      shapeData.type === 'line' ||
      shapeData.type === 'arrow' ||
      shapeData.type === 'triangle_stroke' ||
      shapeData.type === 'triangle_fill' ||
      shapeData.type === 'free_draw'
    ) {
      const lineNode = shape as Konva.Line;

      // 1. Get the current transform (includes drag x/y, scale, rotation)
      const transform = lineNode.getTransform();
      const oldPoints = lineNode.points();
      const newPoints: number[] = [];

      // 2. Apply this transform to every point in the line
      for (let i = 0; i < oldPoints.length; i += 2) {
        const point = { x: oldPoints[i], y: oldPoints[i + 1] };
        // Convert local point to parent (group) coordinates
        const newPoint = transform.point(point);
        newPoints.push(newPoint.x, newPoint.y);
      }

      // 3. Reset the visual Node immediately to prevent flickering
      lineNode.points(newPoints);
      lineNode.position({ x: 0, y: 0 });
      lineNode.scale({ x: 1, y: 1 });
      lineNode.rotation(0);

      // 4. Emit TWO events:
      // First: Update the points in the data model
      this.eventBus.emit('shape-update-property', {
        id: shapeId,
        properties: { points: newPoints },
        shapeData: convertShapeDataToJson(shapeData),
      });

      // Second: Reset the transformation data (x,y,scale) in the model to 0/1
      this.eventBus.emit('shape-transformed', {
        shapeId,
        transform: {
          x: 0,
          y: 0,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
          width: lineNode.width(),
          height: lineNode.height(),
        },
        shape,
        shapeData: convertShapeDataToJson(shapeData),
      });

      return; // Stop here, do not execute the default logic below
    }
    // Xử lý đặc biệt cho text
    if (shapeData.type === 'text') {
      const textNode = shape as Konva.Text;
      const textData = shapeData as TextData;

      // Lấy width mới sau khi resize
      const newWidth = textNode.width();
      const newHeight = textNode.height();

      // Đảm bảo scale được reset về giá trị ban đầu
      const originalScaleX = textData.scaleX ?? 1;
      const originalScaleY = textData.scaleY ?? -1;

      textNode.scaleX(originalScaleX);
      textNode.scaleY(originalScaleY);

      // Cập nhật width trong data
      textData.width = newWidth;
      textData.height = newHeight;

      // Emit event với transform đã được normalize
      this.eventBus.emit('shape-transformed', {
        shapeId,
        transform: {
          x: shape.x(),
          y: shape.y(),
          rotation: shape.rotation(),
          scaleX: originalScaleX,
          scaleY: originalScaleY,
          width: newWidth,
          height: newHeight, // Giữ nguyên height
        },
        shape,
        shapeData: convertShapeDataToJson(shapeData),
      });

      return;
    }
    const transform = {
      x: shape.x(),
      y: shape.y(),
      rotation: shape.rotation(),
      scaleX: shape.scaleX(),
      scaleY: shape.scaleY(),
      width: shape.width(),
      height: shape.height(),
    };

    this.eventBus.emit('shape-transformed', {
      shapeId,
      transform,
      shape,
      shapeData: convertShapeDataToJson(shapeData),
    });
  }

  private handleShapeContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    shapeData: ShapeData
  ): void {
    e.evt.preventDefault();

    const stage = this.konvaGroup.getStage();
    if (!stage) return;

    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return;

    const container = stage.container();
    const containerRect = container.getBoundingClientRect();

    this.eventBus.emit('shape-context-menu', {
      shapeId: shapeData.id,
      shapeData: convertShapeDataToJson(shapeData),
      top: pointerPos.y + containerRect.top,
      left: pointerPos.x + containerRect.left,
    });
  }

  // --- Drawing Implementations ---

  private drawRectangle(data: RectangleData): Konva.Rect {
    return new Konva.Rect({
      x: data.x,
      y: data.y,
      width: data.width,
      height: data.height,
      fill: data.fill || 'transparent',
      stroke: data.stroke || '#1976d2',
      strokeWidth: data.strokeWidth || 2,
      cornerRadius: data.cornerRadius || 0,
    });
  }

  private drawCircle(data: CircleData): Konva.Circle {
    return new Konva.Circle({
      x: data.x,
      y: data.y,
      radius: data.radius,
      fill: data.fill || 'transparent',
      stroke: data.stroke || '#1976d2',
      strokeWidth: data.strokeWidth || 2,
    });
  }

  private drawOval(data: OvalData): Konva.Ellipse {
    return new Konva.Ellipse({
      x: data.x,
      y: data.y,
      radiusX: data.radiusX,
      radiusY: data.radiusY,
      fill: data.fill || 'transparent',
      stroke: data.stroke || '#1976d2',
      strokeWidth: data.strokeWidth || 2,
    });
  }

  private drawLine(data: LineData): Konva.Line {
    return new Konva.Line({
      x: data.x || 0,
      y: data.y || 0,
      points: data.points,
      stroke: data.stroke || '#1976d2',
      strokeWidth: data.strokeWidth || 2,
      lineCap: 'round',
      lineJoin: 'round',
    });
  }

  private drawArrow(data: ArrowData): Konva.Arrow {
    return new Konva.Arrow({
      x: data.x || 0,
      y: data.y || 0,
      points: data.points,
      stroke: data.stroke || '#1976d2',
      strokeWidth: data.strokeWidth || 2,
      fill: data.stroke || '#1976d2',
      pointerLength: data.pointerLength || 20,
      pointerWidth: data.pointerWidth || 20,
      lineCap: 'round',
      lineJoin: 'round',
    });
  }

  private drawText(data: TextData): Konva.Text {
    return new Konva.Text({
      x: data.x,
      y: data.y,
      text: data.text,
      fontSize: data.fontSize,
      fontFamily: data.fontFamily,
      fontStyle: data.fontStyle,
      align: data.align,
      draggable: true,
      width: data.width,
      //height: data.height,
      scaleX: data.scaleX,
      scaleY: data.scaleY,
    });
  }
  private drawTriangle(data: TriangleData): Konva.Line {
    return new Konva.Line({
      x: data.x || 0,
      y: data.y || 0,
      points: data.points,
      stroke: data.stroke || '#1976d2',
      strokeWidth: data.strokeWidth || 2,
      fill: data.fill || 'transparent',
      closed: true, // Make it a shape, not just a line
      lineJoin: 'round',
    });
  }

  private drawFreeDraw(data: FreeDrawData): Konva.Line {
    return new Konva.Line({
      x: data.x || 0,
      y: data.y || 0,
      points: data.points,
      stroke: data.stroke || '#1976d2',
      strokeWidth: data.strokeWidth || 2,
      lineCap: 'round',
      lineJoin: 'round',
      tension: 0.5, // Smooth the line
    });
  }
  // Inside ShapeRenderer.ts

  private handleShapeClick(
    shapeId: string,
    e?: Konva.KonvaEventObject<MouseEvent>
  ): void {
    const isModifierPressed =
      e?.evt.shiftKey || e?.evt.ctrlKey || e?.evt.metaKey;

    // 1. If NO modifier key is pressed, this is a "Single Select".
    // We must clear all OTHER selections first.
    if (!isModifierPressed) {
      // If we are clicking a shape that is already selected,
      // and it's the ONLY thing selected, we don't need to do anything (keep it selected).
      // If multiple things were selected, we clear the others and keep just this one.
      if (this.selectedIds.has(shapeId) && this.selectedIds.size === 1) {
        // Already selected, do nothing
      } else {
        // Clear everything else
        this.selectedIds.clear();
        this.selectedIds.add(shapeId);
      }
    }
    // 2. If Modifier IS pressed (Shift/Ctrl), toggle this specific shape
    else {
      if (this.selectedIds.has(shapeId)) {
        this.selectedIds.delete(shapeId);
      } else {
        this.selectedIds.add(shapeId);
      }
    }

    // 3. Update UI
    this.updateTransformer();

    this.eventBus.emit('shape-selection-changed', {
      selectedIds: Array.from(this.selectedIds),
      shapeId,
    });
  }

  private onShapeDragStart(shapeId: string): void {
    this.eventBus.emit('shape-drag-start', { shapeId });
  }

  private onShapeDragEnd(shapeId: string, target: Konva.Shape): void {
    const newPosition = { x: target.x(), y: target.y() };

    // [FIX] Update local data source so drawAll uses the new position
    const shapeData = this.data.find((s) => s.identifier === shapeId);
    if (shapeData) {
      shapeData.x = newPosition.x;
      shapeData.y = newPosition.y;
      this.eventBus.emit('shape-dragged', {
        shapeId,
        newPosition,
        shape: target,
        shapeData: convertShapeDataToJson(shapeData),
      });
    }else{
      this.eventBus.emit('shape-dragged', {
        shapeId,
        newPosition,
        shape: target,
        shapeData: shapeData,
      });
    }

    
  }

  // --- Base Class Implementation overrides ---

  protected getType(): string {
    return 'shape';
  }

  // Override applyHighlight to NOT use stroke for selection if using Transformer,
  // OR keep it to show "selected" state color.
  protected applyHighlight(shapeId: string): void {
    const shape = this.konvaGroup.findOne(`#${shapeId}`) as Konva.Shape;
    // We rely on Transformer for visual feedback, but we can also change stroke color
    // if you want to indicate selection visually even without transformer handles
  }

  protected removeHighlight(shapeId: string): void {
    // Optional: Reset stroke color if you changed it in applyHighlight
  }

  drawAll(): void {
    this.konvaGroup.destroyChildren();

    // Reset transformer reference
    this.transformer = null;

    this.data.forEach((shapeData) => {
      const shape = this.drawSingle(shapeData);
      this.konvaGroup.add(shape);
    });
    this.konvaGroup.getLayer()?.batchDraw();
  }

  public setShapesListening(enabled: boolean): void {
    this.isDrawingMode = !enabled;

    // Destroy transformer if we enter drawing mode
    if (this.isDrawingMode && this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
      this.selectedIds.clear();
    }

    const children = this.konvaGroup.getChildren();
    const shapes = children.filter((child) => {
      return (
        child instanceof Konva.Rect ||
        child instanceof Konva.Circle ||
        child instanceof Konva.Ellipse ||
        child instanceof Konva.Line ||
        child instanceof Konva.Arrow ||
        child instanceof Konva.Text
      );
    });

    shapes.forEach((shape) => {
      shape.listening(enabled);
      shape.draggable(enabled);
    });

    this.konvaGroup.getLayer()?.batchDraw();
  }

  public updateShapeProperties(
    shapeId: string,
    properties: {
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
    }
  ): void {
    const shape = this.konvaGroup.findOne(`#${shapeId}`) as Konva.Shape;
    if (!shape) return;

    if (properties.fill !== undefined) shape.fill(properties.fill);
    if (properties.stroke !== undefined) shape.stroke(properties.stroke);
    if (properties.strokeWidth !== undefined)
      shape.strokeWidth(properties.strokeWidth);

    const shapeData = this.data.find((s) => s.identifier === shapeId);
    if (shapeData) {
      if (properties.fill !== undefined) shapeData.fill = properties.fill;
      if (properties.stroke !== undefined) shapeData.stroke = properties.stroke;
      if (properties.strokeWidth !== undefined)
        shapeData.strokeWidth = properties.strokeWidth;
    }

    this.konvaGroup.getLayer()?.batchDraw();
  }

  public updateTextProperties(
    shapeId: string,
    properties: {
      fontSize?: number;
      fontFamily?: string;
      fontStyle?: string;
    }
  ): void {
    const shape = this.konvaGroup.findOne(`#${shapeId}`) as Konva.Text;
    if (!shape || !(shape instanceof Konva.Text)) return;

    if (properties.fontSize !== undefined) {
      shape.fontSize(properties.fontSize);
    }
    if (properties.fontFamily !== undefined) {
      shape.fontFamily(properties.fontFamily);
    }
    if (properties.fontStyle !== undefined) {
      shape.fontStyle(properties.fontStyle);
    }

    const shapeData = this.data.find((s) => s.identifier === shapeId) as
      | TextData
      | undefined;
    if (shapeData && shapeData.type === 'text') {
      if (properties.fontSize !== undefined)
        shapeData.fontSize = properties.fontSize;
      if (properties.fontFamily !== undefined)
        shapeData.fontFamily = properties.fontFamily;
      if (properties.fontStyle !== undefined)
        shapeData.fontStyle = properties.fontStyle;
    }

    // Force transformer update if exists
    if (this.transformer) {
      this.transformer.forceUpdate();
    }

    this.konvaGroup.getLayer()?.batchDraw();
  }
  public clearSelection(): void {
    if (this.selectedIds.size === 0) return;

    this.selectedIds.clear();
    this.updateTransformer();

    this.eventBus.emit('shape-selection-changed', {
      selectedIds: [],
      shapeId: null,
    });
  }
}
