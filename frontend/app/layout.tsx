import type { Metadata, Viewport } from 'next';
import './globals.css';
import './tokens.css';
import { CartProvider } from '@/context/CartContext';
import { DeliveryAddressProvider } from '@/context/DeliveryAddressContext';
import { AuthProvider } from '@/context/AuthContext';
import { WishlistProvider } from '@/context/WishlistContext';
import { QueryProvider } from '@/components/providers/QueryProvider';
import { ToastProvider } from '@/components/ui/toast';
import { AppShell } from '@/components/layout/AppShell';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0D1230',
};

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  icons: {
    icon: [
      { url: '/favicon-light.png?v=3', type: 'image/png', sizes: '64x64' },
      { url: '/favicon-dark.png?v=3', type: 'image/png', sizes: '64x64', media: '(prefers-color-scheme: dark)' },
      { url: '/favicon.svg?v=3', type: 'image/svg+xml', sizes: 'any' },
    ],
  },
  title: 'سَدِيم | تسوّق من المتاجر والمطاعم المحلية',
  description: 'منصة تسوّق محلية تربط المطاعم والمتاجر بالزبائن بسهولة وأمان.',
  openGraph: {
    title: 'سَدِيم | تسوّق من المتاجر والمطاعم المحلية',
    description: 'منصة تسوّق محلية تربط المطاعم والمتاجر بالزبائن بسهولة وأمان.',
    locale: 'ar_PS',
    type: 'website',
    siteName: 'سَدِيم',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <QueryProvider>
          <AuthProvider>
            <WishlistProvider>
              <CartProvider>
                <DeliveryAddressProvider>
                  <ToastProvider>
                    <AppShell>{children}</AppShell>
                  </ToastProvider>
                </DeliveryAddressProvider>
              </CartProvider>
            </WishlistProvider>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
