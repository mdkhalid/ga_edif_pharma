import type { Metadata } from 'next';

import { LogisticsScreen } from '@/features/logistics/components/logistics-screen';

export const metadata: Metadata = { title: 'Logistics' };

export default function LogisticsPage() {
  return <LogisticsScreen />;
}
