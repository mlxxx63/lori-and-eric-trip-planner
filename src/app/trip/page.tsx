import type { Metadata } from 'next';
import { OpenTrip } from '@/components/share/OpenTrip';

export const metadata: Metadata = { title: 'Opening your trip' };

export default function Page() {
  return <OpenTrip />;
}
