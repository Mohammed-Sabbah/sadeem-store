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
  themeColor: '#03749E',
};

export const metadata: Metadata = {
  title: 'سَدِيم | متاجر المحافظة الوسطى',
  description: 'منصة تسوّق محلية تربط متاجر المحافظة الوسطى بالزبائن مع حق المعاينة قبل الدفع.',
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
