import type { Metadata, Viewport } from 'next';
import { Inter, Inter_Tight } from 'next/font/google';
import './globals.css';
import { HandoverFinisher } from '@/components/handover-finisher';
import { THEME_SCRIPT } from '@/lib/theme-script';

// Inter for text, Inter Tight for headings and numbers. The Qur'an is set in KFGQPC Hafs (see globals.css).
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const interTight = Inter_Tight({ subsets: ['latin'], display: 'swap', variable: '--font-inter-tight' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://127.0.0.1:3000'),
  title: { default: 'ourkhatm — complete the Qur’an, together', template: '%s · ourkhatm' },
  description: 'Share a link, split the 30 juz, and finish the Qur’an together, in Ramadan or any time of year. No sign-up.',
  // The card a shared link unfolds into (WhatsApp, iMessage, X, Slack). public/og.png is 1200x630.
  openGraph: {
    title: 'ourkhatm: complete the Qur’an, together',
    description: 'Share one link with your family. Everyone takes a juz, and you finish the Qur’an between you.',
    type: 'website',
    siteName: 'ourkhatm',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'ourkhatm: a circle’s 30 juz filling in as each person reads theirs' }],
  },
  twitter: { card: 'summary_large_image', images: ['/og.png'] },
  applicationName: 'ourkhatm',
  // Added to an iPhone home screen it opens full screen, under a dark status bar that matches the band.
  // iOS 26.1+ lays a system blur over the top of installed apps that draw under the status bar
  // (black-translucent), and CSS can't lift it. A solid black bar matches the dark headers instead.
  appleWebApp: { capable: true, title: 'ourkhatm', statusBarStyle: 'black' },
  // The logo in the browser tab, and on the home screen when installed (the manifest covers Android).
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: { url: '/icons/apple-touch-icon.png', sizes: '180x180' },
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // Every screen opens with the dark band, in light and dark mode alike, so the browser bar matches it.
  themeColor: '#141414',
  colorScheme: 'light dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    // The head script sets data-theme before React loads, so the server's markup won't match it.
    <html lang="en" className={`${inter.variable} ${interTight.variable} antialiased`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body className="grain"><HandoverFinisher />{children}</body>
    </html>
  );
}
