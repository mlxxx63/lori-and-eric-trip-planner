import type { MetadataRoute } from 'next';
import { GIFT } from '@/config';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${GIFT.names}’s trip`,
    short_name: 'Our trip',
    description: 'Budapest, Vienna and Prague, one day at a time.',
    start_url: '/',
    display: 'standalone',
    background_color: '#19205e',
    theme_color: '#19205e',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
