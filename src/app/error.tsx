'use client';

import { useEffect } from 'react';
import { PageTop } from '@/components/PageTop';

export default function ErrorPage({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <>
      <PageTop title="Something went wrong" focus="halifax">
        <p>Your trip is safe on this device. Trying again usually fixes it.</p>
      </PageTop>
      <div className="page" style={{ paddingTop: '2rem' }}>
        <button className="btn" onClick={retry}>Try again</button>
      </div>
    </>
  );
}
