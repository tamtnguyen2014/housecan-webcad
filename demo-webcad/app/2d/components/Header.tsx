import CustomSelect from '@/components/ui/custom-select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { EventBus } from '../../../../src';
import { ViewerConfig } from '../../../../src/FloorPlan/constants/ViewerConfig';
import { FloorType } from '../../../../src/Optiframe/Types/FloorTypes';

interface HeaderProps {
  onFloorChange?: (floorValue: string) => void;
}

const Header = ({ onFloorChange }: HeaderProps) => {
  const searchParams = useSearchParams();

  // Convert FloorType từ URL sang format '1F', '2F', '3F'
  const floorTypeFromUrl = searchParams.get('floorType') as FloorType | null;
  const getFloorValueFromType = (floorType: FloorType | null): string => {
    if (!floorType) return '1F';
    const map: { [key in FloorType]: string } = {
      [FloorType.F1]: '1F',
      [FloorType.F2]: '2F',
      [FloorType.F3]: '3F',
      [FloorType.BASEMENT]: '1F', // Default to 1F for basement
    };
    return map[floorType] || '1F';
  };

  const [form, setForm] = useState({
    gridSize: ViewerConfig.GRID.DEFAULT_MODULE.toString(), // Lấy từ ViewerConfig thay vì hardcode
    snapSize: '1/2', // Mặc định snap 1/2 ô
    rotSnap: '45', // Mặc định xoay 45 độ
    floor: getFloorValueFromType(floorTypeFromUrl),
  });

  // Sync floor với URL khi URL thay đổi (chỉ sync khi URL thay đổi từ bên ngoài, không phải từ user action)
  useEffect(() => {
    const currentFloorFromUrl = getFloorValueFromType(floorTypeFromUrl);
    setForm((prev) => {
      if (currentFloorFromUrl && currentFloorFromUrl !== prev.floor) {
        console.log('[Header] Syncing floor from URL:', currentFloorFromUrl, 'previous:', prev.floor);
        return { ...prev, floor: currentFloorFromUrl };
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString(), floorTypeFromUrl]);
  const [isSnapActive, setIsSnapActive] = useState(true); // Snap is active by default
  const [isExistingMode, setIsExistingMode] = useState(false); // Existing mode default OFF

  // Debug: Log khi isSnapActive thay đổi
  useEffect(() => {
    console.log('[Heachder] isSnapActive changed:', {
      isActive: isSnapActive,
      status: isSnapActive ? 'true' : 'false',
      timestamp: new Date().toLocaleTimeString(),
    });
  }, [isSnapActive]);
  const [isBlockingMode, setIsBlockingMode] = useState(false);
  const [isAutoDimension, setIsAutoDimension] = useState(false);
  const [isNormalCursorMode, setIsNormalCursorMode] = useState(false); // Chế độ selection (mặc định tắt, giống như Snap button)

  const eventBus = EventBus.getInstance();

  // Normalize grid size value: làm tròn về bội của 5mm và giới hạn trong range 900-1200mm
  const normalizeGridSize = (value: string): number => {
    const numValue = parseInt(value) || 0;
    if (numValue <= 0) return 0;

    // Làm tròn về bội của 5mm gần nhất
    const roundedValue = Math.round(numValue / 5) * 5;

    // Giới hạn trong range 900-1200mm
    const minModule = ViewerConfig.GRID.MIN_MODULE; // 900
    const maxModule = ViewerConfig.GRID.MAX_MODULE; // 1200
    return Math.max(minModule, Math.min(maxModule, roundedValue));
  };

  // Handle grid size change - cho phép nhập tự do, chỉ update state
  const handleGridSizeChange = (value: string) => {
    // Chỉ cập nhật state, không normalize ngay để user có thể nhập tự do
    setForm((prevForm) => ({
      ...prevForm,
      gridSize: value,
    }));
  };

  // Apply normalized grid size (khi blur hoặc Enter)
  const applyGridSize = (value: string) => {
    const normalizedValue = normalizeGridSize(value);
    const defaultSnapSize = '1/2';

    if (normalizedValue > 0) {
      setForm((prevForm) => {
        // Emit grid size changed event
        eventBus.emit('grid-size-changed', normalizedValue);
        console.log('Grid size changed to:', normalizedValue);

        return {
          ...prevForm,
          gridSize: normalizedValue.toString(),
          snapSize: defaultSnapSize,
        };
      });
    }
  };

  // Handle snap size change
  const handleSnapSizeChange = (value: string) => {
    setForm((prevForm) => {
      // Emit snap value as fraction (e.g., "1/2", "1/4") - SnapManager expects fraction
      // SnapManager will calculate: snapIncrement = gridModule * snapFraction
      eventBus.emit('snap-value-changed', value);
      console.log('Snap value changed to:', value);

      return { ...prevForm, snapSize: value };
    });
  };

  // Toggle snap active/inactive
  const toggleSnap = () => {
    const newSnapState = !isSnapActive;
    console.log('[Header] 🎯 Toggling Snap:', {
      oldState: isSnapActive ? 'true' : 'false',
      newState: newSnapState ? 'true' : 'false',
      timestamp: new Date().toLocaleTimeString(),
    });
    setIsSnapActive(newSnapState);
  };

  // Toggle Existing mode
  const toggleExistingMode = () => {
    const newMode = !isExistingMode;
    setIsExistingMode(newMode);
    console.log('[Header] Toggling Existing mode:', newMode);
    eventBus.emit('existing-mode-toggled', { enabled: newMode });
  };
  const toggleBlockingMode = () => {
    const newMode = !isBlockingMode;
    setIsBlockingMode(newMode);
    console.log('[Header] Toggling Blocking mode:', newMode);
    eventBus.emit('blocking-mode-toggled', { enabled: newMode });
  };
  const getAngle = () => {
    eventBus.emit('get-angles');
  };
  // Toggle chế độ con trỏ chuột (bình thường <-> selection mode)
  const toggleNormalCursorMode = () => {
    console.log('[Header] Toggling normal cursor mode');
    console.log('[Header] EventBus instance:', eventBus);
    const listenerCount = eventBus.getListenerCount('toggle-room-color-selection');
    console.log('[Header] Listener count for toggle-room-color-selection:', listenerCount);
    eventBus.emit('toggle-room-color-selection');
    console.log('[Header] Event emitted: toggle-room-color-selection');
  };

  // Đồng bộ state -> EventBus sau khi render
  useEffect(() => {
    console.log('[Header]  Emitting snap-state-changed event:', {
      isSnapActive,
      status: isSnapActive ? 'true' : 'false',
      timestamp: new Date().toLocaleTimeString(),
    });
    eventBus.emit('snap-state-changed', isSnapActive);
  }, [eventBus, isSnapActive]);

  useEffect(() => {
    eventBus.emit('snap-value-changed', form.snapSize);
  }, [eventBus, form.snapSize]);

  useEffect(() => {
    const gridModule = parseInt(form.gridSize) || 0;
    eventBus.emit('grid-module-changed', gridModule);
    console.log('Grid module changed to:', gridModule, 'mm');
  }, [eventBus, form.gridSize]);

  // Handle rotation snap change
  const handleRotSnapChange = (value: string) => {
    // Check for negative input (including just '-')
    if (value.includes('-') || (value !== '' && Number(value) < 0)) {
      eventBus.emit('rotation-snap-invalid', { message: "Góc xoay không được âm!" });
      return;
    }

    // Check for value > 360
    if (value !== '' && Number(value) > 360) {
      eventBus.emit('rotation-snap-invalid', { message: "Góc xoay không được lớn hơn 360 độ!" });
      return;
    }

    setForm((prevForm) => ({
      ...prevForm,
      rotSnap: value,
    }));
  };

  useEffect(() => {
    const rotStep = parseInt(form.rotSnap) || 0;
    eventBus.emit('rotation-snap-step-changed', rotStep);
  }, [eventBus, form.rotSnap]);

  // Lắng nghe sync-snap-state sau khi các effect đã đăng ký
  useEffect(() => {
    const handleSyncSnapState = () => {
      console.log('[Header] Syncing snap state:', {
        isSnapActive,
        snapSize: form.snapSize,
        gridSize: form.gridSize,
        timestamp: new Date().toLocaleTimeString(),
      });
      eventBus.emit('snap-state-changed', isSnapActive);
      eventBus.emit('snap-value-changed', form.snapSize);
      const gridModule = parseInt(form.gridSize) || 0;
      eventBus.emit('grid-module-changed', gridModule);
    };

    eventBus.on('sync-snap-state', handleSyncSnapState);
    return () => {
      eventBus.off('sync-snap-state', handleSyncSnapState);
    };
  }, [eventBus, isSnapActive, form.snapSize, form.gridSize]);

  // Listen for room color selection state changes (chế độ selection)
  useEffect(() => {
    const handleRoomColorSelectionStateChanged = (payload: { enabled: boolean }) => {
      // enabled = true: chế độ selection (có thể kéo chọn phòng)
      // enabled = false: chế độ di chuyển lưới
      setIsNormalCursorMode(payload.enabled);
    };

    eventBus.on('room-color-selection-state-changed', handleRoomColorSelectionStateChanged);

    return () => {
      eventBus.off('room-color-selection-state-changed', handleRoomColorSelectionStateChanged);
    };
  }, [eventBus]);

  return (
    <div>
      <div className='border-light-grey flex h-10 w-full items-center border-b'>
        <div className='border-light-grey flex h-full min-w-[24rem] items-center border-r'>
          <div id='menu-container'></div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <div className='flex h-8 w-fit cursor-pointer items-center px-3.5'>
                <span className='ml-2'>Menu</span>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent className='w-56' align='start'>
              <DropdownMenuGroup>
                <DropdownMenuItem>File</DropdownMenuItem>
                <DropdownMenuItem>Save</DropdownMenuItem>
                <DropdownMenuItem>Export PDF</DropdownMenuItem>
                <DropdownMenuItem>Export DXF</DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className='flex h-full w-full justify-between'>
          <div className='flex h-full items-center'>
            {/* Mouse Selection button*/}
            <div className='flex h-full items-center border-r px-3.5'>
              <button
                onClick={toggleNormalCursorMode}
                className={cn(
                  'flex h-8 items-center gap-2 rounded px-4 text-sm font-medium transition-all',
                  isNormalCursorMode
                    ? 'bg-primary text-white hover:bg-primary/90 shadow-sm' // ON: chế độ con trỏ chuột bình thường (màu xanh)
                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300' // OFF: chế độ vẽ phòng (màu xám)
                )}
                title={isNormalCursorMode ? 'Chế độ con trỏ chuột bình thường (ON)' : 'Chế độ vẽ phòng (OFF)'}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M8 4L4 8H7V12H9V8H12L8 4Z"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>
            <div className='flex h-full w-[17rem] items-center border-r pl-3.5'>
              <div className='flex items-center gap-2 w-full pr-2'>
                <span className='text-sm text-gray-600 font-medium whitespace-nowrap'>Grid:</span>
                <input
                  type="number"
                  value={form.gridSize}
                  step="5"
                  onChange={(e) => handleGridSizeChange(e.target.value)}
                  onBlur={(e) => {
                    // Normalize và apply khi blur (khi user rời khỏi input)
                    applyGridSize(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    // Apply khi nhấn Enter
                    if (e.key === 'Enter') {
                      e.currentTarget.blur(); // Trigger blur để apply
                    }
                  }}
                  className={cn('w-16 px-1 py-0.5 border-none outline-none bg-transparent text-sm text-center')}
                  placeholder="900"
                />
                <span className='text-sm text-gray-600 whitespace-nowrap'>mm</span>
              </div>
            </div>
            <div className='flex h-full w-[17rem] items-center border-r pl-3.5'>
              <div className='flex items-center w-full pr-2'>
                <span className='text-sm text-gray-600 font-medium whitespace-nowrap pr-2'>Rotate Snap:</span>
                <input
                  type="number"
                  value={form.rotSnap}
                  step="5"
                  min="0"
                  max="360"
                  onChange={(e) => handleRotSnapChange(e.target.value)}
                  className={cn('w-10 px-1 py-0.5 border-none outline-none bg-transparent text-sm text-center')}
                  placeholder="45"
                />
                <span className='text-sm text-gray-600 whitespace-nowrap'>deg</span>
              </div>
            </div>
            <div className='flex h-full w-[13rem] items-center border-r pl-3.5'>
              <div className='flex items-center gap-2 w-full pr-2'>
                <span className='text-sm text-gray-600 font-medium whitespace-nowrap'>Snap:</span>
                <CustomSelect
                  options={[
                    {
                      label: '1/2',
                      value: '1/2',
                    },
                    {
                      label: '1/4',
                      value: '1/4',
                    }
                  ]}
                  value={form.snapSize}
                  onValueChange={handleSnapSizeChange}
                  className={cn('flex-1 border-none')}
                  disabled={!isSnapActive}
                />
              </div>
            </div>
            <div className='flex h-full items-center border-r px-3.5'>
              <button
                onClick={toggleSnap}
                className={cn(
                  'flex h-8 items-center gap-2 rounded px-4 text-sm font-medium transition-all',
                  isSnapActive
                    ? 'bg-primary text-white hover:bg-primary/90 shadow-sm'
                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                )}
              >
                <span className='font-semibold'>Snap {isSnapActive ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            {/* Existing Button */}
            <div className='flex h-full items-center border-r px-3.5'>
              <button
                onClick={toggleExistingMode}
                className={cn(
                  'flex h-8 items-center gap-2 rounded px-4 text-sm font-medium transition-all',
                  isExistingMode
                    ? 'bg-primary text-white hover:bg-primary/90 shadow-sm'
                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                )}
              >
                <span className='font-semibold'>Existing {isExistingMode ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            <div className='flex h-full items-center border-r px-3.5'>
              <button
                onClick={toggleBlockingMode}
                className={cn(
                  'flex h-8 items-center gap-2 rounded px-4 text-sm font-medium transition-all',
                  isBlockingMode
                    ? 'bg-primary text-white hover:bg-primary/90 shadow-sm'
                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                )}
              >
                <span className='font-semibold'>Blocking {isBlockingMode ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            <div className='flex h-full items-center border-r px-3.5'>
              <button
                onClick={getAngle}
                className={cn(
                  'flex h-8 items-center gap-2 rounded px-4 text-sm font-medium transition-all bg-gray-200 text-gray-600 hover:bg-gray-300'
                )}
              >
                <span className='font-semibold'>Get Angles</span>
              </button>
            </div>
            {/* menu edit */}
            <div className='flex h-full items-center border-r px-3.5'>
              <button
                onClick={() => {
                  const newState = !isAutoDimension;
                  setIsAutoDimension(newState);
                  eventBus.emit('toggle-auto-dimension', { isActive: newState });
                }}
                className={cn(
                  'flex h-8 items-center gap-2 rounded px-4 text-sm font-medium transition-all',
                  isAutoDimension
                    ? 'bg-primary text-white hover:bg-primary/90 shadow-sm'
                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                )}
                title="Toggle Auto Dimensions"
              >
                <span className='font-semibold'>Auto Dimension {isAutoDimension ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            {/* <div className='flex h-full items-center border-r px-3.5'>
              <button
                onClick={() => eventBus.emit('change-draw-mode', { mode: 'ROOF' })}
                className={cn(
                  'flex h-8 items-center gap-2 rounded px-4 text-sm font-medium transition-all bg-gray-200 text-gray-600 hover:bg-gray-300'
                )}
                title="Draw Roof (Polyline)"
              >
                <span className='font-semibold'>Roof</span>
              </button>
            </div> */}
            {/* menu edit */}
            <div className='flex h-full items-center border-r px-3.5'>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <div className='flex h-8 w-fit cursor-pointer items-center px-3.5'>
                    <span className='ml-2'>Edit</span>
                  </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent className='w-56' align='start'>
                  <DropdownMenuGroup>
                    <DropdownMenuItem>Lock</DropdownMenuItem>
                    <DropdownMenuItem>Unlock</DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        console.log('[Header] Merge Rooms clicked');
                        eventBus.emit('merge-selected-rooms-requested');
                      }}
                    >
                      Merge Rooms
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        console.log('[Header] Split Rooms clicked');
                        eventBus.emit('split-selected-rooms-requested');
                      }}
                    >
                      Split Rooms
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <div className='flex h-full items-center'>
            <div className='mr-2 flex items-center gap-1'>
              <div className='text-primary hover:text-primary flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-[#D1DBF0] font-bold hover:bg-[#D1DBF0]'>
                2D
              </div>
              <div className='text-foreground hover:text-primary flex h-8 w-8 cursor-pointer items-center justify-center rounded-md hover:bg-[#D1DBF0] hover:font-bold'>
                3D
              </div>
            </div>
            <div className='flex h-full w-[16rem] items-center border-l'>
              <CustomSelect
                options={[
                  {
                    label: 'Floor 1',
                    value: '1F',
                  },
                  {
                    label: 'Floor 2',
                    value: '2F',
                  },
                  {
                    label: 'Floor 3',
                    value: '3F',
                  },
                ]}
                value={form.floor}
                onValueChange={(value) => {
                  console.log('[Header] Floor changed to:', value);
                  setForm({ ...form, floor: value });
                  // Gọi callback để thay đổi URL và reload data
                  if (onFloorChange) {
                    console.log('[Header] Calling onFloorChange with:', value);
                    onFloorChange(value);
                  } else {
                    console.warn('[Header] onFloorChange callback is not provided');
                  }
                }}
                className={cn('w-full border-none')}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Header;
