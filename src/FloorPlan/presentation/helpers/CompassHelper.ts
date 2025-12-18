import Konva from 'konva';

export interface CompassConfig {
  radius: number;
  position: { x: number; y: number };
  strokeColor: string;
  fillColor: string;
  northColor: string;
  arrowColor: string;
  textColor: string;
}

export class CompassHelper {
  private stage: Konva.Stage;
  private compassLayer: Konva.Layer | null = null;
  private compassGroup: Konva.Group | null = null;
  private heading: number = 0;
  private config: CompassConfig;
  private updatePositionHandler: (() => void) | null = null;

  constructor(stage: Konva.Stage, config?: Partial<CompassConfig>) {
    this.stage = stage;
    this.config = {
      radius: 40,
      position: { x: 80, y: 80 }, // Top-right corner
      strokeColor: '#333333',
      fillColor: 'rgba(255, 255, 255, 0.9)',
      northColor: '#ff0000',
      arrowColor: '#0066ff',
      textColor: '#000000',
      ...config,
    };
    this.init();
  }

  private init(): void {
    // Create a separate layer for compass (always on top)
    // This layer should not be affected by stage transformations
    this.compassLayer = new Konva.Layer({
      name: 'compassLayer',
      // Prevent this layer from being affected by stage scale/position
      listening: false,
    });
    this.stage.add(this.compassLayer);
    this.compassLayer.moveToTop();

    // Calculate position for top-right corner of viewport
    this.updatePosition();

    // Create compass group
    this.compassGroup = new Konva.Group({
      name: 'compassGroup',
      listening: false, // Don't interfere with stage interactions
    });

    this.compassLayer.add(this.compassGroup);
    this.drawCompass();

    // Listen to stage events to keep compass at fixed viewport position
    // We need to update on resize, drag, and zoom to keep compass at viewport corner
    this.updatePositionHandler = () => {
      // Use requestAnimationFrame to ensure update happens after stage transformation
      requestAnimationFrame(() => {
        this.updatePosition();
      });
    };

    // Update position when stage is dragged or zoomed
    // Note: Konva doesn't emit a generic "resize"/"scale" event reliably, so we listen to
    // attribute change events as well.
    this.stage.on('dragmove', this.updatePositionHandler);
    this.stage.on('dragend', this.updatePositionHandler);
    this.stage.on('wheel', this.updatePositionHandler);
    this.stage.on(
      'xChange yChange scaleXChange scaleYChange',
      this.updatePositionHandler
    );
  }

  /**
   * Update compass position to top-right corner of viewport
   * This calculates position in stage coordinates to keep compass at fixed viewport position
   *
   * In Konva, to keep an element fixed to viewport:
   * 1. Get viewport coordinates (container coordinates)
   * 2. Convert to stage coordinates accounting for stage transformations
   * 3. Position the element at that location
   */
  private updatePosition(): void {
    if (!this.compassGroup) return;

    const stageWidth = this.stage.width();
    const radius = this.config.radius;
    const padding = 20;

    // Viewport top-right corner in viewport/container coordinates: (stageWidth, 0)
    // We want compass at: (stageWidth - radius - padding, radius + padding) in viewport coordinates

    const viewportX = stageWidth - radius - padding;
    const viewportY = radius + padding;

    // Convert viewport coords -> stage coords using inverse absolute transform (robust for pan+zoom)
    const inv = this.stage.getAbsoluteTransform().copy().invert();
    const p = inv.point({ x: viewportX, y: viewportY });

    // Keep compass size constant in screen pixels by counter-scaling
    const sx = this.stage.scaleX() || 1;
    const sy = this.stage.scaleY() || 1;
    this.compassGroup.scale({ x: 1 / sx, y: 1 / sy });

    this.compassGroup.position({ x: p.x, y: p.y });
    this.config.position = { x: p.x, y: p.y };

    if (this.compassLayer) {
      this.compassLayer.draw();
    }
  }

  /**
   * Set heading and update compass
   */
  public setHeading(heading: number): void {
    this.heading = heading;
    this.drawCompass();
  }

  /**
   * Get current heading
   */
  public getHeading(): number {
    return this.heading;
  }

  /**
   * Draw compass with current heading
   */
  private drawCompass(): void {
    if (!this.compassGroup) return;

    // Clear previous compass
    this.compassGroup.destroyChildren();

    const radius = this.config.radius;

    // Outer circle (compass background)
    const outerCircle = new Konva.Circle({
      x: 0,
      y: 0,
      radius: radius,
      fill: this.config.fillColor,
      stroke: this.config.strokeColor,
      strokeWidth: 2,
      listening: false,
    });
    this.compassGroup.add(outerCircle);

    // Inner circle (compass center)
    const innerCircle = new Konva.Circle({
      x: 0,
      y: 0,
      radius: 5,
      fill: this.config.strokeColor,
      listening: false,
    });
    this.compassGroup.add(innerCircle);

    // Draw cardinal directions (N, S, E, W)
    const directions = [
      { label: 'N', angle: 0, color: this.config.northColor },
      { label: 'E', angle: 90, color: this.config.textColor },
      { label: 'S', angle: 180, color: this.config.textColor },
      { label: 'W', angle: 270, color: this.config.textColor },
    ];

    directions.forEach((dir) => {
      const angleRad = (dir.angle * Math.PI) / 180;
      const x = Math.sin(angleRad) * (radius - 15);
      const y = -Math.cos(angleRad) * (radius - 15); // Negative for screen coordinates

      const text = new Konva.Text({
        x: x - 6,
        y: y - 8,
        text: dir.label,
        fontSize: 12,
        fontFamily: 'Arial',
        fontStyle: 'bold',
        fill: dir.color,
        listening: false,
      });
      this.compassGroup!.add(text);

      // Draw direction line
      const lineLength = radius - 20;
      const lineX = Math.sin(angleRad) * lineLength;
      const lineY = -Math.cos(angleRad) * lineLength;

      const directionLine = new Konva.Line({
        points: [0, 0, lineX, lineY],
        stroke: dir.color,
        strokeWidth: dir.label === 'N' ? 2 : 1,
        listening: false,
      });
      this.compassGroup!.add(directionLine);
    });

    // Draw heading arrow (points to the direction from ARKit)
    const headingRad = (this.heading * Math.PI) / 180;
    const arrowLength = radius - 10;
    const arrowX = Math.sin(headingRad) * arrowLength;
    const arrowY = -Math.cos(headingRad) * arrowLength; // Negative for screen coordinates

    // Main arrow line
    const arrowLine = new Konva.Line({
      points: [0, 0, arrowX, arrowY],
      stroke: this.config.arrowColor,
      strokeWidth: 3,
      lineCap: 'round',
      listening: false,
    });
    this.compassGroup!.add(arrowLine);

    // Arrow head
    const headSize = 12;
    const headAngle1 = headingRad - (30 * Math.PI) / 180;
    const headAngle2 = headingRad + (30 * Math.PI) / 180;

    const headX1 = arrowX - Math.sin(headAngle1) * headSize;
    const headY1 = arrowY + Math.cos(headAngle1) * headSize;
    const headX2 = arrowX - Math.sin(headAngle2) * headSize;
    const headY2 = arrowY + Math.cos(headAngle2) * headSize;

    const arrowHead = new Konva.Line({
      points: [arrowX, arrowY, headX1, headY1, arrowX, arrowY, headX2, headY2],
      stroke: this.config.arrowColor,
      strokeWidth: 3,
      lineCap: 'round',
      listening: false,
    });
    this.compassGroup!.add(arrowHead);

    // Heading text below compass
    const headingText = new Konva.Text({
      x: -40,
      y: radius + 10,
      text: `${this.heading.toFixed(1)}°`,
      fontSize: 12,
      fontFamily: 'Arial',
      fill: this.config.textColor,
      listening: false,
    });
    this.compassGroup!.add(headingText);

    const directionText = this.getDirectionText(this.heading);
    const directionLabel = new Konva.Text({
      x: -30,
      y: radius + 25,
      text: directionText,
      fontSize: 10,
      fontFamily: 'Arial',
      fill: this.config.textColor,
      listening: false,
    });
    this.compassGroup!.add(directionLabel);

    // Redraw layer
    if (this.compassLayer) {
      this.compassLayer.draw();
    }
  }

  /**
   * Get direction text from heading (e.g., "205° SW")
   */
  private getDirectionText(heading: number): string {
    const directions = [
      'N',
      'NNE',
      'NE',
      'ENE',
      'E',
      'ESE',
      'SE',
      'SSE',
      'S',
      'SSW',
      'SW',
      'WSW',
      'W',
      'WNW',
      'NW',
      'NNW',
    ];
    const index = Math.round(heading / 22.5) % 16;
    return directions[index];
  }

  /**
   * Update compass position (useful for responsive design)
   * Position is calculated relative to stage size (top-right corner)
   */
  public setPosition(x?: number, y?: number): void {
    if (x !== undefined && y !== undefined) {
      this.config.position = { x, y };
      if (this.compassGroup) {
        this.compassGroup.position({ x, y });
        if (this.compassLayer) {
          this.compassLayer.draw();
        }
      }
    } else {
      // Auto-calculate position for top-right corner
      this.updatePosition();
    }
  }

  /**
   * Show/hide compass
   */
  public setVisible(visible: boolean): void {
    if (this.compassLayer) {
      this.compassLayer.visible(visible);
      this.compassLayer.draw();
    }
  }

  /**
   * Destroy compass
   */
  public destroy(): void {
    // Remove event listeners (only ours)
    if (this.stage && this.updatePositionHandler) {
      this.stage.off('dragmove', this.updatePositionHandler);
      this.stage.off('dragend', this.updatePositionHandler);
      this.stage.off('wheel', this.updatePositionHandler);
      this.stage.off(
        'xChange yChange scaleXChange scaleYChange',
        this.updatePositionHandler
      );
      this.updatePositionHandler = null;
    }

    if (this.compassLayer) {
      this.compassLayer.destroy();
      this.compassLayer = null;
      this.compassGroup = null;
    }
  }
}
