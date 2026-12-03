import type { Metadata } from 'next';

import { ReturnsScreen } from '@/features/returns/components/returns-screen';

export const metadata: Metadata = {
  title: 'Returns',
  description: 'Request a return and follow its status.',
};

export default function ReturnsPage() {
  return <ReturnsScreen />;
}
