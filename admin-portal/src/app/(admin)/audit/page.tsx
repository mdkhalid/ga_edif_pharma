import type { Metadata } from 'next';

import { AuditLogScreen } from '@/features/audit/components/audit-log-screen';

export const metadata: Metadata = { title: 'Audit trail' };

export default function AuditPage() {
  return <AuditLogScreen />;
}
