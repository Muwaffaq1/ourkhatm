import type { MetadataRoute } from 'next';

/** Lets people add ourkhatm to their home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'ourkhatm',
    short_name: 'ourkhatm',
    description: 'Share a link, split the 30 juz, and finish the Qur’an together.',
    start_url: '/circles',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#141414',
    theme_color: '#141414',
    categories: ['books', 'education', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
