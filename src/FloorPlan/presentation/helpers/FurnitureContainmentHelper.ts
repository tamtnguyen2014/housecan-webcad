import { FloorPlan } from '../../domain/models/FloorPlan';

export interface ContainingRoomData {
  identifier: string;
  name: string;
  key?: string;
  story: string;
  areaSquareMeters: number;
}

/**
 * Determine which room contains the given stage/world position.
 * Returns minimal room data for downstream usage.
 */
export function findContainingRoomForPosition(
  floorPlan: FloorPlan | null,
  position: { x: number; y: number }
): ContainingRoomData | null {
  if (!floorPlan) return null;

  const room = floorPlan.findRoomContainingPoint(position.x, position.y);
  if (!room) return null;

  return {
    identifier: room.identifier,
    name: room.name,
    story: room.story,
    areaSquareMeters: room.getAreaSquareMeters(),
  };
}
