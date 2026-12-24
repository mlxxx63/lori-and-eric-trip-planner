import type { Metadata } from 'next';
import { ChangeDates } from '@/components/home/ChangeDates';

export const metadata: Metadata = { title: 'Change dates' };

export default function Page() {
  return <ChangeDates />;
}
