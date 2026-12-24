import type { Metadata } from 'next';
import { Suspense } from 'react';
import { KnowView } from '@/components/know/KnowView';

export const metadata: Metadata = { title: 'Good to know' };

export default function Page() {
  return (
    <Suspense>
      <KnowView />
    </Suspense>
  );
}
