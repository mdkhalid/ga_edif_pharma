import type { Metadata } from 'next';

import { ReturnsScreen } from '@/features/returns/components/returns-screen';

export const metadata: Metadata = { title: 'Returns' };

export default function ReturnsPage() {
  return <ReturnsScreen />;
}
