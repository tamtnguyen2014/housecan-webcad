'use client';

import React from 'react';
import { X } from 'lucide-react';
import { RemovedItemCard } from './removed-item-card';
import { FloorPlan } from '../../../src';
import { Category } from '../../../src';

interface RemovedEntity {
  identifier: string;
  name: string;
  category: string;
  isRemoved?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

interface RemovedItemsListProps {
  isOpen: boolean;
  onClose: () => void;
  removedItems: RemovedEntity[];
  onRestore: (identifier: string) => void;
  floorPlan?: FloorPlan; // FloorPlan instance to check wall relationships
}

export const RemovedItemsList: React.FC<RemovedItemsListProps> = ({
  isOpen,
  onClose,
  removedItems,
  onRestore,
  floorPlan,
}) => {
  if (!isOpen) return null;

  // Prevent wheel event from propagating to parent elements
  const handleWheel = (e: React.WheelEvent) => {
    // Stop propagation to prevent canvas zoom
    e.stopPropagation();
  };

  // Helper function to get parent room info for a wall
  const getParentRoomInfo = (item: RemovedEntity): { roomId: string; roomName: string } | null => {
    // Only check for walls (STRUCTURE category)
    if (item.category !== Category.WALL || !floorPlan) {
      return null;
    }

    // Check if this wall belongs to a room
    if (floorPlan.getRoomByWallIdentifier) {
      const parentRoom = floorPlan.getRoomByWallIdentifier(item.identifier,true);
      if (parentRoom) {
        return {
          roomId: parentRoom.identifier,
          roomName: parentRoom.name || 'Unnamed Room',
        };
      }
    }

    return null;
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/20 z-40 transition-opacity"
        onClick={onClose}
      />

      {/* Sidebar Panel */}
      <div 
        className="fixed right-0 top-0 h-full w-96 bg-white shadow-2xl z-50 flex flex-col"
        onWheel={handleWheel}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold text-gray-800">
            Removed Items ({removedItems.length})
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        {/* Content - Native Scrollable Area */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4">
          {removedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-12">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                <svg
                  className="w-8 h-8 text-gray-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
              </div>
              <p className="text-gray-500 text-sm">No removed items</p>
            </div>
          ) : (
            <div className="space-y-3">
              {removedItems.map((item) => (
                <RemovedItemCard
                  key={item.identifier}
                  item={item}
                  onRestore={onRestore}
                  parentRoomInfo={getParentRoomInfo(item)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
