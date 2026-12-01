import type { Metadata } from 'next';

import { UsersRolesScreen } from '@/features/users-roles/components/users-roles-screen';

export const metadata: Metadata = { title: 'Users & roles' };

export default function UsersPage() {
  return <UsersRolesScreen />;
}
