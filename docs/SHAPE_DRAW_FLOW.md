# Shape Drawing Flow - Flow Vẽ Shape Hiện Tại

## Tổng Quan

Flow vẽ shape sử dụng React/Next.js frontend và FloorPlanViewer backend. Shapes được vẽ bằng cách drag (kéo thả) trên canvas, ngoại trừ TEXT được tạo ngay khi click.

## Kiến Trúc

### Frontend (React/Next.js)

- **Page Component**: `demo-webcad/app/2d/page.tsx`
- **Sidebar Component**: `demo-webcad/app/2d/components/SidebarLeft.tsx`

### Backend (TypeScript/FloorPlan)

- **Viewer**: `src/FloorPlan/presentation/FloorPlanViewer.ts`
- **Helper**: `src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts`
- **Renderer**: `src/FloorPlan/presentation/renderers/ShapeRenderer.ts`
- **Model**: `src/FloorPlan/domain/models/FloorPlan.ts`

## Function + Event Timeline (TL;DR)

```
SidebarLeft (onClick shape button)
  └─ call onDrawShape(shapeType)
Page2D.handleDrawShape(shapeType)
  └─ viewerRef.current.enableShapeDrawing(shapeType)
FloorPlanViewer.enableShapeDrawing(shapeType)
  ├─ Disable room drawing mode
  ├─ Lazy init ShapeDrawingHelper
  ├─ Disable shape listening (setShapesListening(false))
  ├─ Listen to 'shape-drawn' event
  └─ shapeHelper.enable(config)
ShapeDrawingHelper.enable(config)
  ├─ Set cursor to 'crosshair'
  └─ Add stage listeners: mousedown, mousemove, mouseup

[User Interaction - Drawing]
ShapeDrawingHelper.handleMouseDown
  ├─ TEXT: createTextWithDefaults() → emit 'shape-drawn'
  └─ Other: Set startPoint, isDrawing = true
       └─ FREE_DRAW: Initialize freeDrawPoints array

ShapeDrawingHelper.handleMouseMove
  ├─ TEXT (not drawing): updateTextPreview()
  ├─ FREE_DRAW: Accumulate points → updateFreeDrawPreview()
  └─ Other: updatePreview(startPoint, currentPoint)

ShapeDrawingHelper.handleMouseUp
  ├─ TEXT: Skip (already created on mousedown)
  ├─ FREE_DRAW: finishFreeDrawing() → emit 'shape-drawn'
  └─ Other: finishDrawing(startPoint, endPoint) → emit 'shape-drawn'

ShapeDrawingHelper.finishDrawing / finishFreeDrawing / createTextWithDefaults
  └─ eventBus.emit('shape-drawn', { shapeData, config })

FloorPlanViewer.handleShapeDrawn(shapeData)
  ├─ Add shape to floorPlan.shapes[]
  ├─ eventBus.emit('shape-created', { shapeData, floorPlan })
  └─ render(true) hoặc shapeRenderer.updateData() + drawAll()

Page2D.handleShapeCreated(payload)
  └─ Update state if needed (hiện tại chỉ log)

ShapeRenderer.drawAll()
  └─ Render shapes từ floorPlan.shapes[]
```

## Chi Tiết Từng Bước

### 1. Khởi Tạo Drawing Mode

**File**: `src/FloorPlan/presentation/FloorPlanViewer.ts`

```1508:1578:src/FloorPlan/presentation/FloorPlanViewer.ts
  enableShapeDrawing(shapeType: ShapeType | null): void {
    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error('Cannot initialize shape drawing: stage/layers not ready');
      return;
    }

    console.log('[enableShapeDrawing] Enable shape drawing', shapeType);

    if (!shapeType) {
      console.log('[enableShapeDrawing] Disable shape drawing');
      // Disable shape drawing và restore các settings
      this.shapeHelper?.disable();

      if (this.shapeRenderer) {
        this.shapeRenderer.setShapesListening(true);
      }

      // Re-enable stage dragging
      if (this.stage) {
        this.stage.draggable(true);
      }

      // Re-enable room dragging

      // Clear selection
      this.selectedElementType = null;

      return;
    }

    // Disable other drawing modes (chỉ khi enable shape drawing)
    this.disableRoomDrawing();
    // this.disableEquipmentDrawing();

    // Lazy initialize shape helper
    if (!this.shapeHelper) {
      this.shapeHelper = new ShapeDrawingHelper(
        this.stage,
        this.mainLayer,
        this.floorPlanGroup,
        this.eventBus,
        this.scale
      );
    }

    // Disable listening cho shapes khi đang ở chế độ vẽ
    if (this.shapeRenderer) {
      this.shapeRenderer.setShapesListening(false);
    }

    // Listen for shape drawn events
    if (!this.eventBus.getListenerCount('shape-drawn')) {
      this.eventBus.on('shape-drawn', (payload: any) => {
        this.handleShapeDrawn(payload.shapeData);
      });
    }

    // Configure and enable shape drawing
    const config = {
      type: shapeType,
      stroke: '#1976d2',
      strokeWidth: 0.05,
      fill: 'transparent',
    };

    this.shapeHelper.enable(config);
    this.selectedElementType = 'shape';

    // Disable stage dragging when drawing
    this.stage.draggable(false);
  }
```

**Các bước**:

1. Kiểm tra stage/layers đã sẵn sàng
2. Disable room drawing mode
3. Lazy init `ShapeDrawingHelper` nếu chưa có
4. Disable shape listening (để tránh click vào shapes khi đang vẽ)
5. Đăng ký listener cho event `shape-drawn`
6. Tạo config và enable shape helper
7. Disable stage dragging

### 2. ShapeDrawingHelper - Xử Lý Drawing

**File**: `src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts`

#### Enable Drawing

```42:57:src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts
  enable(config: ShapeDrawConfig): void {
    if (this.isEnabled) {
      this.config = config; // Cập nhật config mới
      this.clearPreview(); // Clear preview cũ nếu có
      return; // Không cần add listeners lại
    }

    this.isEnabled = true;
    this.config = config;
    this.setCursor('crosshair');

    // Add event listeners
    this.stage.on('mousedown', this.handleMouseDown);
    this.stage.on('mousemove', this.handleMouseMove);
    this.stage.on('mouseup', this.handleMouseUp);
  }
```

#### Mouse Down Handler

```76:96:src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts
  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.config) return;

    this.stopEvent(e);
    const pos = this.getCurrentMousePosition() || { x: 0, y: 0 };

    // For text type, create immediately with default dimensions
    if (this.config.type === ShapeType.TEXT) {
      this.clearPreview(); // Clear preview before creating
      this.createTextWithDefaults(pos);
      return;
    }

    this.startPoint = pos;
    this.isDrawing = true;

    // For free draw, start accumulating points
    if (this.config.type === ShapeType.FREE_DRAW) {
      this.freeDrawPoints = [pos];
    }
  };
```

**Logic**:

- **TEXT**: Tạo ngay với kích thước mặc định
- **FREE_DRAW**: Khởi tạo mảng points
- **Other**: Lưu startPoint và bật isDrawing

#### Mouse Move Handler

```98:132:src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts
  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.config) return;

    const currentPoint = this.getCurrentMousePosition();
    if (!currentPoint) return;

    // For text type, show preview when not drawing (before click)
    if (this.config.type === ShapeType.TEXT && !this.isDrawing) {
      this.updateTextPreview(currentPoint);
      return;
    }

    // For other shapes, need to be in drawing mode
    if (!this.isDrawing || !this.startPoint) return;

    // For free draw, accumulate points and update preview line
    if (this.config.type === ShapeType.FREE_DRAW) {
      // Calculate distance from last point to avoid too many points
      const lastPoint = this.freeDrawPoints[this.freeDrawPoints.length - 1];
      const distance = Math.sqrt(
        Math.pow(currentPoint.x - lastPoint.x, 2) +
          Math.pow(currentPoint.y - lastPoint.y, 2)
      );

      // Only add point if it's far enough from the last point (smoothing)
      if (distance > 0.05) {
        this.freeDrawPoints.push(currentPoint);
      }

      this.updateFreeDrawPreview();
    } else {
      // For other shapes, use start and end point
      this.updatePreview(this.startPoint, currentPoint);
    }
  };
```

**Logic**:

- **TEXT (not drawing)**: Hiển thị preview text
- **FREE_DRAW**: Tích lũy points (với khoảng cách tối thiểu để làm mượt)
- **Other**: Cập nhật preview từ startPoint đến currentPoint

#### Mouse Up Handler

```134:174:src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts
  handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.config) return;

    // Skip mouse up for text type (already created on mouse down)
    if (this.config.type === ShapeType.TEXT) {
      return;
    }

    if (!this.isDrawing || !this.startPoint) return;

    this.stopEvent(e);

    // For free draw, use accumulated points
    if (this.config.type === ShapeType.FREE_DRAW) {
      const currentPoint = this.getCurrentMousePosition();
      if (currentPoint && this.freeDrawPoints.length > 0) {
        // Add final point if different from last
        const lastPoint = this.freeDrawPoints[this.freeDrawPoints.length - 1];
        if (
          Math.abs(currentPoint.x - lastPoint.x) > 0.01 ||
          Math.abs(currentPoint.y - lastPoint.y) > 0.01
        ) {
          this.freeDrawPoints.push(currentPoint);
        }
      }

      // Need at least 2 points for a valid free draw
      if (this.freeDrawPoints.length >= 2) {
        this.finishFreeDrawing();
      }

      this.freeDrawPoints = [];
    } else {
      const endPoint = this.getCurrentMousePosition();
      if (!endPoint) return;
      this.finishDrawing(this.startPoint, endPoint);
    }

    this.isDrawing = false;
    this.startPoint = null;
  };
```

**Logic**:

- **TEXT**: Bỏ qua (đã tạo ở mousedown)
- **FREE_DRAW**: Hoàn thành với mảng points (cần ít nhất 2 points)
- **Other**: Hoàn thành với startPoint và endPoint

### 3. Tạo Shape Data và Emit Event

#### Finish Drawing (Normal Shapes)

```245:256:src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts
  private finishDrawing(startPoint: Point, endPoint: Point): void {
    this.clearPreview();

    if (!this.config) return;

    const shapeData = this.createShapeData(startPoint, endPoint);

    this.eventBus.emit('shape-drawn', {
      shapeData: shapeData,
      config: this.config,
    });
  }
```

#### Finish Free Drawing

```258:269:src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts
  private finishFreeDrawing(): void {
    this.clearPreview();

    if (!this.config || this.freeDrawPoints.length < 2) return;

    const shapeData = this.createFreeDrawShapeData();

    this.eventBus.emit('shape-drawn', {
      shapeData: shapeData,
      config: this.config,
    });
  }
```

#### Create Text

```271:306:src/FloorPlan/presentation/drawing/ShapeDrawingHelper.ts
  private createTextWithDefaults(position: Point): void {
    if (!this.config || this.config.type !== ShapeType.TEXT) return;

    const scaleRatio = DEFAULT_TEXT_HEIGHT / VIRTUAL_FONT_SIZE;
    // Generate unique identifier for this instance
    const identifier = `shape_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    // Use identifier as id to ensure each textbox has unique ID
    const uniqueId = identifier;

    const shapeData: TextData = {
      identifier: identifier,
      type: ShapeType.TEXT,
      x: position.x,
      y: position.y,
      width: DEFAULT_TEXT_WIDTH / scaleRatio, // Virtual width
      height: DEFAULT_TEXT_HEIGHT, // Real world height
      text: 'TextBox',
      fontSize: VIRTUAL_FONT_SIZE,
      fontFamily: 'Arial',
      fontStyle: 'bold',
      align: 'center',
      scaleX: scaleRatio,
      scaleY: -scaleRatio,
      stroke: this.config.stroke || '#1976d2',
      strokeWidth: this.config.strokeWidth || 2,
      draggable: true,
      id: 200010, // Use unique identifier as id
      meta: initMetaData(200010),
      fill: 'transparent',
    };

    this.eventBus.emit('shape-drawn', {
      shapeData: shapeData,
      config: this.config,
    });
  }
```

### 4. Xử Lý Shape Drawn Event

**File**: `src/FloorPlan/presentation/FloorPlanViewer.ts`

```1581:1605:src/FloorPlan/presentation/FloorPlanViewer.ts
  private handleShapeDrawn(shapeData: ShapeData): void {
    if (!this.floorPlan) {
      console.warn('FloorPlan not initialized');
      return;
    }

    // Add shape to floor plan data
    if (!this.floorPlan.shapes) {
      this.floorPlan.shapes = [];
    }
    this.floorPlan.shapes.push(shapeData);

    // Emit event for React component
    this.eventBus.emit('shape-created', {
      shapeData: convertShapeDataToJson(shapeData),
      floorPlan: this.floorPlan,
    });

    // Re-render với isUpdate=true để không gọi fitToScreen
    this.render(true);

    // Hoặc chỉ update shape renderer thay vì render toàn bộ
    if (this.shapeRenderer) {
      this.shapeRenderer.updateData(this.floorPlan.shapes);
      this.shapeRenderer.drawAll();
    }
  }
```

**Các bước**:

1. Thêm shape vào `floorPlan.shapes[]`
2. Emit event `shape-created` cho React component
3. Re-render (hoặc chỉ update shape renderer)

### 5. Frontend Handler

**File**: `demo-webcad/app/2d/page.tsx`

```344:347:demo-webcad/app/2d/page.tsx
    const handleShapeCreated = (payload: any) => {
      console.log('Shape created:', payload);
      // Update floor plan state if needed
    };
```

Hiện tại handler chỉ log, có thể mở rộng để update state nếu cần.

### 6. Render Shape

**File**: `src/FloorPlan/presentation/renderers/ShapeRenderer.ts`

ShapeRenderer vẽ shapes từ `floorPlan.shapes[]`:

```28:119:src/FloorPlan/presentation/renderers/ShapeRenderer.ts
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

    shape.on('contextmenu', (e: Konva.KonvaEventObject<MouseEvent>) =>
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
```

## Các Loại Shape Được Hỗ Trợ

1. **RECT_STROKE / RECT_FILL**: Hình chữ nhật (có viền / có fill)
2. **CIRCLE_STROKE / CIRCLE_FILL**: Hình tròn
3. **OVAL_STROKE / OVAL_FILL**: Hình oval
4. **TRIANGLE_STROKE / TRIANGLE_FILL**: Hình tam giác
5. **LINE**: Đường thẳng
6. **ARROW**: Mũi tên
7. **TEXT**: Text box (tạo ngay khi click)
8. **FREE_DRAW**: Vẽ tự do (tích lũy points)

## Events

### `shape-drawn`

- **Emit từ**: `ShapeDrawingHelper`
- **Payload**: `{ shapeData: ShapeData, config: ShapeDrawConfig }`
- **Listener**: `FloorPlanViewer.handleShapeDrawn()`

### `shape-created`

- **Emit từ**: `FloorPlanViewer.handleShapeDrawn()`
- **Payload**: `{ shapeData: ShapeData (JSON), floorPlan: FloorPlan }`
- **Listener**: `Page2D.handleShapeCreated()`

### `shape-selection-changed`

- **Emit từ**: `ShapeRenderer.handleShapeClick()`
- **Payload**: `{ selectedIds: string[] }`
- **Listener**: `Page2D.handleShapeSelectionChanged()`

### `shape-context-menu`

- **Emit từ**: `ShapeRenderer.handleShapeContextMenu()`
- **Payload**: `{ shapeId: string, shapeData: NewFormatItem, top: number, left: number }`
- **Listener**: `Page2D.handleShapeContextMenu()`

## Lưu Ý

1. **TEXT shape**: Được tạo ngay khi click (không cần drag)
2. **FREE_DRAW**: Tích lũy points trong quá trình vẽ để tạo đường cong mượt
3. **Preview**: Hiển thị preview trong lúc vẽ với opacity 0.7
4. **Shape Listening**: Bị disable khi đang ở chế độ vẽ để tránh click vào shapes
5. **Stage Dragging**: Bị disable khi đang vẽ shape
