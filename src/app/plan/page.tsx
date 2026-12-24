import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PlanView } from '@/components/plan/PlanView';

export const metadata: Metadata = { title: 'Our days' };

export default function Page() {
  return (
    <Suspense>
      <PlanView />
    </Suspense>
  );
}
