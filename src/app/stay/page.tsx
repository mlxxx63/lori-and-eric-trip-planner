import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StayView } from '@/components/stay/StayView';

export const metadata: Metadata = { title: 'Places to stay' };

export default function Page() {
  return (
    <Suspense>
      <StayView />
    </Suspense>
  );
}
