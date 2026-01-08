import Link from 'next/link';
import { Button } from '../components/ui/button';
export default function Home() {
  return (
    <div className='flex items-center justify-center h-screen flex-col gap-4'>
      <div className='text-2xl font-bold'>DEMO CODE WEB CAD</div>
      <Link href='/2d2dRoof'>
        <Button>2D 2dRoof</Button>
      </Link>
    </div>
  );
}
