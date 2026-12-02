'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createRolesApi, createUsersApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import {
  Capability,
  type RoleSummary,
  type UserStatus,
  type UserSummary,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { useAuth } from '@/features/auth/use-auth';
import { usePermission } from '@/features/auth/use-permission';

type Tab = 'users' | 'roles';

const STATUS_TONE: Record<string, string> = {
  ACTIVE: 'bg-green-50 text-green-700 ring-green-600/20',
  PENDING_VERIFICATION: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  SUSPENDED: 'bg-red-50 text-red-700 ring-red-600/20',
  DEACTIVATED: 'bg-slate-100 text-slate-600 ring-slate-400/20',
};

const USER_STATUSES: readonly UserStatus[] = [
  'PENDING_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'DEACTIVATED',
];

function formatDate(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString();
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The action failed. Try again.';
}

/**
 * Users and roles directory, with a narrow write surface (B2).
 *
 * The reads are the original viewer. The writes are: deactivate/reactivate an
 * account (the server revokes sessions on deactivation) and grant/revoke a
 * capability on a tenant-defined role (system roles are refused server-side).
 * There is no invite, delete or role-assignment control here.
 *
 * Every button is only a convenience: the API re-checks the capability on every
 * request, and hidden controls are not access control.
 */
export function UsersRolesScreen() {
  const { can } = usePermission();
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const canReadUsers = can(Capability.USER_READ);
  const canReadRoles = can(Capability.ROLE_READ);
  const canDeactivate = can(Capability.USER_DEACTIVATE);
  const canReactivate = can(Capability.USER_WRITE);
  const canWriteRoles = can(Capability.ROLE_WRITE);

  const [tab, setTab] = useState<Tab>(canReadUsers ? 'users' : 'roles');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | UserStatus>('ALL');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const users = useQuery({
    queryKey: ['users', 'list', search, status, role, page],
    enabled: tab === 'users' && canReadUsers,
    queryFn: () =>
      callAuthed((client) =>
        createUsersApi(client).list({
          search: search.trim() === '' ? undefined : search.trim(),
          status: status === 'ALL' ? undefined : status,
          role: role.trim() === '' ? undefined : role.trim(),
          page,
          pageSize: 25,
        }),
      ),
  });

  const roles = useQuery({
    queryKey: ['roles', 'list', search, page],
    enabled: tab === 'roles' && canReadRoles,
    queryFn: () =>
      callAuthed((client) =>
        createRolesApi(client).list({
          search: search.trim() === '' ? undefined : search.trim(),
          page,
          pageSize: 25,
        }),
      ),
  });

  function refresh(): void {
    void queryClient.invalidateQueries({ queryKey: ['users'] });
    void queryClient.invalidateQueries({ queryKey: ['roles'] });
  }

  const deactivate = useMutation({
    mutationFn: (id: string) => callAuthed((client) => createUsersApi(client).deactivate(id)),
    onMutate: (id) => {
      setBusy(id);
      setActionError(null);
    },
    onSuccess: refresh,
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const reactivate = useMutation({
    mutationFn: (id: string) => callAuthed((client) => createUsersApi(client).reactivate(id)),
    onMutate: (id) => {
      setBusy(id);
      setActionError(null);
    },
    onSuccess: refresh,
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const grant = useMutation({
    mutationFn: (input: { roleId: string; capability: string }) =>
      callAuthed((client) =>
        createRolesApi(client).grantCapability(input.roleId, input.capability as Capability),
      ),
    onMutate: (input) => {
      setBusy(input.roleId);
      setActionError(null);
    },
    onSuccess: refresh,
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const revoke = useMutation({
    mutationFn: (input: { roleId: string; capability: string }) =>
      callAuthed((client) =>
        createRolesApi(client).revokeCapability(input.roleId, input.capability as Capability),
      ),
    onMutate: (input) => {
      setBusy(input.roleId);
      setActionError(null);
    },
    onSuccess: refresh,
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const active = tab === 'users' ? users : roles;
  const forbidden = active.error instanceof ApiError && active.error.isForbidden;

  function changeTab(next: Tab) {
    setTab(next);
    setSearch('');
    setStatus('ALL');
    setRole('');
    setPage(1);
    setActionError(null);
  }

  // A direct URL is reachable even when the nav hides this screen. With neither
  // capability both queries stay disabled (and therefore "pending" forever), so
  // say so plainly instead of rendering an endless skeleton. The API is still
  // the authority: it would 403 either way.
  if (!canReadUsers && !canReadRoles) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No access to the directory</CardTitle>
          <CardDescription>
            Your role needs user:read or role:read to view accounts and roles.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Users &amp; roles</h1>
        <p className="mt-1 text-sm text-slate-500">
          Accounts and the role bundles they hold. Deactivation revokes every session; capability
          changes are audited and apply immediately. System roles are read-only here.
        </p>
      </div>

      {actionError !== null ? (
        <Card>
          <CardHeader>
            <CardTitle>Action failed</CardTitle>
            <CardDescription>{actionError}</CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {canReadUsers && canReadRoles ? (
        <div className="flex gap-1 border-b border-slate-200">
          <TabButton active={tab === 'users'} onClick={() => changeTab('users')} label="Users" />
          <TabButton active={tab === 'roles'} onClick={() => changeTab('roles')} label="Roles" />
        </div>
      ) : null}

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setSearch(String(form.get('search') ?? '').trim());
          if (tab === 'users') setStatus(String(form.get('status') ?? 'ALL') as typeof status);
          if (tab === 'users') setRole(String(form.get('role') ?? '').trim());
          setPage(1);
        }}
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700" htmlFor="directory-search">
            {tab === 'users' ? 'Name, email or phone' : 'Code or name'}
          </label>
          <input
            id="directory-search"
            name="search"
            maxLength={120}
            defaultValue={search}
            placeholder={tab === 'users' ? 'e.g. Asha' : 'e.g. Pharmacist'}
            className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
          />
        </div>
        {tab === 'users' ? (
          <>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700" htmlFor="users-status">
                Status
              </label>
              <select
                id="users-status"
                name="status"
                defaultValue={status}
                className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ALL">All</option>
                {USER_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {value.toLowerCase().replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700" htmlFor="users-role">
                Role code
              </label>
              <input
                id="users-role"
                name="role"
                maxLength={64}
                defaultValue={role}
                placeholder="e.g. PHARMACIST"
                className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
          </>
        ) : null}
        <Button size="sm" type="submit">
          Filter
        </Button>
      </form>

      {active.isPending ? (
        <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />
      ) : active.isError || active.data === undefined ? (
        <Card>
          <CardHeader>
            <CardTitle>Could not load the directory</CardTitle>
            <CardDescription>
              {forbidden
                ? `Your role needs the ${tab === 'users' ? 'user:read' : 'role:read'} capability.`
                : 'Check the filters below; signing in again may also fix it.'}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : tab === 'users' && users.data !== undefined ? (
        <UsersTable
          rows={users.data.data}
          selfId={currentUser?.id ?? null}
          canDeactivate={canDeactivate}
          canReactivate={canReactivate}
          busyId={busy}
          onDeactivate={(id) => deactivate.mutate(id)}
          onReactivate={(id) => reactivate.mutate(id)}
        />
      ) : roles.data !== undefined ? (
        <RolesTable
          rows={roles.data.data}
          canWrite={canWriteRoles}
          busyId={busy}
          onGrant={(roleId, capability) => grant.mutate({ roleId, capability })}
          onRevoke={(roleId, capability) => revoke.mutate({ roleId, capability })}
        />
      ) : null}

      {active.data !== undefined ? (
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>
            {active.data.meta.total} {tab} · page {active.data.meta.page} of{' '}
            {active.data.meta.totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={!active.data.meta.hasPrev}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!active.data.meta.hasNext}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`px-4 py-2 text-sm font-medium ${
        active
          ? 'border-b-2 border-brand-600 text-brand-700'
          : 'text-slate-500 hover:text-slate-800'
      }`}
    >
      {label}
    </button>
  );
}

function UsersTable({
  rows,
  selfId,
  canDeactivate,
  canReactivate,
  busyId,
  onDeactivate,
  onReactivate,
}: {
  rows: readonly UserSummary[];
  selfId: string | null;
  canDeactivate: boolean;
  canReactivate: boolean;
  busyId: string | null;
  onDeactivate: (id: string) => void;
  onReactivate: (id: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No users match</CardTitle>
          <CardDescription>Try a broader search or clear the filters.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full rounded border border-slate-200 text-sm">
          <thead>
            <tr className="bg-slate-50 text-left">
              <th className="p-3">Name</th>
              <th className="p-3">Contact</th>
              <th className="p-3">Status</th>
              <th className="p-3">Roles</th>
              <th className="p-3">Organisation</th>
              <th className="p-3">MFA</th>
              <th className="p-3">Last login</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((user) => {
              const settled = user.status === 'DEACTIVATED' || user.status === 'SUSPENDED';
              const canDeactivateRow =
                canDeactivate && user.status !== 'DEACTIVATED' && user.id !== selfId;
              return (
                <tr key={user.id} className="border-t border-slate-200">
                  <td className="p-3 font-medium text-slate-900">{user.fullName}</td>
                  <td className="p-3 text-slate-500">
                    {user.email ?? user.phone ?? '—'}
                    {user.email !== null && user.phone !== null ? (
                      <span className="block text-xs">{user.phone}</span>
                    ) : null}
                  </td>
                  <td className="p-3">
                    <span
                      className={`rounded-full px-2 py-1 text-xs ring-1 ${
                        STATUS_TONE[user.status] ?? 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {user.status.toLowerCase().replaceAll('_', ' ')}
                    </span>
                  </td>
                  <td className="p-3 text-slate-700">
                    {user.roles.length === 0 ? '—' : user.roles.join(', ')}
                  </td>
                  <td className="p-3 font-mono text-xs text-slate-500">
                    {user.organisationId === null ? '—' : user.organisationId.slice(0, 8)}
                  </td>
                  <td className="p-3 text-slate-500">{user.mfaEnabled ? 'On' : 'Off'}</td>
                  <td className="p-3 text-slate-500">{formatDate(user.lastLoginAt)}</td>
                  <td className="p-3">
                    {settled && canReactivate ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === user.id}
                        onClick={() => onReactivate(user.id)}
                      >
                        Reactivate
                      </Button>
                    ) : canDeactivateRow ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === user.id}
                        onClick={() => onDeactivate(user.id)}
                      >
                        Deactivate
                      </Button>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function RolesTable({
  rows,
  canWrite,
  busyId,
  onGrant,
  onRevoke,
}: {
  rows: readonly RoleSummary[];
  canWrite: boolean;
  busyId: string | null;
  onGrant: (roleId: string, capability: string) => void;
  onRevoke: (roleId: string, capability: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No roles match</CardTitle>
          <CardDescription>Try a broader search or clear the filter.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full rounded border border-slate-200 text-sm">
          <thead>
            <tr className="bg-slate-50 text-left">
              <th className="p-3">Role</th>
              <th className="p-3">Description</th>
              <th className="p-3">Capabilities</th>
              <th className="p-3">Users</th>
              <th className="p-3">Type</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((role) => (
              <tr key={role.id} className="border-t border-slate-200">
                <td className="p-3">
                  <span className="font-medium text-slate-900">{role.name}</span>
                  <span className="block font-mono text-xs text-slate-500">{role.code}</span>
                </td>
                <td className="p-3 text-slate-500">{role.description ?? '—'}</td>
                <td className="p-3">
                  <RoleCapabilities
                    role={role}
                    editable={canWrite && !role.isSystem}
                    busy={busyId === role.id}
                    onGrant={onGrant}
                    onRevoke={onRevoke}
                  />
                </td>
                <td className="p-3 text-slate-700">{role.userCount}</td>
                <td className="p-3 text-slate-500">{role.isSystem ? 'System' : 'Custom'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function RoleCapabilities({
  role,
  editable,
  busy,
  onGrant,
  onRevoke,
}: {
  role: RoleSummary;
  editable: boolean;
  busy: boolean;
  onGrant: (roleId: string, capability: string) => void;
  onRevoke: (roleId: string, capability: string) => void;
}) {
  const [draft, setDraft] = useState('');

  return (
    <div className="space-y-2">
      {role.capabilities.length === 0 ? (
        <span className="text-slate-400">—</span>
      ) : (
        <div className="flex flex-wrap gap-1">
          {role.capabilities.map((capability) => (
            <span
              key={capability}
              className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
            >
              {capability}
              {editable ? (
                <button
                  type="button"
                  aria-label={`Revoke ${capability}`}
                  disabled={busy}
                  onClick={() => onRevoke(role.id, capability)}
                  className="ml-1 text-slate-400 hover:text-red-600 disabled:opacity-40"
                >
                  ×
                </button>
              ) : null}
            </span>
          ))}
        </div>
      )}

      {editable ? (
        <form
          className="flex gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const capability = draft.trim();
            if (capability === '') return;
            onGrant(role.id, capability);
            setDraft('');
          }}
        >
          <input
            aria-label={`Add capability to ${role.code}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={64}
            placeholder="e.g. report:read"
            className="h-8 w-40 rounded-[var(--radius-control)] border border-slate-300 bg-white px-2 font-mono text-xs"
          />
          <Button size="sm" variant="secondary" type="submit" disabled={busy}>
            Add
          </Button>
        </form>
      ) : null}
    </div>
  );
}
