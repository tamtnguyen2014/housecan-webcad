import * as crypto from 'crypto';

export const DEFAULT_SCALING_FACTOR = 100;

export type SurfaceCategory = 'wall' | 'door' | 'window' | 'opening';

export interface Vector2 {
  x: number;
  y: number;
}

export interface CapturedSurface {
  identifier?: string;
  dimensions: number[];
  transform: number[];
  isOpen?: boolean;
}

export interface CapturedRoom {
  walls: CapturedSurface[];
  doors: CapturedSurface[];
  windows: CapturedSurface[];
  openings: CapturedSurface[];
}

export interface ProcessedWall {
  id: string;
  start: Vector2;
  end: Vector2;
  thickness: number;
  category: SurfaceCategory;
}

export interface ProcessedRoom {
  walls: ProcessedWall[];
  doors: ProcessedWall[];
  windows: ProcessedWall[];
  openings: ProcessedWall[];
  corners: Vector2[];
}

export interface ProcessingConfig {
  snapToGridSize: number;
  minWallLength: number;
  angleSnapThreshold: number;
  mergeThreshold: number;
  cornerSnapThreshold: number;
  minSegmentLength: number;
  minFinalSegmentLength: number;
}

export const defaultProcessingConfig: ProcessingConfig = {
  snapToGridSize: 0.05,
  minWallLength: 0.1,
  angleSnapThreshold: 5.0,
  mergeThreshold: 0.15,
  cornerSnapThreshold: 0.1,
  minSegmentLength: 0.02,
  minFinalSegmentLength: 0.01,
};

export interface RoomDefinition {
  id: string;
  displayName: string;
  worldPolygon: Vector2[];
  scenePolygon: Vector2[];
}

export interface RoomProcessingResult {
  processedRoom: ProcessedRoom;
  rooms: RoomDefinition[];
  scalingFactor: number;
}

// export function loadCapturedRoomFromFile(path: string): CapturedRoom {
//   const json = readFileSync(path, 'utf-8');
//   return loadCapturedRoomFromJsonString(json);
// }

export function loadCapturedRoomFromJsonString(json: string): CapturedRoom {
  const data = JSON.parse(json);
  return normalizeCapturedRoom(data);
}

export function loadCapturedRoomFromJson(data: unknown): CapturedRoom {
  return normalizeCapturedRoom(data);
}

export async function loadCapturedRoomFromUrl(
  url: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<CapturedRoom> {
  if (!fetchFn) {
    throw new Error('fetch is not available in the current environment');
  }
  const response = await fetchFn(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch captured room: ${response.status} ${response.statusText}`);
  }
  const json = await response.json();
  return normalizeCapturedRoom(json);
}

function normalizeCapturedRoom(raw: any): CapturedRoom {
  return {
    walls: normalizeSurfaceArray(raw?.walls),
    doors: normalizeSurfaceArray(raw?.doors),
    windows: normalizeSurfaceArray(raw?.windows),
    openings: normalizeSurfaceArray(raw?.openings),
  };
}

function normalizeSurfaceArray(items: any[]): CapturedSurface[] {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .map((item) => {
      const dimensions = Array.isArray(item?.dimensions) ? item.dimensions : [];
      const transform = Array.isArray(item?.transform) ? item.transform : [];
      if (dimensions.length < 2 || transform.length !== 16) {
        return undefined;
      }
      return {
        identifier: typeof item?.identifier === 'string' ? item.identifier : undefined,
        dimensions,
        transform,
        isOpen: !!item?.category?.door?.isOpen,
      } as CapturedSurface;
    })
    .filter((value): value is CapturedSurface => !!value);
}

export class RoomPlanProcessor {
  private readonly config: ProcessingConfig;

  constructor(config: Partial<ProcessingConfig> = {}) {
    this.config = { ...defaultProcessingConfig, ...config };
  }

  process(capturedRoom: CapturedRoom): ProcessedRoom {
    const rawWalls = this.extractSurfaces(capturedRoom.walls, 'wall');
    const rawDoors = this.extractSurfaces(capturedRoom.doors, 'door');
    const rawWindows = this.extractSurfaces(capturedRoom.windows, 'window');
    const rawOpenings = this.extractSurfaces(capturedRoom.openings, 'opening');

    let processedRoom: ProcessedRoom = {
      walls: this.processWalls(rawWalls),
      doors: this.processWalls(rawDoors),
      windows: this.processWalls(rawWindows),
      openings: this.processWalls(rawOpenings),
      corners: [],
    };

    processedRoom.corners = this.extractCorners(processedRoom);
    processedRoom = this.validateAndFix(processedRoom);
    processedRoom = this.preserveSmallWalls(processedRoom, rawWalls);

    return processedRoom;
  }

  private extractSurfaces(surfaces: CapturedSurface[], category: SurfaceCategory): ProcessedWall[] {
    return surfaces.map((surface) => {
      const transform = surface.transform;
      const centerX = transform[12];
      const centerZ = transform[14];
      const width = surface.dimensions[0];
      const rotation = Math.atan2(transform[2], transform[0]);
      const halfWidth = width / 2;
      const dx = Math.cos(rotation) * halfWidth;
      const dz = Math.sin(rotation) * halfWidth;

      return {
        id: surface.identifier ?? randomId(),
        start: { x: centerX - dx, y: centerZ - dz },
        end: { x: centerX + dx, y: centerZ + dz },
        thickness: surface.dimensions[1] ?? 0.0,
        category,
      };
    });
  }

  private processWalls(walls: ProcessedWall[]): ProcessedWall[] {
    let processed = this.snapToGrid(walls);
    processed = this.mergeCollinearWalls(processed);
    processed = this.straightenAngles(processed);
    processed = this.fixIntersections(processed);
    processed = this.removeDuplicates(processed);
    processed = this.removeVeryTinySegments(processed);
    return processed;
  }

  private snapToGrid(walls: ProcessedWall[]): ProcessedWall[] {
    return walls.map((wall) => ({
      ...wall,
      start: this.snapPoint(wall.start),
      end: this.snapPoint(wall.end),
    }));
  }

  private snapPoint(point: Vector2): Vector2 {
    const grid = this.config.snapToGridSize;
    return {
      x: Math.round(point.x / grid) * grid,
      y: Math.round(point.y / grid) * grid,
    };
  }

  private mergeCollinearWalls(walls: ProcessedWall[]): ProcessedWall[] {
    const result: ProcessedWall[] = [];
    const used = new Set<string>();

    for (const wall of walls) {
      if (used.has(wall.id)) {
        continue;
      }
      let current = wall;
      let didMerge = true;

      while (didMerge) {
        didMerge = false;
        for (const other of walls) {
          if (used.has(other.id) || other.id === current.id) {
            continue;
          }
          const merged = this.tryMerge(current, other);
          if (merged) {
            current = merged;
            used.add(other.id);
            didMerge = true;
            break;
          }
        }
      }

      result.push(current);
      used.add(current.id);
    }

    return result;
  }

  private tryMerge(wall1: ProcessedWall, wall2: ProcessedWall): ProcessedWall | null {
    if (wall1.category !== wall2.category) {
      return null;
    }

    const angle1 = Math.atan2(wall1.end.y - wall1.start.y, wall1.end.x - wall1.start.x);
    const angle2 = Math.atan2(wall2.end.y - wall2.start.y, wall2.end.x - wall2.start.x);
    const angleDiff = Math.abs(angle1 - angle2);
    const normalizedDiff = Math.min(angleDiff, Math.PI - angleDiff);
    const angleThreshold = 0.1;

    if (normalizedDiff > angleThreshold) {
      return null;
    }

    const distStartToLine = pointToLineDistance(wall1.start, wall2.start, wall2.end);
    const distEndToLine = pointToLineDistance(wall1.end, wall2.start, wall2.end);
    if (distStartToLine > 0.05 || distEndToLine > 0.05) {
      return null;
    }

    const threshold = this.config.mergeThreshold;
    const combinations: Array<[Vector2, Vector2, Vector2, Vector2]> = [
      [wall1.end, wall2.start, wall1.start, wall2.end],
      [wall1.start, wall2.start, wall1.end, wall2.end],
      [wall1.end, wall2.end, wall1.start, wall2.start],
      [wall1.start, wall2.end, wall1.end, wall2.start],
    ];

    for (const [p1, p2, newStart, newEnd] of combinations) {
      if (distance(p1, p2) < threshold) {
        const mergedLength = distance(newStart, newEnd);
        const originalLength = wall1Length(wall1) + wall1Length(wall2) + threshold * 2;
        if (mergedLength <= originalLength) {
          return {
            id: wall1.id,
            start: newStart,
            end: newEnd,
            thickness: (wall1.thickness + wall2.thickness) / 2,
            category: wall1.category,
          };
        }
      }
    }

    return null;
  }

  private straightenAngles(walls: ProcessedWall[]): ProcessedWall[] {
    return walls.map((wall) => {
      const dx = wall.end.x - wall.start.x;
      const dy = wall.end.y - wall.start.y;
      let angle = Math.atan2(dy, dx);
      let degrees = (angle * 180) / Math.PI;
      if (degrees < 0) {
        degrees += 360;
      }

      const cardinalAngles = [0, 90, 180, 270];
      let closest = cardinalAngles[0];
      let minDiff = Math.abs(degrees - closest);
      for (const candidate of cardinalAngles) {
        const diff = Math.abs(degrees - candidate);
        if (diff < minDiff) {
          minDiff = diff;
          closest = candidate;
        }
      }

      if (minDiff < this.config.angleSnapThreshold) {
        const snappedAngle = (closest * Math.PI) / 180;
        const length = distance(wall.start, wall.end);
        const newEnd = {
          x: wall.start.x + Math.cos(snappedAngle) * length,
          y: wall.start.y + Math.sin(snappedAngle) * length,
        };
        return { ...wall, end: newEnd };
      }

      return wall;
    });
  }

  private fixIntersections(walls: ProcessedWall[]): ProcessedWall[] {
    return walls.map((wall) => {
      let fixed = wall;
      for (const other of walls) {
        if (other.id === wall.id) {
          continue;
        }
        const intersection = lineIntersection(fixed.start, fixed.end, other.start, other.end);
        if (!intersection) {
          continue;
        }
        const threshold = this.config.cornerSnapThreshold;
        if (distance(fixed.start, intersection) < threshold) {
          fixed = { ...fixed, start: intersection };
        }
        if (distance(fixed.end, intersection) < threshold) {
          fixed = { ...fixed, end: intersection };
        }
      }
      return fixed;
    });
  }

  private removeDuplicates(walls: ProcessedWall[]): ProcessedWall[] {
    const unique: ProcessedWall[] = [];
    for (const wall of walls) {
      const isDuplicate = unique.some((existing) => {
        if (existing.category !== wall.category) {
          return false;
        }
        const threshold = 0.02;
        const sameDirection =
          distance(existing.start, wall.start) < threshold && distance(existing.end, wall.end) < threshold;
        const reverseDirection =
          distance(existing.start, wall.end) < threshold && distance(existing.end, wall.start) < threshold;
        const overlap = calculateOverlap(existing, wall) > 0.8;
        return sameDirection || reverseDirection || overlap;
      });
      if (!isDuplicate) {
        unique.push(wall);
      }
    }
    return unique;
  }

  private removeVeryTinySegments(walls: ProcessedWall[]): ProcessedWall[] {
    return walls.filter((wall) => distance(wall.start, wall.end) >= this.config.minFinalSegmentLength);
  }

  private extractCorners(room: ProcessedRoom): Vector2[] {
    const set = new Map<string, Vector2>();
    const allWalls = [...room.walls, ...room.doors, ...room.windows, ...room.openings];
    for (const wall of allWalls) {
      const start = this.snapPoint(wall.start);
      const end = this.snapPoint(wall.end);
      set.set(packVector(start), start);
      set.set(packVector(end), end);
    }
    return Array.from(set.values()).sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  }

  private validateAndFix(room: ProcessedRoom): ProcessedRoom {
    const corners = room.corners;
    return {
      walls: this.snapWallsToCorners(room.walls, corners),
      doors: this.snapWallsToCorners(room.doors, corners),
      windows: this.snapWallsToCorners(room.windows, corners),
      openings: this.snapWallsToCorners(room.openings, corners),
      corners,
    };
  }

  private snapWallsToCorners(walls: ProcessedWall[], corners: Vector2[]): ProcessedWall[] {
    return walls.map((wall) => {
      let start = wall.start;
      let end = wall.end;
      const nearestStart = findNearestCorner(start, corners, this.config.cornerSnapThreshold);
      if (nearestStart) {
        start = nearestStart;
      }
      const nearestEnd = findNearestCorner(end, corners, this.config.cornerSnapThreshold);
      if (nearestEnd) {
        end = nearestEnd;
      }
      return { ...wall, start, end };
    });
  }

  private preserveSmallWalls(room: ProcessedRoom, originalWalls: ProcessedWall[]): ProcessedRoom {
    const enhanced: ProcessedRoom = {
      walls: [...room.walls],
      doors: room.doors,
      windows: room.windows,
      openings: room.openings,
      corners: room.corners,
    };

    const processedIds = new Set(room.walls.map((wall) => wall.id));
    for (const wall of originalWalls) {
      if (processedIds.has(wall.id)) {
        continue;
      }
      const length = distance(wall.start, wall.end);
      if (length < this.config.minFinalSegmentLength) {
        continue;
      }
      const isUnique = !room.walls.some((existing) => {
        const distStart = distance(wall.start, existing.start);
        const distEnd = distance(wall.end, existing.end);
        const distStartEnd = distance(wall.start, existing.end);
        const distEndStart = distance(wall.end, existing.start);
        return (distStart < 0.05 && distEnd < 0.05) || (distStartEnd < 0.05 && distEndStart < 0.05);
      });
      if (isUnique) {
        enhanced.walls.push({
          ...wall,
          start: this.snapPoint(wall.start),
          end: this.snapPoint(wall.end),
        });
      }
    }
    return enhanced;
  }
}

export function buildRoomDefinitions(
  processedRoom: ProcessedRoom,
  options: { scalingFactor?: number } = {},
): RoomDefinition[] {
  const scalingFactor = options.scalingFactor ?? DEFAULT_SCALING_FACTOR;
  const scenePolygons = calculateAllFloorPolygons(processedRoom, scalingFactor);
  return scenePolygons
    .filter((polygon) => polygon.length >= 3)
    .map((scenePolygon, index) => ({
      id: `processed-room-${index + 1}`,
      displayName: `Room ${index + 1}`,
      scenePolygon,
      worldPolygon: scenePolygon.map((point) => convertSceneToWorld(point, scalingFactor)),
    }));
}


type Source = string | CapturedRoom | Record<string, unknown>;

export function generateFloorPlanData(
  source: Source,
  options: { processingConfig?: Partial<ProcessingConfig>; scalingFactor?: number } = {},
): RoomProcessingResult {
  const scalingFactor = options.scalingFactor ?? DEFAULT_SCALING_FACTOR;
  const capturedRoom = resolveCapturedRoom(source);
  return generateFloorPlanDataFromCapturedRoom(capturedRoom, options, scalingFactor);
}

export function loadAndProcessRoom(
  source: Source,
  options: { processingConfig?: Partial<ProcessingConfig>; scalingFactor?: number } = {},
) {
  const data = generateFloorPlanData(source, options);
  return data;
}

export function generateFloorPlanDataFromCapturedRoom(
  capturedRoom: CapturedRoom,
  options: { processingConfig?: Partial<ProcessingConfig>; scalingFactor?: number } = {},
  scalingFactorOverride?: number,
): RoomProcessingResult {
  const processor = new RoomPlanProcessor(options.processingConfig);
  console.log('processor', processor);
  const processedRoom = processor.process(capturedRoom);
  console.log('processedRoom', processedRoom);
  const scalingFactor = scalingFactorOverride ?? options.scalingFactor ?? DEFAULT_SCALING_FACTOR;
  const rooms = buildRoomDefinitions(processedRoom, { scalingFactor });
  console.log('rooms', rooms);
  return { processedRoom, rooms, scalingFactor };
}

function distance(a: Vector2, b: Vector2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function wall1Length(wall: ProcessedWall): number {
  return distance(wall.start, wall.end);
}

function dot(a: Vector2, b: Vector2): number {
  return a.x * b.x + a.y * b.y;
}

function pointToLineDistance(point: Vector2, lineStart: Vector2, lineEnd: Vector2): number {
  const lineVec = { x: lineEnd.x - lineStart.x, y: lineEnd.y - lineStart.y };
  const pointVec = { x: point.x - lineStart.x, y: point.y - lineStart.y };
  const lineLengthSq = dot(lineVec, lineVec);
  if (lineLengthSq < 0.0001) {
    return distance(point, lineStart);
  }
  const t = clamp(dot(pointVec, lineVec) / lineLengthSq, 0, 1);
  const projection = {
    x: lineStart.x + lineVec.x * t,
    y: lineStart.y + lineVec.y * t,
  };
  return distance(point, projection);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lineIntersection(p1: Vector2, p2: Vector2, p3: Vector2, p4: Vector2): Vector2 | null {
  const denominator = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
  if (Math.abs(denominator) < 0.001) {
    return null;
  }
  const t =
    ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) /
    denominator;
  const u =
    -((p1.x - p2.x) * (p1.y - p3.y) - (p1.y - p2.y) * (p1.x - p3.x)) /
    denominator;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return {
      x: p1.x + t * (p2.x - p1.x),
      y: p1.y + t * (p2.y - p1.y),
    };
  }
  return null;
}

function calculateOverlap(wall1: ProcessedWall, wall2: ProcessedWall): number {
  const dir1 = normalize({
    x: wall1.end.x - wall1.start.x,
    y: wall1.end.y - wall1.start.y,
  });
  const dir2 = normalize({
    x: wall2.end.x - wall2.start.x,
    y: wall2.end.y - wall2.start.y,
  });
  const dotProduct = Math.abs(dot(dir1, dir2));
  if (dotProduct <= 0.95) {
    return 0;
  }
  const proj1Start = dot(wall1.start, dir1);
  const proj1End = dot(wall1.end, dir1);
  const proj2Start = dot(wall2.start, dir1);
  const proj2End = dot(wall2.end, dir1);
  const wall1Min = Math.min(proj1Start, proj1End);
  const wall1Max = Math.max(proj1Start, proj1End);
  const wall2Min = Math.min(proj2Start, proj2End);
  const wall2Max = Math.max(proj2Start, proj2End);
  const overlapStart = Math.max(wall1Min, wall2Min);
  const overlapEnd = Math.min(wall1Max, wall2Max);
  if (overlapEnd <= overlapStart) {
    return 0;
  }
  const overlapLength = overlapEnd - overlapStart;
  const wall1Length = wall1Max - wall1Min;
  const wall2Length = wall2Max - wall2Min;
  const minLength = Math.min(wall1Length, wall2Length);
  return minLength > 0 ? overlapLength / minLength : 0;
}

function normalize(vector: Vector2): Vector2 {
  const length = Math.hypot(vector.x, vector.y);
  if (length < 0.0001) {
    return { x: 1, y: 0 };
  }
  return { x: vector.x / length, y: vector.y / length };
}

function findNearestCorner(point: Vector2, corners: Vector2[], threshold: number): Vector2 | null {
  let nearest: Vector2 | null = null;
  let minDist = threshold;
  for (const corner of corners) {
    const dist = distance(point, corner);
    if (dist < minDist) {
      minDist = dist;
      nearest = corner;
    }
  }
  return nearest;
}

function packVector(point: Vector2): string {
  const rx = Math.round(point.x * 1000) / 1000;
  const ry = Math.round(point.y * 1000) / 1000;
  return `${rx},${ry}`;
}

function resolveCapturedRoom(source: Source): CapturedRoom {
  if (typeof source === 'string') {
    const trimmed = source.trim();
    const looksLikeJson = trimmed.startsWith('{') || trimmed.startsWith('[');
    if (looksLikeJson) {
      return loadCapturedRoomFromJsonString(source);
    }
    throw new Error(
      'Loading captured room from file path is not supported. Provide a JSON string/object or use loadCapturedRoomFromUrl instead.',
    );
  }
  if (isCapturedRoomSource(source)) {
    return normalizeCapturedRoom(source);
  }
  return normalizeCapturedRoom(source);
}

function isCapturedRoomSource(value: unknown): value is CapturedRoom {
  if (!value || typeof value !== 'object') {
    return false;
  }
  return (
    Array.isArray((value as CapturedRoom).walls) &&
    Array.isArray((value as CapturedRoom).doors) &&
    Array.isArray((value as CapturedRoom).windows) &&
    Array.isArray((value as CapturedRoom).openings)
  );
}

function randomId(): string {
  if (typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // bỏ qua lỗi và fallback
    }
  }
  if (typeof crypto.randomBytes === 'function') {
    try {
      return `wall-${crypto.randomBytes(8).toString('hex')}`;
    } catch {
      // Fall back to Math.random if randomBytes fails
    }
  }
  return `wall-${Math.random().toString(36).slice(2, 11)}`;
}

function convertWorldToScene(point: Vector2, scalingFactor: number): Vector2 {
  return {
    x: -point.x * scalingFactor,
    y: point.y * scalingFactor,
  };
}

function convertSceneToWorld(point: Vector2, scalingFactor: number): Vector2 {
  return {
    x: -point.x / scalingFactor,
    y: point.y / scalingFactor,
  };
}

function calculateAllFloorPolygons(processedRoom: ProcessedRoom, scalingFactor: number): Vector2[][] {
  const polygons: Vector2[][] = [];
  const roomPolygons = findAllRoomsFromWalls(processedRoom, scalingFactor);
  if (roomPolygons.length) {
    polygons.push(...roomPolygons);
  }
  if (!polygons.length) {
    const fallback = calculateOuterBoundary(processedRoom, scalingFactor);
    if (fallback) {
      polygons.push(fallback);
    }
  }
  return polygons;
}

function findAllRoomsFromWalls(processedRoom: ProcessedRoom, scalingFactor: number): Vector2[][] {
  if (!processedRoom.walls.length) {
    return [];
  }

  const endpoints = new Map<string, { point: Vector2; neighbors: Vector2[] }>();

  const quantize = (point: Vector2, step = 0.5): Vector2 => ({
    x: Math.round(point.x / step) * step,
    y: Math.round(point.y / step) * step,
  });

  const addConnection = (point: Vector2, neighbor: Vector2) => {
    const key = packVector(point);
    if (!endpoints.has(key)) {
      endpoints.set(key, { point, neighbors: [] });
    }
    endpoints.get(key)!.neighbors.push(neighbor);
  };

  for (const wall of processedRoom.walls) {
    const start = quantize(convertWorldToScene(wall.start, scalingFactor));
    const end = quantize(convertWorldToScene(wall.end, scalingFactor));
    addConnection(start, end);
    addConnection(end, start);
  }

  const rooms: Vector2[][] = [];
  for (const entry of endpoints.values()) {
    const cycles = findCyclesFromPoint(entry.point, endpoints);
    rooms.push(...cycles);
  }

  const uniqueRooms: Vector2[][] = [];
  const signatures = new Set<string>();
  for (const room of rooms) {
    if (room.length < 3) {
      continue;
    }
    const sorted = [...room].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
    const signature = sorted.map((p) => `${p.x},${p.y}`).join('|');
    if (!signatures.has(signature)) {
      signatures.add(signature);
      uniqueRooms.push(room);
    }
  }

  return uniqueRooms;
}

function findCyclesFromPoint(
  start: Vector2,
  endpoints: Map<string, { point: Vector2; neighbors: Vector2[] }>,
): Vector2[][] {
  const threshold = 2.0;
  const bestCycles = new Map<number, Vector2[]>();

  const dfs = (current: Vector2, path: Vector2[], localVisited: Set<string>, depth: number) => {
    if (depth > 20) {
      return;
    }
    const entry = endpoints.get(packVector(current));
    if (!entry) {
      return;
    }
    for (const next of entry.neighbors) {
      const edgeKey = edgeSignature(current, next);
      if (path.length >= 3) {
        const distToStart = distance(path[0], next);
        if (distToStart < threshold) {
          const cycle = [...path, next];
          const normalized = normalizeCycle(cycle);
          const size = normalized.length;
          const currentBest = bestCycles.get(size);
          if (!currentBest || polygonArea(normalized) < polygonArea(currentBest)) {
            bestCycles.set(size, normalized);
          }
          continue;
        }
      }
      if (localVisited.has(edgeKey)) {
        continue;
      }
      if (
        path.length > 1 &&
        distance(path[path.length - 2], next) < threshold
      ) {
        continue;
      }
      const newVisited = new Set(localVisited);
      newVisited.add(edgeKey);
      dfs(next, [...path, next], newVisited, depth + 1);
    }
  };

  dfs(start, [start], new Set<string>(), 0);
  return Array.from(bestCycles.values());
}

function edgeSignature(a: Vector2, b: Vector2): string {
  const [ax, ay] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  const [bx, by] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
  return `${ax},${ay}->${bx},${by}`;
}

function normalizeCycle(cycle: Vector2[]): Vector2[] {
  let minIndex = 0;
  for (let i = 1; i < cycle.length; i++) {
    const point = cycle[i];
    const minPoint = cycle[minIndex];
    if (point.x < minPoint.x || (point.x === minPoint.x && point.y < minPoint.y)) {
      minIndex = i;
    }
  }
  return [...cycle.slice(minIndex), ...cycle.slice(0, minIndex)];
}

function polygonArea(polygon: Vector2[]): number {
  if (polygon.length < 3) {
    return 0;
  }
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const j = (i + 1) % polygon.length;
    area += polygon[i].x * polygon[j].y;
    area -= polygon[j].x * polygon[i].y;
  }
  return Math.abs(area) / 2;
}

function calculateOuterBoundary(processedRoom: ProcessedRoom, scalingFactor: number): Vector2[] | null {
  if (!processedRoom.walls.length) {
    return null;
  }
  const pointMap = new Map<string, Vector2>();
  const quantize = (point: Vector2, step = 0.5): Vector2 => ({
    x: Math.round(point.x / step) * step,
    y: Math.round(point.y / step) * step,
  });
  for (const wall of processedRoom.walls) {
    const start = quantize(convertWorldToScene(wall.start, scalingFactor));
    const end = quantize(convertWorldToScene(wall.end, scalingFactor));
    pointMap.set(packVector(start), start);
    pointMap.set(packVector(end), end);
  }
  const points = Array.from(pointMap.values());
  if (points.length < 3) {
    return null;
  }
  return createConvexHull(points);
}

function createConvexHull(points: Vector2[]): Vector2[] {
  if (points.length < 3) {
    return [...points];
  }
  let bottomMost = points[0];
  let bottomIndex = 0;
  for (let i = 1; i < points.length; i++) {
    const point = points[i];
    if (point.y < bottomMost.y || (point.y === bottomMost.y && point.x < bottomMost.x)) {
      bottomMost = point;
      bottomIndex = i;
    }
  }
  const sorted = points.slice();
  sorted.splice(bottomIndex, 1);
  sorted.sort((a, b) => {
    const angleA = Math.atan2(a.y - bottomMost.y, a.x - bottomMost.x);
    const angleB = Math.atan2(b.y - bottomMost.y, b.x - bottomMost.x);
    if (Math.abs(angleA - angleB) < 0.001) {
      const distA = distance(bottomMost, a);
      const distB = distance(bottomMost, b);
      return distA - distB;
    }
    return angleA - angleB;
  });
  const hull: Vector2[] = [bottomMost];
  for (const point of sorted) {
    while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0) {
      hull.pop();
    }
    hull.push(point);
  }
  return hull;
}

function cross(a: Vector2, b: Vector2, c: Vector2): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
