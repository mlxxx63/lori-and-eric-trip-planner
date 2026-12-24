import type { Metadata } from 'next';
import { ShareView } from '@/components/share/ShareView';

export const metadata: Metadata = { title: 'Share the trip' };

export default function Page() {
  return <ShareView />;
}
