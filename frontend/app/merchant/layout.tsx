import type { Metadata } from 'next';
import MerchantShell from '@/features/merchant/components/MerchantShell';

export const metadata: Metadata = {
  title: 'لوحة التاجر | سَدِيم',
  robots: {
    index: false,
    follow: false,
  },
};

export default function MerchantLayout({ children }: { children: React.ReactNode }) {
  return <MerchantShell>{children}</MerchantShell>;
}
