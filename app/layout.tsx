import type { Metadata, Viewport } from 'next';
import './globals.css';
import { StoreProvider } from '@/lib/store';
import { NotificationDrawer } from '@/components/NotificationDrawer';
import { ToastNotification } from '@/components/ToastNotification';
import { ScrollToTop } from '@/components/ScrollToTop';

export const viewport: Viewport = {
  themeColor: '#0F1F38',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'CampusX — Applied Science Private University',
  description:
    'Your university experience at Applied Science Private University (ASU), thoughtfully organized in one clean digital workspace.',
  applicationName: 'CampusX',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'CampusX',
  },
  icons: {
    icon: [
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/pwa-192x192.png'],
  },
  openGraph: {
    title: 'CampusX — Applied Science Private University',
    description:
      'Smart campus navigation, courses, tasks, community events, and private wellbeing support for ASU students.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="font-sans bg-[#F4F6F9] text-[#0F172A] antialiased min-h-screen"
      >
        <script src="/chunk-recovery.js" async />
        <StoreProvider>
          <ScrollToTop />
          {children}
          <NotificationDrawer />
          <ToastNotification />
        </StoreProvider>
      </body>
    </html>
  );
}
