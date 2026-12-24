import type { Metadata, Viewport } from 'next';
import { Grenze, Radio_Canada } from 'next/font/google';
import { Shell } from '@/components/shell/Shell';
import { GIFT } from '@/config';
import './globals.css';

// Radio-Canada's own reading face: open, sturdy letters made for screens, with every Hungarian and Czech accent.
const read = Radio_Canada({ subsets: ['latin', 'latin-ext'], variable: '--font-read', display: 'swap' });
// Grenze has the angular, knife-cut look of a carved printing block.
const carved = Grenze({ subsets: ['latin', 'latin-ext'], weight: ['600', '700', '800'], variable: '--font-carved', display: 'swap' });

export const metadata: Metadata = {
  title: { default: `${GIFT.names}’s trip`, template: `%s · ${GIFT.names}’s trip` },
  description: 'Budapest, Vienna and Prague, one day at a time.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Our trip', statusBarStyle: 'black-translucent' },
  // Phones turn dates and prices into call links otherwise
  formatDetection: { telephone: false, date: false, address: false, email: false },
};
export const viewport: Viewport = { themeColor: '#19205e', width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content' };

// Runs before the first paint, so a saved text size or trip never flashes in late.
const early = `try{var d=document.documentElement,t=localStorage.getItem('text-size');if(t)d.dataset.text=t;if(localStorage.getItem('trip'))d.setAttribute('data-has-trip','')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" className={`${read.variable} ${carved.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: early }} />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
