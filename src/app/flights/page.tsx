import type { Metadata } from 'next';
import { FlightsView } from '@/components/flights/FlightsView';

export const metadata: Metadata = { title: 'Flights' };

export default function Page() {
  return <FlightsView />;
}
