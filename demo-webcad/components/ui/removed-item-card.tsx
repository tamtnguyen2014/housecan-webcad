'use client';

import React, { useState } from 'react';
import { RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from './button';
import { Category } from '../../../src';
interface RemovedEntity {
  identifier: string;
  name: string;
  category: string;
  isRemoved?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

interface RemovedItemCardProps {
  item: RemovedEntity;
  onRestore: (identifier: string) => void;
  parentRoomInfo?: {
    roomId: string;
    roomName: string;
  } | null;
}

const getCategoryColor = (category: string): string => {
  const colors: Record<string, string> = {
    ROOM: 'bg-blue-100 text-blue-800',
    STRUCTURE: 'bg-gray-100 text-gray-800',
    FITTING: 'bg-green-100 text-green-800',
    WINDOW: 'bg-cyan-100 text-cyan-800',
    STAIR: 'bg-purple-100 text-purple-800',
    EQUIPMENT: 'bg-orange-100 text-orange-800',
    VENTILATION_EQUIPMENT: 'bg-teal-100 text-teal-800',
    ELECTRICAL: 'bg-yellow-100 text-yellow-800',
    OBJECT: 'bg-pink-100 text-pink-800',
    SHAPE: 'bg-indigo-100 text-indigo-800',
  };
  return colors[category] || 'bg-gray-100 text-gray-800';
};

const getCategoryIcon = (category: string): string => {
  const icons: Record<string, string> = {
    ROOM: '🏠',
    STRUCTURE: '🧱',
    FITTING: '🚪',
    WINDOW: '🪟',
    STAIR: '🪜',
    EQUIPMENT: '⚙️',
    VENTILATION_EQUIPMENT: '💨',
    ELECTRICAL: '⚡',
    OBJECT: '📦',
    SHAPE: '🔷',
  };
  return icons[category] || '📄';
};

export const RemovedItemCard: React.FC<RemovedItemCardProps> = ({
  item,
  onRestore,
  parentRoomInfo,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
    
  
  const isWallWithRoom = item.category === Category.WALL && parentRoomInfo === null;
  console.log("LOG FROM CARD ELEMENT")
  console.log(isWallWithRoom)
  const handleRestore = async (e: React.MouseEvent) => {
    // Prevent event if it's a wall with a parent room
    if (isWallWithRoom) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    
    setIsRestoring(true);
    try {
      await onRestore(item.identifier);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-sm hover:shadow-md transition-shadow">
      {/* Card Header */}
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className="text-2xl flex-shrink-0">
              {getCategoryIcon(item.category)}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-medium text-gray-900 truncate text-sm">
                {item.name || 'Unnamed'}
              </h3>
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium mt-1 ${getCategoryColor(
                  item.category
                )}`}
              >
                {item.category}
              </span>
            </div>
          </div>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1 hover:bg-gray-100 rounded transition-colors flex-shrink-0"
            aria-label={isExpanded ? 'Collapse' : 'Expand'}
          >
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-gray-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-600" />
            )}
          </button>
        </div>

        {/* Restore Button */}
        <div className="mt-3">
          {isWallWithRoom ? (
            <div className="bg-amber-50 border border-amber-200 rounded-md p-3">
              <p className="text-xs text-amber-800 mb-2">
                This wall belongs to room: <span className="font-semibold">{parentRoomInfo?.roomName}</span>
              </p>
              <p className="text-xs text-amber-700">
                Please restore the room to restore this wall.
              </p>
            </div>
          ) : (
            <Button
              onClick={handleRestore}
              disabled={isRestoring || isWallWithRoom}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white text-sm py-2 disabled:opacity-50 disabled:cursor-not-allowed"
              size="sm"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              {isRestoring ? 'Restoring...' : 'Restore'}
            </Button>
          )}
        </div>
      </div>

      {/* Expanded Details */}
      {isExpanded && (
        <div className="border-t border-gray-200 p-3 bg-gray-50">
          <dl className="space-y-2 text-xs">
            <div>
              <dt className="text-gray-500 font-medium">ID:</dt>
              <dd className="text-gray-700 font-mono break-all">
                {item.identifier}
              </dd>
            </div>
            {item.center && (
              <div>
                <dt className="text-gray-500 font-medium">Position:</dt>
                <dd className="text-gray-700">
                  x: {item.center.x?.toFixed(2)}, y: {item.center.y?.toFixed(2)}
                </dd>
              </div>
            )}
            {item.width && item.height && (
              <div>
                <dt className="text-gray-500 font-medium">Size:</dt>
                <dd className="text-gray-700">
                  {item.width?.toFixed(2)} × {item.height?.toFixed(2)}
                </dd>
              </div>
            )}
            {item.rotation !== undefined && item.rotation !== null && (
              <div>
                <dt className="text-gray-500 font-medium">Rotation:</dt>
                <dd className="text-gray-700">{item.rotation}°</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </div>
  );
};
