import type { Metadata } from 'next';
import { PrintView } from '@/components/print/PrintView';

export const metadata: Metadata = { title: 'Our trip on paper' };

export default function Page() {
  return <PrintView />;
}
