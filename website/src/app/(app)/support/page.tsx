import type { Metadata } from 'next';

import { SupportScreen } from '@/features/support/components/support-screen';

export const metadata: Metadata = {
  title: 'Support',
  description: 'Raise a ticket and talk to the distributor.',
};

export default function SupportPage() {
  return <SupportScreen />;
}
