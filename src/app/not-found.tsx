import type { Metadata } from 'next';
import Link from 'next/link';
import { PageTop } from '@/components/PageTop';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <>
      <PageTop title="There’s no page here" focus="halifax">
        <p>The address may have a letter missing. Your trip is safe.</p>
      </PageTop>
      <div className="page" style={{ paddingTop: '2rem' }}>
        <Link className="btn" href="/">Go to the first page</Link>
      </div>
    </>
  );
}
