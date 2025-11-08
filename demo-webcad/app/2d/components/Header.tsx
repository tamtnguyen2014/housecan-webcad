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
import { EventBus } from '../../../../src';
import { ViewerConfig } from '../../../../src/FloorPlan/constants/ViewerConfig';

const Header = () => {
  const [form, setForm] = useState({
    gridSize: ViewerConfig.GRID.DEFAULT_MODULE.toString(), // Lấy từ ViewerConfig thay vì hardcode
    snapSize: '1/2', // Mặc định snap 1/2 ô
    floor: '1F',
  });
  const [isSnapActive, setIsSnapActive] = useState(true); // Snap is active by default

  const eventBus = EventBus.getInstance();

  // Emit initial values on component mount to sync with RoomRenderer
  useEffect(() => {
    console.log('=== Header: Initializing snap settings ===');
    console.log('Initial snap state (Header):', isSnapActive);
    console.log('Initial snap size (Header):', form.snapSize);
    console.log('Initial grid size (Header):', form.gridSize);
    
    // Emit initial snap state - MUST be emitted first to ensure RoomRenderer receives correct state
    eventBus.emit('snap-state-changed', isSnapActive);
    console.log('✓ [Header] Emitted snap-state-changed:', isSnapActive ? 'ACTIVE' : 'INACTIVE');

    // Emit snap value as fraction (e.g., "1/2", "1/4") - SnapManager expects fraction, not mm value
    eventBus.emit('snap-value-changed', form.snapSize);
    console.log('✓ [Header] Emitted snap-value-changed:', form.snapSize);

    // Emit initial grid module
    const gridModule = parseInt(form.gridSize) || 0;
    eventBus.emit('grid-module-changed', gridModule);
    console.log('✓ [Header] Emitted grid-module-changed:', gridModule, 'mm');
    console.log('=== Header: Initialization complete ===');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Empty dependency array = run once on mount only
  // Them ham
  // Listen for sync request (khi RoomRenderer được tạo lại)
  useEffect(() => {
    const handleSyncSnapState = () => {
      console.log('=== Header: Syncing snap state after RoomRenderer recreation ===');
      console.log('Current snap state (Header):', isSnapActive);
      console.log('Current snap size (Header):', form.snapSize);
      console.log('Current grid size (Header):', form.gridSize);
      
      // Emit snap state - MUST be emitted first to ensure RoomRenderer receives correct state
      eventBus.emit('snap-state-changed', isSnapActive);
      console.log('✓ [Header] Emitted snap-state-changed:', isSnapActive ? 'ACTIVE' : 'INACTIVE');

      // Emit snap value as fraction (e.g., "1/2", "1/4") - SnapManager expects fraction, not mm value
      eventBus.emit('snap-value-changed', form.snapSize);
      console.log('✓ [Header] Emitted snap-value-changed:', form.snapSize);

      // Emit grid module
      const gridModule = parseInt(form.gridSize) || 0;
      eventBus.emit('grid-module-changed', gridModule);
      console.log('✓ [Header] Emitted grid-module-changed:', gridModule, 'mm');
    };

    eventBus.on('sync-snap-state', handleSyncSnapState);
    
    return () => {
      eventBus.off('sync-snap-state', handleSyncSnapState);
    };
  }, [isSnapActive, form.snapSize, form.gridSize, eventBus]);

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
        // Reset snapSize về giá trị mặc định khi gridSize thay đổi
        eventBus.emit('snap-value-changed', defaultSnapSize);
        eventBus.emit('grid-module-changed', normalizedValue);
        console.log('Grid module changed to:', normalizedValue, 'mm');
        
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
    setIsSnapActive(newSnapState);
    eventBus.emit('snap-state-changed', newSnapState);
    console.log('✓ [Header] Snap state changed to:', newSnapState ? 'ACTIVE' : 'INACTIVE');
    console.log('[Header] Current snap active state:', newSnapState);
  };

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
                    label: '1 Floor',
                    value: '1F',
                  },
                  {
                    label: '2 Floor',
                    value: '2F',
                  },
                  {
                    label: '3 Floor',
                    value: '3F',
                  },
                ]}
                value={form.floor}
                onValueChange={(value) => setForm({ ...form, floor: value })}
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
