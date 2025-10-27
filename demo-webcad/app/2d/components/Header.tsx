import CustomSelect from '@/components/ui/custom-select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useState } from 'react';

const Header = () => {
  const [form, setForm] = useState({
    gridSize: '900',
    snapSize: '1/2',
    floor: '1F',
  });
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
                onValueChange={(value) => setForm({ ...form, gridSize: value })}
                className={cn('w-full border-none')}
              />
            </div>
            <div className='flex h-full w-[11rem] items-center border-r pl-3.5'>
              <CustomSelect
                options={[
                  {
                    label: '1/2',
                    value: '1/2',
                  },
                  {
                    label: '1/4',
                    value: '1/4',
                  },
                  {
                    label: '1/8',
                    value: '1/8',
                  },
                ]}
                value={form.snapSize}
                onValueChange={(value) => setForm({ ...form, snapSize: value })}
                className={cn('w-full border-none')}
              />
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
