import type { Metadata } from 'next';

import { AiSettingsScreen } from '@/features/settings/components/ai-settings-screen';

export const metadata: Metadata = { title: 'Settings' };

export default function SettingsPage() {
  return <AiSettingsScreen />;
}
