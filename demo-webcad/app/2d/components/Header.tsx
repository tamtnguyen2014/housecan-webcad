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

const Header = () => {
  const [form, setForm] = useState({
    gridSize: '900',
    snapSize: '1',
    floor: '1F',
  });
  const [isSnapActive, setIsSnapActive] = useState(true); // Snap is active by default

  const eventBus = EventBus.getInstance();

  // Emit initial values on component mount to sync with RoomRenderer
  useEffect(() => {
    // Emit initial snap state
    eventBus.emit('snap-state-changed', isSnapActive);
    console.log('Initial snap state emitted:', isSnapActive);

    // Emit initial snap value
    eventBus.emit('snap-value-changed', form.snapSize);
    console.log('Initial snap value emitted:', form.snapSize);

    // Emit initial grid module
    const gridModule = parseInt(form.gridSize);
    eventBus.emit('grid-module-changed', gridModule);
    console.log('Initial grid module emitted:', gridModule);
  }, []); // Empty dependency array = run once on mount

  // Handle grid size change
  const handleGridSizeChange = (value: string) => {
    setForm({ ...form, gridSize: value });
    const gridModule = parseInt(value);
    eventBus.emit('grid-module-changed', gridModule);
    console.log('Grid module changed to:', gridModule);
  };

  // Handle snap size change
  const handleSnapSizeChange = (value: string) => {
    setForm({ ...form, snapSize: value });
    eventBus.emit('snap-value-changed', value);
    console.log('Snap value changed to:', value);
  };

  // Toggle snap active/inactive
  const toggleSnap = () => {
    const newSnapState = !isSnapActive;
    setIsSnapActive(newSnapState);
    eventBus.emit('snap-state-changed', newSnapState);
    console.log('Snap state changed to:', newSnapState ? 'ACTIVE' : 'INACTIVE');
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
              <div className='flex items-center gap-2 w-full'>
                <span className='text-sm text-gray-600 font-medium'>Grid:</span>
                <CustomSelect
                  options={[
                    {
                      label: '900 mm',
                      value: '900',
                    },
                    {
                      label: '910 mm',
                      value: '910',
                    },
                    {
                      label: '1000 mm',
                      value: '1000',
                    },
                  ]}
                  value={form.gridSize}
                  onValueChange={handleGridSizeChange}
                  className={cn('flex-1 border-none')}
                />
              </div>
            </div>
            <div className='flex h-full w-[13rem] items-center border-r pl-3.5'>
              <div className='flex items-center gap-2 w-full'>
                <span className='text-sm text-gray-600 font-medium'>Snap:</span>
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
