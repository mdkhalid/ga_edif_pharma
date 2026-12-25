'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createRolesApi, createUsersApi } from '@medichain/api-client';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  type BadgeVariant,
} from '@medichain/ui';
import {
  Capability,
  type InviteUserRequest,
  type RoleSummary,
  type UserStatus,
  type UserSummary,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { useAuth } from '@/features/auth/use-auth';
import { usePermission } from '@/features/auth/use-permission';

type Tab = 'users' | 'roles';

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  ACTIVE: 'success',
  PENDING_VERIFICATION: 'warning',
  SUSPENDED: 'danger',
  DEACTIVATED: 'neutral',
};

const USER_STATUSES: readonly UserStatus[] = [
  'PENDING_VERIFICATION',
  'ACTIVE',
  'SUSPENDED',
  'DEACTIVATED',
];

/**
 * Chrome for the native `<select>` elements. The design system has no select
 * primitive yet, so the control is styled from the same tokens as `Input`
 * instead of being left to the browser default.
 */
const SELECT_CLASS =
  'block h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

/** The same chrome at table density, for the per-row editors. */
const COMPACT_SELECT_CLASS =
  'h-8 w-36 rounded-[var(--radius-control)] bg-white px-2 text-xs text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

function formatDate(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString();
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'The action failed. Try again.';
}

function RemoveIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/** Mirrors the final table: a header strip, then one block per row. */
function TableSkeleton({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return (
    <Card>
      <div className="space-y-4" aria-hidden="true">
        <div className="flex flex-wrap gap-6">
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={index} className="h-3 w-20" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex flex-wrap items-center gap-6">
            {Array.from({ length: columns }, (_, cell) => (
              <Skeleton key={cell} className="h-4 w-24" />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only" role="status">
        Loading the directory…
      </span>
    </Card>
  );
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
  const canWriteUsers = can(Capability.USER_WRITE);
  const canReactivate = canWriteUsers;
  const canWriteRoles = can(Capability.ROLE_WRITE);

  const [tab, setTab] = useState<Tab>(canReadUsers ? 'users' : 'roles');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | UserStatus>('ALL');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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

  // Role ids, for the invite picker and per-user role assignment. Only fetched
  // when the caller can both read roles and write users; otherwise there is no
  // control that needs them.
  const roleOptions = useQuery({
    queryKey: ['roles', 'options'],
    enabled: canWriteUsers && canReadRoles,
    queryFn: () =>
      callAuthed((client) => createRolesApi(client).list({ pageSize: 100 })),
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

  const invite = useMutation({
    mutationFn: (input: InviteUserRequest) =>
      callAuthed((client) => createUsersApi(client).invite(input)),
    onMutate: () => {
      setBusy('invite');
      setActionError(null);
      setNotice(null);
    },
    onSuccess: () => {
      refresh();
      setNotice('Invitation created. The invitee can claim the account from the sign-in page.');
    },
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const grantUserRole = useMutation({
    mutationFn: (input: { userId: string; roleId: string }) =>
      callAuthed((client) => createUsersApi(client).grantRole(input.userId, input.roleId)),
    onMutate: (input) => {
      setBusy(input.userId);
      setActionError(null);
      setNotice(null);
    },
    onSuccess: refresh,
    onError: (error) => setActionError(errorMessage(error)),
    onSettled: () => setBusy(null),
  });

  const revokeUserRole = useMutation({
    mutationFn: (input: { userId: string; roleId: string }) =>
      callAuthed((client) => createUsersApi(client).revokeRole(input.userId, input.roleId)),
    onMutate: (input) => {
      setBusy(input.userId);
      setActionError(null);
      setNotice(null);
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
      <div className="space-y-6">
        <PageHeader
          title="Users & roles"
          description="Accounts and the role bundles they hold."
        />
        <Alert variant="warning">
          <AlertTitle>No access to the directory</AlertTitle>
          <AlertDescription>
            Your role needs user:read or role:read to view accounts and roles.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & roles"
        description="Accounts and the role bundles they hold. Deactivation revokes every session; capability changes are audited and apply immediately. System roles are read-only here."
      />

      {actionError !== null ? (
        <Alert variant="danger">
          <AlertTitle>Action failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      {notice !== null ? (
        <Alert variant="success">
          <AlertTitle>Done</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      {tab === 'users' && canWriteUsers && canReadRoles && roleOptions.data !== undefined ? (
        <Card>
          <CardHeader>
            <CardTitle>Invite a user</CardTitle>
            <CardDescription>
              Creates a pending account and sends a claim code. Nobody, including you, ever sees
              the invitee&apos;s credential.
            </CardDescription>
          </CardHeader>
          <form
            className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const fullName = String(form.get('fullName') ?? '').trim();
              const email = String(form.get('email') ?? '').trim();
              const phone = String(form.get('phone') ?? '').trim();
              const organisationId = String(form.get('organisationId') ?? '').trim();
              const roleIds = form.getAll('roleIds').map(String).filter((value) => value !== '');

              if (fullName === '') return setActionError('Enter the invitee name.');
              if (email === '' && phone === '') {
                return setActionError('Enter an email address or a phone number.');
              }
              if (roleIds.length === 0) return setActionError('Select at least one role.');

              invite.mutate({
                fullName,
                ...(email === '' ? {} : { email }),
                ...(phone === '' ? {} : { phone }),
                ...(organisationId === '' ? {} : { organisationId }),
                roleIds,
              });
              event.currentTarget.reset();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="invite-name">Full name</Label>
              <Input id="invite-name" name="fullName" required maxLength={200} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email</Label>
              <Input id="invite-email" name="email" type="email" maxLength={320} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-phone">Phone</Label>
              <Input id="invite-phone" name="phone" maxLength={20} placeholder="+919876543210" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-org">Organisation id (optional)</Label>
              <Input id="invite-org" name="organisationId" maxLength={36} placeholder="UUID" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-roles">Roles</Label>
              <select
                id="invite-roles"
                name="roleIds"
                multiple
                required
                className="block h-24 w-full rounded-[var(--radius-control)] bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
              >
                {roleOptions.data.data.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.code}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" loading={busy === 'invite'}>
              Invite
            </Button>
          </form>
        </Card>
      ) : null}

      <Card size="sm">
        <div className="space-y-4">
          {canReadUsers && canReadRoles ? (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={tab === 'users' ? 'primary' : 'secondary'}
                aria-current={tab === 'users' ? 'page' : undefined}
                onClick={() => changeTab('users')}
              >
                Users
              </Button>
              <Button
                size="sm"
                variant={tab === 'roles' ? 'primary' : 'secondary'}
                aria-current={tab === 'roles' ? 'page' : undefined}
                onClick={() => changeTab('roles')}
              >
                Roles
              </Button>
            </div>
          ) : null}

          <form
            className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4"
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
              <Label htmlFor="directory-search">
                {tab === 'users' ? 'Name, email or phone' : 'Code or name'}
              </Label>
              <Input
                id="directory-search"
                name="search"
                maxLength={120}
                defaultValue={search}
                placeholder={tab === 'users' ? 'e.g. Asha' : 'e.g. Pharmacist'}
              />
            </div>
            {tab === 'users' ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="users-status">Status</Label>
                  <select
                    id="users-status"
                    name="status"
                    defaultValue={status}
                    className={SELECT_CLASS}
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
                  <Label htmlFor="users-role">Role code</Label>
                  <Input
                    id="users-role"
                    name="role"
                    maxLength={64}
                    defaultValue={role}
                    placeholder="e.g. PHARMACIST"
                  />
                </div>
              </>
            ) : null}
            <Button type="submit">Filter</Button>
          </form>
        </div>
      </Card>

      {active.isPending ? (
        <TableSkeleton columns={tab === 'users' ? 8 : 5} />
      ) : active.isError || active.data === undefined ? (
        <Alert variant="danger">
          <AlertTitle>Could not load the directory</AlertTitle>
          <AlertDescription>
            {forbidden
              ? `Your role needs the ${tab === 'users' ? 'user:read' : 'role:read'} capability.`
              : 'Check the filters below; signing in again may also fix it.'}
          </AlertDescription>
        </Alert>
      ) : tab === 'users' && users.data !== undefined ? (
        <UsersTable
          rows={users.data.data}
          selfId={currentUser?.id ?? null}
          roleOptions={roleOptions.data?.data ?? []}
          canDeactivate={canDeactivate}
          canReactivate={canReactivate}
          canManageRoles={canWriteUsers && canReadRoles}
          busyId={busy}
          onDeactivate={(id) => deactivate.mutate(id)}
          onReactivate={(id) => reactivate.mutate(id)}
          onGrantRole={(userId, roleId) => grantUserRole.mutate({ userId, roleId })}
          onRevokeRole={(userId, roleId) => revokeUserRole.mutate({ userId, roleId })}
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
        <div className="flex flex-col gap-3 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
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

function UsersTable({
  rows,
  selfId,
  roleOptions,
  canDeactivate,
  canReactivate,
  canManageRoles,
  busyId,
  onDeactivate,
  onReactivate,
  onGrantRole,
  onRevokeRole,
}: {
  rows: readonly UserSummary[];
  selfId: string | null;
  roleOptions: readonly RoleSummary[];
  canDeactivate: boolean;
  canReactivate: boolean;
  canManageRoles: boolean;
  busyId: string | null;
  onDeactivate: (id: string) => void;
  onReactivate: (id: string) => void;
  onGrantRole: (userId: string, roleId: string) => void;
  onRevokeRole: (userId: string, roleId: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="No users match"
        description="Try a broader search or clear the filters."
        icon={
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        }
      />
    );
  }

  return (
    <Table>
      <TableHead>
        <TableRow>
          <TableHeadCell>Name</TableHeadCell>
          <TableHeadCell>Contact</TableHeadCell>
          <TableHeadCell>Status</TableHeadCell>
          <TableHeadCell>Roles</TableHeadCell>
          <TableHeadCell>Organisation</TableHeadCell>
          <TableHeadCell>MFA</TableHeadCell>
          <TableHeadCell>Last login</TableHeadCell>
          <TableHeadCell>Action</TableHeadCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((user) => {
          const settled = user.status === 'DEACTIVATED' || user.status === 'SUSPENDED';
          const canDeactivateRow =
            canDeactivate && user.status !== 'DEACTIVATED' && user.id !== selfId;
          return (
            <TableRow key={user.id}>
              <TableCell className="font-medium text-slate-900">{user.fullName}</TableCell>
              <TableCell className="text-slate-500">
                {user.email ?? user.phone ?? '—'}
                {user.email !== null && user.phone !== null ? (
                  <span className="block text-xs">{user.phone}</span>
                ) : null}
              </TableCell>
              <TableCell>
                <Badge variant={STATUS_VARIANT[user.status] ?? 'neutral'}>
                  {user.status.toLowerCase().replaceAll('_', ' ')}
                </Badge>
              </TableCell>
              <TableCell className="text-slate-700">
                {canManageRoles ? (
                  <UserRolesEditor
                    user={user}
                    roleOptions={roleOptions}
                    editable={user.id !== selfId}
                    busy={busyId === user.id}
                    onGrant={(roleId) => onGrantRole(user.id, roleId)}
                    onRevoke={(roleId) => onRevokeRole(user.id, roleId)}
                  />
                ) : user.roles.length === 0 ? (
                  '—'
                ) : (
                  user.roles.join(', ')
                )}
              </TableCell>
              <TableCell className="font-mono text-xs text-slate-500">
                {user.organisationId === null ? '—' : user.organisationId.slice(0, 8)}
              </TableCell>
              <TableCell>
                <Badge variant={user.mfaEnabled ? 'success' : 'neutral'}>
                  {user.mfaEnabled ? 'On' : 'Off'}
                </Badge>
              </TableCell>
              <TableCell className="whitespace-nowrap text-slate-500">
                {formatDate(user.lastLoginAt)}
              </TableCell>
              <TableCell>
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
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function UserRolesEditor({
  user,
  roleOptions,
  editable,
  busy,
  onGrant,
  onRevoke,
}: {
  user: UserSummary;
  roleOptions: readonly RoleSummary[];
  editable: boolean;
  busy: boolean;
  onGrant: (roleId: string) => void;
  onRevoke: (roleId: string) => void;
}) {
  const [selected, setSelected] = useState('');
  const held = new Set(user.roles);
  const available = roleOptions.filter((option) => !held.has(option.code));

  return (
    <div className="space-y-1.5">
      {user.roles.length === 0 ? (
        <span className="text-slate-400">—</span>
      ) : (
        <div className="flex flex-wrap gap-1">
          {user.roles.map((code) => {
            const role = roleOptions.find((option) => option.code === code);
            return (
              <Badge key={code} variant="neutral" className="font-mono">
                {code}
                {editable && role !== undefined ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-5 w-5 px-0 text-slate-400 hover:text-danger-500"
                    aria-label={`Revoke ${code}`}
                    disabled={busy}
                    onClick={() => onRevoke(role.id)}
                  >
                    <RemoveIcon />
                  </Button>
                ) : null}
              </Badge>
            );
          })}
        </div>
      )}

      {editable && available.length > 0 ? (
        <form
          className="flex gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            if (selected === '') return;
            onGrant(selected);
            setSelected('');
          }}
        >
          <select
            aria-label={`Add role to ${user.fullName}`}
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            className={COMPACT_SELECT_CLASS}
          >
            <option value="">Add role…</option>
            {available.map((option) => (
              <option key={option.id} value={option.id}>
                {option.code}
              </option>
            ))}
          </select>
          <Button size="sm" variant="secondary" type="submit" disabled={busy || selected === ''}>
            Add
          </Button>
        </form>
      ) : null}
    </div>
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
      <EmptyState
        title="No roles match"
        description="Try a broader search or clear the filter."
        icon={
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        }
      />
    );
  }

  return (
    <Table>
      <TableHead>
        <TableRow>
          <TableHeadCell>Role</TableHeadCell>
          <TableHeadCell>Description</TableHeadCell>
          <TableHeadCell>Capabilities</TableHeadCell>
          <TableHeadCell className="text-right">Users</TableHeadCell>
          <TableHeadCell>Type</TableHeadCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((role) => (
          <TableRow key={role.id}>
            <TableCell>
              <span className="font-medium text-slate-900">{role.name}</span>
              <span className="block font-mono text-xs text-slate-500">{role.code}</span>
            </TableCell>
            <TableCell className="text-slate-500">{role.description ?? '—'}</TableCell>
            <TableCell>
              <RoleCapabilities
                role={role}
                editable={canWrite && !role.isSystem}
                busy={busyId === role.id}
                onGrant={onGrant}
                onRevoke={onRevoke}
              />
            </TableCell>
            <TableCell className="text-right tabular-nums text-slate-700">
              {role.userCount}
            </TableCell>
            <TableCell>
              <Badge variant={role.isSystem ? 'neutral' : 'brand'}>
                {role.isSystem ? 'System' : 'Custom'}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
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
            <Badge key={capability} variant="neutral" className="font-mono">
              {capability}
              {editable ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-5 w-5 px-0 text-slate-400 hover:text-danger-500"
                  aria-label={`Revoke ${capability}`}
                  disabled={busy}
                  onClick={() => onRevoke(role.id, capability)}
                >
                  <RemoveIcon />
                </Button>
              ) : null}
            </Badge>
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
          <Input
            aria-label={`Add capability to ${role.code}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={64}
            placeholder="e.g. report:read"
            className="h-8 w-40 px-2 font-mono text-xs"
          />
          <Button size="sm" variant="secondary" type="submit" disabled={busy}>
            Add
          </Button>
        </form>
      ) : null}
    </div>
  );
}
