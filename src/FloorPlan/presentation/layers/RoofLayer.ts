import Konva from 'konva';
import { HipLineController } from '../roof/HipLineController';
import { RidgeLineCalculator } from '../roof/RidgeLineCalculator';
import { EventBus } from '../../core/EventBus';
import { FloorPlan } from '../../domain/models/FloorPlan';
import { RoofEntity } from '../../../Optiframe/Entity';
import { RoofHandler } from '../../../Optiframe/Handler';

/**
 * Configuration for RoofLayer
 */
export interface RoofLayerConfig {
  /** The parent Konva Group to add the roof layer into (e.g. floorPlanGroup) */
  parentGroup: Konva.Group;
  /** Whether the layer is initially visible (default: true) */
  visible?: boolean;
  /** z-index within the parent group */
  zIndex?: number;
}

/**
 * Type of roof style
 */
export type RoofStyle =
  | 'hip'
  | 'gable'
  | 'shed'
  | 'flat'
  | 'snow-retaining'
  | 'irimoya';

/**
 * Type of roof (existing or planned)
 */
export type RoofType = 'existing' | 'plan';

/**
 * A single roof polygon entry (input data shape)
 */
export type ShedRoofDirection = 'down' | 'up' | 'right' | 'left';

export interface RoofPolygonData {
  /** Unique identifier for the roof */
  identifier: string;
  /** Array of 2D points forming the roof outline (in world units) */
  points: { x: number; y: number }[];
  /** Style of the roof (ageometric style) */
  style?: RoofStyle;
  /** Type of the roof (existing/plan) */
  type?: RoofType;
  /** General overhang for hip/flat/shed styles (mm) */
  overhang?: number;
  /** Gable-only: Hiên – eave overhang on long sides (mm) */
  eaveOverhang?: number;
  /** Gable-only: Hồi – gable overhang at short ends (mm) */
  gableOverhang?: number;
  /** Optional rise (height) */
  rise?: number;
  /** Optional run (horizontal projection) */
  run?: number;
  /** Optional direction of the roof slope, useful for 'shed' style */
  direction?: ShedRoofDirection;
  /** Optional fill color (CSS color string or rgba) */
  fillColor?: string;
  /** Optional stroke color */
  strokeColor?: string;
  /** Optional stroke width (world units) */
  strokeWidth?: number;
  /** Optional label text */
  label?: string;
  /** Optional metadata for custom use */
  metadata?: Record<string, unknown>;
}

/**
 * RoofLayer
 *
 * A Konva layer wrapper that renders roof polygons on the 2D floor plan stage.
 * Follows the same pattern as SitescanLayer so it integrates with FloorPlanViewer
 * via `getFloorPlanGroup()`.
 *
 * Usage:
 * ```ts
 * const roofLayer = new RoofLayer({ parentGroup: viewer.getFloorPlanGroup() });
 * roofLayer.loadData(roofPolygons);
 * roofLayer.render();
 * ```
 */
export class RoofLayer {
  private parentGroup: Konva.Group;
  private roofGroup: Konva.Group;
  private polygons: RoofPolygonData[] = [];
  private isVisible: boolean;
  private floorPlan: FloorPlan | null = null;
  private onDrawnCallback?: (payload: any) => void;
  private boundHandleRoofDrawn = this.handleRoofDrawn.bind(this);
  private selectedId: string | null = null;

  // Default styling
  private readonly DEFAULT_FILL = 'rgba(239, 68, 68, 0.25)'; // red-500 25% opacity
  private readonly DEFAULT_STROKE = '#ef4444'; // red-500
  private readonly DEFAULT_STROKE_WIDTH = 0.03;

  /**
   * Keep plan roofs always above existing roofs.
   * Also ensure the selected plan roof (if any) is on top of other plan roofs.
   */
  private _normalizeZOrder(): void {
    const groups = this.roofGroup
      .getChildren()
      .filter((n) => n instanceof Konva.Group) as Konva.Group[];

    const indexed = groups.map((group, idx) => ({ group, idx }));
    indexed.sort((a, b) => {
      const aType = a.group.getAttr('roofType') === 'existing' ? 0 : 1;
      const bType = b.group.getAttr('roofType') === 'existing' ? 0 : 1;
      if (aType !== bType) return aType - bType;
      return a.idx - b.idx; // stable within type
    });

    indexed.forEach(({ group }, i) => group.zIndex(i));

    if (this.selectedId) {
      const selectedGroup = this.roofGroup.findOne(
        `.roof-group-${this.selectedId}`
      ) as Konva.Group | null;
      if (selectedGroup && selectedGroup.getAttr('roofType') !== 'existing') {
        selectedGroup.zIndex(indexed.length - 1);
      }
    }
  }

  constructor(config: RoofLayerConfig) {
    this.parentGroup = config.parentGroup;
    this.isVisible = config.visible ?? true;

    // Create dedicated group for roof polygons
    this.roofGroup = new Konva.Group({
      name: 'roofGroup',
      visible: this.isVisible,
      listening: true, // must be true to allow mouse events on children
    });

    this.parentGroup.add(this.roofGroup);

    if (config.zIndex !== undefined) {
      this.roofGroup.zIndex(config.zIndex);
    }

    console.log('[RoofLayer] Initialized');
  }

  // ─── Connectivity ──────────────────────────────────────────────────────────

  /**
   * Connect the layer to the FloorPlan model and listen for drawing events.
   * Use this to automate roof creation and persistence.
   */
  public connect(
    floorPlan: FloorPlan,
    options?: { onDrawn?: (payload: any) => void }
  ): void {
    this.floorPlan = floorPlan;
    this.onDrawnCallback = options?.onDrawn;

    const eventBus = EventBus.getInstance();
    eventBus.on('roof-polygon-drawn', this.boundHandleRoofDrawn);
    console.log('[RoofLayer] Connected to FloorPlan and EventBus');
  }

  /**
   * Disconnect from event bus and clear references.
   */
  public disconnect(): void {
    const eventBus = EventBus.getInstance();
    eventBus.off('roof-polygon-drawn', this.boundHandleRoofDrawn);
    this.floorPlan = null;
    this.onDrawnCallback = undefined;
    console.log('[RoofLayer] Disconnected');
  }

  private async handleRoofDrawn(payload: any) {
    console.log('[RoofLayer] Roof drawn logic:', payload);
    const data = payload.element;

    const newPolygon: RoofPolygonData = {
      identifier: data.identifier,
      points: data.points,
      style: 'gable',
      direction: 'right', // Hướng dốc: 'down' | 'up' | 'left' | 'right'
      overhang: 400, // default overhang (mm)
      eaveOverhang: 800, // Hiên: default eave overhang (mm) - long sides
      gableOverhang: 200, // Hồi: default gable end overhang (mm) - short sides
      rise: 1000, // default rise
      run: 2000, // default run
      fillColor: 'rgba(239, 68, 68, 0.25)',
      strokeColor: '#ef4444',
      label: '',
    };

    // Create the logical entity to be persisted in the FloorPlan model
    if (this.floorPlan) {
      const roofEntity = new RoofEntity();
      roofEntity.identifier = data.identifier;
      roofEntity.setPolygon(data.points);
      roofEntity.roofStyle = newPolygon.style ?? 'shed';
      roofEntity.type = newPolygon.type ?? 'existing';
      roofEntity.overhang = newPolygon.overhang ?? 400;
      roofEntity.eaveOverhang = newPolygon.eaveOverhang ?? 400; // Hiên
      roofEntity.gableOverhang = newPolygon.gableOverhang ?? 200; // Hồi
      roofEntity.rise = newPolygon.rise ?? 1000;
      roofEntity.run = newPolygon.run ?? 2000;
      roofEntity.shedDirection = newPolygon.direction ?? 'right'; // Hướng dốc
      roofEntity.isScanData = false;

      this.floorPlan.entities.add(roofEntity);
      RoofHandler.getInstance().addEntity(roofEntity);
    }

    // Update the visual layer (add to Konva group)
    await this.addPolygon(newPolygon);

    // Notify app level if needed (e.g. to reset UI state)
    if (this.onDrawnCallback) {
      this.onDrawnCallback(payload);
    }
  }

  // ─── Data ──────────────────────────────────────────────────────────────────

  /**
   * Load roof polygon data directly.
   */
  public loadData(data: RoofPolygonData[]): void {
    // Ensure rendering order: existing roofs first, then plan roofs on top
    this.polygons = [...data].sort((a, b) => {
      const aKey = a.type === 'existing' ? 0 : 1;
      const bKey = b.type === 'existing' ? 0 : 1;
      return aKey - bKey;
    });
    console.log(`[RoofLayer] Loaded ${data.length} roof polygon(s)`);
  }

  /**
   * Append a single new roof polygon and render only it (preserves existing renders).
   * Use this when adding a newly drawn roof without re-rendering everything.
   */
  public async addPolygon(data: RoofPolygonData): Promise<void> {
    // Prevent duplicates
    if (this.polygons.find((p) => p.identifier === data.identifier)) {
      console.warn(
        `[RoofLayer] addPolygon: "${data.identifier}" already exists, skipping`
      );
      return;
    }
    this.polygons.push(data);

    // Render only this new polygon (no clear → existing roofs stay on canvas)
    const hipController = new HipLineController();
    const ridgeCalculator = new RidgeLineCalculator();

    let computedInnerLines: {
      start: { x: number; y: number };
      end: { x: number; y: number };
      type?: string;
    }[] = [];
    let outerPoints = data.points;

    if (data.style === 'gable') {
      const eave = (data.eaveOverhang ?? 0) / 1000;
      const gable = (data.gableOverhang ?? 0) / 1000;
      if (eave > 0 || gable > 0) {
        const { offsetPolygon } = await import('../roof/utils/polygonUtils');
        outerPoints = offsetPolygon(data.points, eave, gable);
      }
      const eaveOverhangInMeters = (data.eaveOverhang ?? 0) / 1000;
      const gableOverhangInMeters = (data.gableOverhang ?? 0) / 1000;
      const ridge = ridgeCalculator.calculateGableRidgeLine(
        data.points,
        eaveOverhangInMeters,
        gableOverhangInMeters
      );
      if (ridge) {
        computedInnerLines.push({
          start: ridge.start,
          end: ridge.end,
          type: 'ridge',
        });
      }
    } else if (data.style === 'irimoya') {
      const eave = (data.eaveOverhang ?? 0) / 1000;
      const gable = (data.gableOverhang ?? 0) / 1000;
      let overhangConverted = 0;
      if (eave > 0 || gable > 0) {
        overhangConverted = Math.max(eave, gable);
        const { offsetPolygon } = await import('../roof/utils/polygonUtils');
        outerPoints = offsetPolygon(data.points, overhangConverted);
      } else if (data.overhang && data.overhang > 0) {
        overhangConverted = data.overhang / 1000;
        const { offsetPolygon } = await import('../roof/utils/polygonUtils');
        outerPoints = offsetPolygon(data.points, overhangConverted);
      }
      const { RoofGeometryController } =
        await import('../roof/RoofGeometryController');
      const geometryController = new RoofGeometryController();
      const geom = await geometryController.calculateGeometry(
        'irimoya',
        data.points,
        outerPoints,
        overhangConverted
      );

      if (geom.ridgeLine) {
        computedInnerLines.push({
          start: geom.ridgeLine.start,
          end: geom.ridgeLine.end,
          type: 'ridge',
        });
      }
      if (geom.hipLines) {
        geom.hipLines.forEach((l) => {
          computedInnerLines.push({ start: l.start, end: l.end, type: 'hip' });
        });
      }
    } else if (!data.style || data.style === 'hip') {
      if (data.overhang && data.overhang > 0) {
        const { offsetPolygon } = await import('../roof/utils/polygonUtils');
        outerPoints = offsetPolygon(data.points, data.overhang / 1000);
      }
      try {
        const { hipLines } = await hipController.calculateHipRoof(outerPoints);
        computedInnerLines = hipLines.map((l) => ({
          start: l.start,
          end: l.end,
          type: l.type,
        }));
      } catch (e) {
        console.error('[RoofLayer] addPolygon: hip calc failed', e);
      }
    } else if (data.style === 'shed' && data.direction) {
      if (data.overhang && data.overhang > 0) {
        const { offsetPolygon } = await import('../roof/utils/polygonUtils');
        outerPoints = offsetPolygon(data.points, data.overhang / 1000);
      }
      computedInnerLines = this.calculateShedArrow(data.points, data.direction);
    } else if (data.overhang && data.overhang > 0) {
      const { offsetPolygon } = await import('../roof/utils/polygonUtils');
      outerPoints = offsetPolygon(data.points, data.overhang / 1000);
    }

    const index = this.polygons.length - 1;
    const group = this.renderRoofPolygon(
      data,
      index,
      outerPoints,
      computedInnerLines
    );
    if (group) {
      this.roofGroup.add(group);
      // Maintain z-order: keep plan roofs above existing roofs
      this._normalizeZOrder();
      this.roofGroup.getLayer()?.batchDraw();
    }
    console.log(`[RoofLayer] addPolygon: added "${data.identifier}"`);
  }

  /**
   * Load roof polygon data from a JSON URL.
   * The JSON file should be an array of RoofPolygonData objects.
   */
  public async loadDataFromUrl(url: string): Promise<void> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`[RoofLayer] HTTP ${response.status} for ${url}`);
    }
    const data: RoofPolygonData[] = await response.json();
    this.loadData(data);
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  /**
   * Render all loaded roof polygons.
   * Clears previous render before drawing.
   */
  public async render(): Promise<void> {
    this.clear();

    if (this.polygons.length === 0) {
      console.warn('[RoofLayer] No roof polygons to render');
      return;
    }

    // Ensure order every render pass: existing first, plan last (on top)
    const polygonsToRender = [...this.polygons].sort((a, b) => {
      const aKey = a.type === 'existing' ? 0 : 1;
      const bKey = b.type === 'existing' ? 0 : 1;
      return aKey - bKey;
    });

    // Initialize controllers for this render pass
    const hipController = new HipLineController();
    const ridgeCalculator = new RidgeLineCalculator();

    for (let index = 0; index < polygonsToRender.length; index++) {
      let roof = polygonsToRender[index];
      let computedInnerLines: {
        start: { x: number; y: number };
        end: { x: number; y: number };
        type?: string;
      }[] = [];

      // Compute offset outer polygon based on overhang
      let outerPoints = roof.points;
      if (roof.style === 'gable') {
        // Gable uses eaveOverhang for eaves (long sides) and gableOverhang for ends
        const eave = (roof.eaveOverhang ?? 0) / 1000; // hiên (m)
        const gable = (roof.gableOverhang ?? 0) / 1000; // hồi (m)
        if (eave > 0 || gable > 0) {
          const { offsetPolygon } = await import('../roof/utils/polygonUtils');
          outerPoints = offsetPolygon(roof.points, eave, gable);
        }
      } else if (roof.style === 'irimoya') {
        const eave = (roof.eaveOverhang ?? 0) / 1000;
        const gable = (roof.gableOverhang ?? 0) / 1000;
        if (eave > 0 || gable > 0) {
          const maxOffset = Math.max(eave, gable);
          const { offsetPolygon } = await import('../roof/utils/polygonUtils');
          outerPoints = offsetPolygon(roof.points, maxOffset);
        } else if (roof.overhang && roof.overhang > 0) {
          const overhangInMeters = roof.overhang / 1000;
          const { offsetPolygon } = await import('../roof/utils/polygonUtils');
          outerPoints = offsetPolygon(roof.points, overhangInMeters);
        }
      } else if (roof.overhang && roof.overhang > 0) {
        const { offsetPolygon } = await import('../roof/utils/polygonUtils');
        const overhangInMeters = roof.overhang / 1000; // Convert mm to meters
        outerPoints = offsetPolygon(roof.points, overhangInMeters);
      }

      // Calculate inner lines based on style
      if (roof.style === 'irimoya') {
        const eave = (roof.eaveOverhang ?? 0) / 1000;
        const gable = (roof.gableOverhang ?? 0) / 1000;
        let overhangConverted = Math.max(eave, gable);
        if (overhangConverted === 0 && roof.overhang) {
          overhangConverted = roof.overhang / 1000;
        }

        const { RoofGeometryController } =
          await import('../roof/RoofGeometryController');
        const geometryController = new RoofGeometryController();
        const geom = await geometryController.calculateGeometry(
          'irimoya',
          roof.points,
          outerPoints,
          overhangConverted
        );

        if (geom.ridgeLine) {
          computedInnerLines.push({
            start: geom.ridgeLine.start,
            end: geom.ridgeLine.end,
            type: 'ridge',
          });
        }
        if (geom.hipLines) {
          geom.hipLines.forEach((l) => {
            computedInnerLines.push({
              start: l.start,
              end: l.end,
              type: 'hip',
            });
          });
        }
      } else if (!roof.style || roof.style === 'hip') {
        try {
          const { hipLines } =
            await hipController.calculateHipRoof(outerPoints);
          computedInnerLines = hipLines.map((line) => ({
            start: { x: line.start.x, y: line.start.y },
            end: { x: line.end.x, y: line.end.y },
            type: line.type,
          }));
        } catch (e) {
          console.error(
            '[RoofLayer] Failed to calculate hip lines for roof:',
            roof.identifier,
            e
          );
        }
      } else if (roof.style === 'gable') {
        const eaveOverhangInMeters = (roof.eaveOverhang ?? 0) / 1000;
        const gableOverhangInMeters = (roof.gableOverhang ?? 0) / 1000;
        const ridge = ridgeCalculator.calculateGableRidgeLine(
          roof.points,
          eaveOverhangInMeters,
          gableOverhangInMeters
        );
        if (ridge) {
          computedInnerLines.push({
            start: { x: ridge.start.x, y: ridge.start.y },
            end: { x: ridge.end.x, y: ridge.end.y },
            type: 'ridge',
          });
        }
      } else if (roof.style === 'flat') {
        // Do nothing, no inner lines
      } else if (roof.style === 'shed') {
        if (roof.direction) {
          computedInnerLines = this.calculateShedArrow(
            roof.points,
            roof.direction
          );
        }
      }

      const group = this.renderRoofPolygon(
        roof,
        index,
        outerPoints,
        computedInnerLines
      );
      if (group) {
        this.roofGroup.add(group);
      }
    }

    this._normalizeZOrder();
    this.roofGroup.getLayer()?.batchDraw();
    console.log(
      '[RoofLayer] Rendered',
      this.polygons.length,
      'roof polygon(s)'
    );
  }

  /**
   * Render a single roof polygon as a Konva group (polygon + optional label).
   */
  private renderRoofPolygon(
    roof: RoofPolygonData,
    index: number,
    outerPoints: { x: number; y: number }[],
    innerLines?: {
      start: { x: number; y: number };
      end: { x: number; y: number };
      type?: string;
    }[]
  ): Konva.Group | null {
    if (!roof.points || roof.points.length < 3) {
      console.warn(
        `[RoofLayer] Roof "${roof.identifier}" has < 3 points, skipping`
      );
      return null;
    }

    const group = new Konva.Group({
      name: `roof-group-${roof.identifier ?? index}`,
    });
    group.setAttr('roofType', roof.type);

    const GRAY_STROKE = '#9ca3af';
    const GRAY_FILL = 'rgba(156, 163, 175, 0.15)';
    const isExisting = roof.type === 'existing';

    // Original internal wall points (Blue fill/stroke)
    const flatInnerPoints = roof.points.flatMap((p) => [p.x, p.y]);
    const innerPolygon = new Konva.Line({
      points: flatInnerPoints,
      closed: true,
      fill: 'rgba(0, 174, 239, 0)', // Transparent fill
      stroke: isExisting ? GRAY_STROKE : '#00AEEF', // Gray if existing, else Blue
      strokeWidth: roof.strokeWidth ?? this.DEFAULT_STROKE_WIDTH,
      listening: false,
      name: `roof-inner-polygon-${roof.identifier ?? index}`,
    });
    group.add(innerPolygon);

    // Outer roof overhang points (Red stroke, light red fill)
    const flatOuterPoints = outerPoints.flatMap((p) => [p.x, p.y]);
    const outerPolygon = new Konva.Line({
      points: flatOuterPoints,
      closed: true,
      fill: isExisting
        ? GRAY_FILL
        : (roof.fillColor ?? 'rgba(255, 87, 51, 0.2)'),
      stroke: isExisting ? GRAY_STROKE : (roof.strokeColor ?? '#FF5733'),
      strokeWidth: roof.strokeWidth ?? this.DEFAULT_STROKE_WIDTH,
      listening: true, // MUST BE TRUE to receive mouse events like contextmenu
      name: `roof-outer-polygon-${roof.identifier ?? index}`,
    });
    group.add(outerPolygon);

    // Optional label at centroid
    if (roof.label) {
      const cx =
        flatInnerPoints
          .filter((_, i) => i % 2 === 0)
          .reduce((a, b) => a + b, 0) /
        (flatInnerPoints.length / 2);
      const cy =
        flatInnerPoints
          .filter((_, i) => i % 2 !== 0)
          .reduce((a, b) => a + b, 0) /
        (flatInnerPoints.length / 2);

      const label = new Konva.Text({
        x: cx,
        y: cy,
        text: roof.label,
        fontSize: 0.3,
        fill: isExisting ? GRAY_STROKE : '#1f2937',
        listening: false,
        scaleY: -1,
      });
      label.offsetX(label.width() / 2);
      label.offsetY(label.height() / 2);
      group.add(label);
    }

    group.on('contextmenu', (e) => {
      e.evt.preventDefault();
      e.evt.stopPropagation();
      // const { EventBus } = require('../../core/EventBus');
      EventBus.getInstance().emit('roof-contextmenu', {
        roofId: roof.identifier,
        x: e.evt.clientX,
        y: e.evt.clientY,
      });
    });

    group.on('click', (e) => {
      e.cancelBubble = true;
      EventBus.getInstance().emit('roof-clicked', {
        roofId: roof.identifier,
        x: e.evt.clientX,
        y: e.evt.clientY,
      });
    });

    group.on('dblclick dbltap', (e) => {
      e.cancelBubble = true;
      EventBus.getInstance().emit('roof-double-clicked', {
        roofId: roof.identifier,
        x: e.evt.clientX,
        y: e.evt.clientY,
      });
    });

    // Also handle touch tap if needed
    group.on('tap', (e) => {
      e.cancelBubble = true;
      EventBus.getInstance().emit('roof-clicked', {
        roofId: roof.identifier,
        x: e.evt.clientX,
        y: e.evt.clientY,
      });
    });

    // Suppress native browser context menu on the stage canvas element
    const stage = this.roofGroup.getStage();
    if (stage && stage.container()) {
      const container = stage.container();
      if (!(container as any).__roofContextMenuHandlerAdded) {
        container.addEventListener('contextmenu', (e) => e.preventDefault());
        (container as any).__roofContextMenuHandlerAdded = true;
      }
    }

    // Render inner lines (hip/ridge/valley/arrow) on the outer polygon
    if (innerLines && innerLines.length > 0) {
      innerLines.forEach((line, lineIndex) => {
        if (line.type === 'arrow') {
          const arrow = new Konva.Arrow({
            points: [line.start.x, line.start.y, line.end.x, line.end.y],
            pointerLength: 0.5,
            pointerWidth: 0.5,
            fill: isExisting ? GRAY_STROKE : '#3b82f6', // blue
            stroke: isExisting ? GRAY_STROKE : '#3b82f6',
            strokeWidth: (roof.strokeWidth ?? this.DEFAULT_STROKE_WIDTH) * 2,
            listening: false,
            name: `roof-innerLine-${roof.identifier ?? index}-${lineIndex}`,
          });
          group.add(arrow);
        } else {
          // Temporarily removed the edge skip
          let strokeColor = isExisting ? GRAY_STROKE : '#ef4444'; // Red for lines
          let dash: number[] | undefined = undefined; // Solid lines

          if (!isExisting) {
            if (line.type === 'ridge') {
              strokeColor = '#ef4444'; // Red for ridge
            } else if (line.type === 'valley') {
              strokeColor = '#ef4444'; // Red for valley
            } else if (line.type === 'edge') {
              strokeColor = 'rgba(239, 68, 68, 0.5)'; // Semi-transparent red for edges
            }
          }

          const innerLine = new Konva.Line({
            points: [line.start.x, line.start.y, line.end.x, line.end.y],
            stroke: strokeColor,
            strokeWidth: (roof.strokeWidth ?? this.DEFAULT_STROKE_WIDTH) * 0.8,
            dash: dash,
            listening: false,
            name: `roof-innerLine-${roof.identifier ?? index}-${lineIndex}`,
          });
          group.add(innerLine);
        }
      });
    }

    // Add a dedicated selection highlight polygon perfectly on top of the outer polygon
    const selectionHighlight = new Konva.Line({
      points: flatOuterPoints,
      closed: true,
      stroke: '#00BFFF', // Highlight color
      strokeWidth: (roof.strokeWidth ?? this.DEFAULT_STROKE_WIDTH) * 2, // Slightly thicker
      dash: [0.15, 0.15], // Gạch đứt rất mịn (dashed outline)
      listening: false,
      visible: this.selectedId === roof.identifier, // Show if currently selected
      name: `roof-selection-${roof.identifier ?? index}`,
    });
    group.add(selectionHighlight);

    return group;
  }

  private calculateShedArrow(
    points: { x: number; y: number }[],
    direction: ShedRoofDirection
  ) {
    let centerX = 0,
      centerY = 0;
    points.forEach((p) => {
      centerX += p.x;
      centerY += p.y;
    });
    centerX /= points.length;
    centerY /= points.length;

    // Bounding box
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    points.forEach((p) => {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    });
    const width = maxX - minX;
    const height = maxY - minY;

    const arrowLen = Math.min(width, height) * 0.2;
    const margin = arrowLen * 0.1; // gap to avoid overlap with edge lines

    let startX = centerX,
      startY = centerY,
      endX = centerX,
      endY = centerY;

    // Arrow placed on the OPPOSITE edge from the slope direction.
    // Canvas uses world coords with Y-up (scaleY:-1 applied), so maxY = visually top.
    // e.g. direction='down' means slope goes down → arrow sits on top edge (maxY), tip points down (toward minY).
    if (direction === 'up') {
      // Arrow on bottom edge (minY), tip points up (toward maxY)
      startY = minY + margin;
      endY = startY + arrowLen;
      endX = startX = centerX;
    } else if (direction === 'down') {
      // Arrow on top edge (maxY), tip points down (toward minY)
      startY = maxY - margin;
      endY = startY - arrowLen;
      endX = startX = centerX;
    } else if (direction === 'right') {
      // Arrow on left edge (minX), tip points right (toward maxX)
      startX = minX + margin;
      endX = startX + arrowLen;
      endY = startY = centerY;
    } else if (direction === 'left') {
      // Arrow on right edge (maxX), tip points left (toward minX)
      startX = maxX - margin;
      endX = startX - arrowLen;
      endY = startY = centerY;
    }

    return [
      {
        start: { x: startX, y: startY },
        end: { x: endX, y: endY },
        type: 'arrow',
      },
    ];
  }

  // ─── Visibility ────────────────────────────────────────────────────────────

  public show(): void {
    this.isVisible = true;
    this.roofGroup.visible(true);
    this.roofGroup.getLayer()?.batchDraw();
  }

  public hide(): void {
    this.isVisible = false;
    this.roofGroup.visible(false);
    this.roofGroup.getLayer()?.batchDraw();
  }

  public toggleVisibility(): void {
    if (this.isVisible) {
      this.hide();
    } else {
      this.show();
    }
  }

  public getVisibility(): boolean {
    return this.isVisible;
  }

  public setActive(active: boolean): void {
    if (active) {
      // Active: restore original colors, fully interactive, on top
      this.roofGroup.opacity(1);
      this.roofGroup.listening(true);
      this.roofGroup.visible(true);
      this.isVisible = true;
      this._applyGrayscale(false);
      this.roofGroup.moveToTop();
    } else {
      // Inactive: gray out and disable all direct interactions with roofs.
      // User can only interact with roofs again after activating roof mode.
      this.roofGroup.visible(true);
      this.isVisible = true;
      this.roofGroup.opacity(1);
      this.roofGroup.listening(false);
      this._applyGrayscale(true);
      this.roofGroup.moveToBottom();
    }
    this.roofGroup.getLayer()?.batchDraw();
  }

  /** Toggle all polygon strokes/fills between gray (inactive) and original colors. */
  private _applyGrayscale(gray: boolean): void {
    const GRAY_STROKE = '#9ca3af';
    const GRAY_FILL = 'rgba(156, 163, 175, 0.15)';

    this.roofGroup.getChildren().forEach((group) => {
      if (!(group instanceof Konva.Group)) return;

      // Skip grayscale for existing roofs
      if (group.getAttr('roofType') === 'existing') return;

      group.getChildren().forEach((node) => {
        if (node instanceof Konva.Line || node instanceof Konva.Arrow) {
          if (gray) {
            // Save originals only once
            if (!node.getAttr('_origStroke'))
              node.setAttr('_origStroke', node.stroke());
            if (!node.getAttr('_origFill'))
              node.setAttr('_origFill', node.fill());
            node.stroke(GRAY_STROKE);
            node.fill(GRAY_FILL);
          } else {
            // Restore
            const origStroke = node.getAttr('_origStroke');
            const origFill = node.getAttr('_origFill');
            if (origStroke) {
              node.stroke(origStroke);
              node.setAttr('_origStroke', null);
            }
            if (origFill) {
              node.fill(origFill);
              node.setAttr('_origFill', null);
            }
          }
        }
      });
    });
  }

  // ─── Selection ─────────────────────────────────────────────────────────────

  /**
   * Select a roof polygon and highlight its outer stroke.
   * @param id - The roof identifier to select, or null to clear selection
   */
  public select(id: string | null): void {
    if (this.selectedId === id) return;
    this.selectedId = id;

    this.polygons.forEach((roof, index) => {
      const groupName = `roof-group-${roof.identifier ?? index}`;
      const group = this.roofGroup.findOne(`.${groupName}`) as Konva.Group;
      if (!group) return;

      const isGroupSelected = this.selectedId === roof.identifier;

      // Restore outerPolygon stroke to original state if it was modified previously
      const outerPolygon = group.findOne(
        `.roof-outer-polygon-${roof.identifier ?? index}`
      ) as Konva.Line;
      if (outerPolygon) {
        if (outerPolygon.getAttr('originalStroke')) {
          outerPolygon.setAttr(
            'stroke',
            outerPolygon.getAttr('originalStroke')
          );
          outerPolygon.setAttr('originalStroke', undefined); // Clear the tracking
        }
        if (outerPolygon.getAttr('originalStrokeWidth')) {
          outerPolygon.setAttr(
            'strokeWidth',
            outerPolygon.getAttr('originalStrokeWidth')
          );
          outerPolygon.setAttr('originalStrokeWidth', undefined);
        }
      }

      // Update the dedicated selection highlight polygon
      const selectionHighlight = group.findOne(
        `.roof-selection-${roof.identifier ?? index}`
      ) as Konva.Line;
      if (selectionHighlight) {
        selectionHighlight.visible(isGroupSelected);
      }

      // Do NOT move selected roof group to top here.
      // If an existing roof is moved above plan roofs, it will block clicks on plan roofs inside it.

      // Keep inner lines visible always
      group.getChildren().forEach((node) => {
        if (
          node.name() &&
          node.name().startsWith(`roof-innerLine-${roof.identifier ?? index}-`)
        ) {
          node.visible(true);
        }
      });
    });

    this._normalizeZOrder();
    this.roofGroup.getLayer()?.batchDraw();
  }

  // ─── Getters / Utils ───────────────────────────────────────────────────────

  /** Get the underlying Konva group (e.g. to reorder z-index) */
  public getGroup(): Konva.Group {
    return this.roofGroup;
  }

  /** Get currently loaded polygon data */
  public getData(): RoofPolygonData[] {
    return this.polygons;
  }

  /** Clear all rendered shapes without destroying the layer */
  public clear(): void {
    this.roofGroup.destroyChildren();
    console.log('[RoofLayer] Cleared');
  }

  /**
   * Remove a single roof polygon by its identifier.
   * Destroys the corresponding Konva group and removes it from internal data.
   * @param id - The roof identifier to remove
   * @returns true if found and removed, false if not found
   */
  public removePolygonById(id: string): boolean {
    // Remove from data array
    const index = this.polygons.findIndex((p) => p.identifier === id);
    if (index === -1) {
      console.warn(`[RoofLayer] removePolygonById: roof "${id}" not found`);
      return false;
    }
    this.polygons.splice(index, 1);

    // Destroy the matching Konva group from the scene
    const groupName = `roof-group-${id}`;
    const child = this.roofGroup.findOne(`.${groupName}`);
    if (child) {
      child.destroy();
      this.roofGroup.getLayer()?.batchDraw();
      console.log(
        `[RoofLayer] Removed and destroyed Konva group "${groupName}"`
      );
    } else {
      console.warn(
        `[RoofLayer] Konva group "${groupName}" not found, batchDraw skipped`
      );
      this.roofGroup.getLayer()?.batchDraw();
    }

    return true;
  }

  /**
   * Destroy the layer and clean up all resources.
   * After calling this, the instance should not be used.
   */
  public destroy(): void {
    this.disconnect();
    this.clear();
    this.roofGroup.destroy();
    this.polygons = [];
    console.log('[RoofLayer] Destroyed');
  }
}
