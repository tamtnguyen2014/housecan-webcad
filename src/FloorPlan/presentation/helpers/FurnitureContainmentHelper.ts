import { RoomHandler } from '../../../Optiframe/Handler/RoomHandler';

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
  floorPlan: any | null,
  position: { x: number; y: number }
): ContainingRoomData | null {
  // Use RoomHandler instead of FloorPlan for consistency
  const roomHandler = RoomHandler.getInstance();
  if (!roomHandler) return null;

  const room = roomHandler.findRoomContainingPoint(position.x, position.y);
  if (!room) return null;

  return {
    identifier: room.identifier,
    name: room.name,
    story: room.story,
    areaSquareMeters: room.getAreaSquareMeters(),
  };
}
