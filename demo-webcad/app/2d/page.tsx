'use client';
import { useEffect, useRef, useState } from 'react';
import Header from './components/Header';
import SidebarLeft from './components/SidebarLeft';
import {
  Copy,
  BringToFront,
  SendToBack,
  SquarePlus,
  SquareMinus,
  Trash,
  ZoomIn,
  ZoomOut,
  Maximize,
  Undo,
  Redo,
} from 'lucide-react';
import { FloorPlanViewer, DrawMode, FloorPlan, Room } from '../../../src';
import { cn } from '../../lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

const Page2D = () => {
  const [form, setForm] = useState({
    gridSize: '900',
    snapSize: '1/2',
    floor: '1F',
  });
  const viewerRef = useRef<FloorPlanViewer | null>(null);
  const [floorPlan, setFloorPlan] = useState<FloorPlan>(new FloorPlan());
  const [gridUnit, setGridUnit] = useState<number>(910);
  const [scanData, setScanData] = useState<unknown>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(1);

  useEffect(() => {
    renderFloorPlan();
  }, []);

  const renderFloorPlan = () => {
    const container = document.getElementById('2d-container');
    viewerRef.current = new FloorPlanViewer(container as HTMLElement);
    const viewerInstance = viewerRef?.current;
    viewerInstance.render();
    viewerInstance.setFloorPlan(floorPlan);
    viewerInstance.setGridUnit(gridUnit);
    handleAutoLoad();
  };
  const handleAutoLoad = async () => {
    const jsonData = await loadScanData();
    if (jsonData) {
      const floorPlan = FloorPlan.fromJson(jsonData) as FloorPlan;
      const flattenedData = floorPlan?.getFlattenedActiveElementsForViewer();
      viewerRef.current?.loadData(
        flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
      );
    }
    viewerRef.current?.render();
  };
  const loadScanData = async () => {
    try {
      const response = await fetch('/assets/BIM2.json');
      const data = await response.json();
      setScanData(data);
      return data;
    } catch (error) {
      console.error('Error loading scan data:', error);
      return null;
    }
  };
  const handleZoomIn = () => {
    if (viewerRef.current) {
      viewerRef.current.zoomIn();
      const currentZoomData = viewerRef.current.getZoom();
      setCurrentZoom(currentZoomData);
    }
  };

  const handleZoomOut = () => {
    if (viewerRef.current) {
      viewerRef.current.zoomOut();
      const currentZoomData = viewerRef.current.getZoom();
      setCurrentZoom(currentZoomData);
    }
  };
  return (
    <div className='border-light-grey overflow-hidden rounded-xl border bg-[#fff]'>
      <Header />
      <div
        className={cn(
          'relative grid h-[calc(100dvh-4rem)] min-h-[40rem] overflow-hidden transition-all duration-500 grid-cols-[24rem_1fr]'
        )}
      >
        <SidebarLeft />
        <div className='relative h-[inherit]'>
          <div
            id='2d-container'
            className='absolute top-0 right-0 bottom-0 left-0 h-full bg-[#f1f2f3]'
          ></div>
          <div className='absolute bottom-7 flex h-0 w-full items-center justify-between'>
            <div className='flex flex-1 justify-start gap-2 pl-2'>
              <div className='custom-shadow flex w-fit gap-1 rounded-md bg-white p-1'>
                <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                  <Undo className='size-4' />
                </div>
                <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                  <Redo className='size-4' />
                </div>
              </div>
            </div>
            <div className='flex flex-1 justify-center'>
              <div className='custom-shadow flex w-fit gap-1 rounded-md bg-white p-1'>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                      <Copy className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Duplicate
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                      <BringToFront className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Bring to Front
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                      <SendToBack className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Send to Back
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                      <SquarePlus className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Add Wall
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                      <SquareMinus className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Delete Wall
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                      <Trash className='size-4' />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className='' side='top'>
                    Delete Room
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
            <div className='flex flex-1 justify-end gap-2 pr-2'>
              <div className='custom-shadow flex w-fit items-center gap-1 rounded-md bg-white p-1'>
                <div
                  className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'
                  onClick={handleZoomOut}
                >
                  <ZoomOut className='size-4' />
                </div>
                <div className='select-auto'>
                  {Math.round(currentZoom * 100)}%
                </div>
                <div
                  className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'
                  onClick={handleZoomIn}
                >
                  <ZoomIn className='size-4' />
                </div>
              </div>
            </div>
            {/* <div className='custom-shadow flex w-fit gap-1 rounded-md bg-white p-1'>
              <div className='size-8 flex items-center justify-center hover:bg-[#D1DBF0] rounded-md'>
                <Maximize className='size-4' />
              </div>
            </div> */}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Page2D;
