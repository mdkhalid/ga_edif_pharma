import type { Metadata } from 'next';

import { PricingSimulatorScreen } from '@/features/pricing/components/pricing-simulator-screen';

export const metadata: Metadata = { title: 'Pricing simulator' };

export default function PricingPage() {
  return <PricingSimulatorScreen />;
}
