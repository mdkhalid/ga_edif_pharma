import type { Metadata } from 'next';

import { ShipmentsScreen } from '@/features/shipments/components/shipments-screen';

export const metadata: Metadata = {
  title: 'Shipments',
  description: 'Follow your organisation’s consignments, e-way bills and proof of delivery.',
};

export default function ShipmentsPage() {
  return <ShipmentsScreen />;
}
