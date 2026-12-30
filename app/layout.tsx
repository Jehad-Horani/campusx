import type { Metadata, Viewport } from 'next';
import './globals.css';
import { StoreProvider } from '@/lib/store';
import { NotificationDrawer } from '@/components/NotificationDrawer';
import { ToastNotification } from '@/components/ToastNotification';

export const viewport: Viewport = {
  themeColor: '#F4F6F9',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'CampusX — Applied Science Private University',
  description:
    'Your university experience at Applied Science Private University (ASU), thoughtfully organized in one clean digital workspace.',
  openGraph: {
    title: 'CampusX — Applied Science Private University',
    description:
      'Smart campus navigation, courses, tasks, community events, and private wellbeing support for ASU students.',
    type: 'website',
  },
  manifest: '/manifest.json',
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
        <StoreProvider>
          {children}
          <NotificationDrawer />
          <ToastNotification />
        </StoreProvider>
      </body>
    </html>
  );
}
