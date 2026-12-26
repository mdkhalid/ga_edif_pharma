'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  EmptyState,
  PageHeader,
  Skeleton,
  StatTile,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from '@medichain/ui';
import { ApiError, createOrdersApi } from '@medichain/api-client';
import type { OrderStatus } from '@medichain/shared-types';
import { Capability, ORDER_TRANSITIONS } from '@medichain/shared-types';
import Link from 'next/link';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';
import { OrderStatusBadge } from './order-status-badge';

/** The five fulfilment actions the orders client exposes. */
type OrderAction = 'confirm' | 'process' | 'dispatch' | 'deliver' | 'cancel';

/** The state-machine target each action moves an order to. */
const TARGET_ACTION: Readonly<Partial<Record<OrderStatus, OrderAction>>> = {
  CONFIRMED: 'confirm',
  PROCESSING: 'process',
  DISPATCHED: 'dispatch',
  DELIVERED: 'deliver',
  CANCELLED: 'cancel',
};

const ACTION_LABEL: Record<OrderAction, string> = {
  confirm: 'Confirm',
  process: 'Process',
  dispatch: 'Dispatch',
  deliver: 'Deliver',
  cancel: 'Cancel',
};

/** Which capability guards each action — the API enforces the same set. */
const ACTION_CAPABILITY: Record<OrderAction, Capability> = {
  confirm: Capability.ORDER_APPROVE,
  process: Capability.ORDER_APPROVE,
  dispatch: Capability.ORDER_APPROVE,
  deliver: Capability.ORDER_APPROVE,
  cancel: Capability.ORDER_CANCEL,
};

const STATUS_LABELS: Record<string, string> = {
  PLACED: 'Placed',
  PENDING_APPROVAL: 'Pending approval',
  CONFIRMED: 'Confirmed',
  CREDIT_HOLD: 'Credit hold',
  PROCESSING: 'Processing',
  PARTIALLY_DISPATCHED: 'Partially dispatched',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
  DELIVERY_FAILED: 'Delivery failed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
  RETURN_REQUESTED: 'Return requested',
  RETURNED: 'Returned',
};

const DESCRIPTION = 'Every order in the tenant, with manual fulfilment.';

/** Placeholder rows, so the loading state is the same shape as the loaded one. */
const SKELETON_ROWS = ['a', 'b', 'c', 'd', 'e'] as const;

/**
 * The tenant order list with manual fulfilment transitions.
 *
 * Lists every order in the tenant and offers the transitions the state machine
 * allows from each order's current status. The available actions are derived from
 * `ORDER_TRANSITIONS` and the client's five transition methods — a target with no
 * client method (e.g. `PENDING_APPROVAL`) simply shows no button. Each action is
 * capability-gated; the backend still enforces it.
 */
export function OrdersScreen() {
  const queryClient = useQueryClient();
  const { can } = usePermission();

  const orders = useQuery({
    queryKey: ['orders', 'tenant'],
    queryFn: () => callAuthed((client) => createOrdersApi(client).list({ pageSize: 100 })),
  });

  const transition = useMutation({
    mutationFn: ({ id, action }: { id: string; action: OrderAction }) =>
      callAuthed((client) => {
        const api = createOrdersApi(client);
        const run: Record<OrderAction, () => Promise<unknown>> = {
          confirm: () => api.confirm(id),
          process: () => api.process(id),
          dispatch: () => api.dispatch(id),
          deliver: () => api.deliver(id),
          cancel: () => api.cancel(id),
        };
        return run[action]();
      }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['orders', 'tenant'] });
    },
  });

  if (orders.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title="Orders" description={DESCRIPTION} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          {SKELETON_ROWS.map((row) => (
            <Skeleton key={row} className="h-14 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (orders.isError || orders.data === undefined) {
    const forbidden = orders.error instanceof ApiError && orders.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader title="Orders" description={DESCRIPTION} />
        <Alert variant="danger">
          <AlertTitle>Could not load orders</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the order:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const rows = orders.data.data;
  const { total, page, totalPages } = orders.data.meta;

  return (
    <div className="space-y-6">
      <PageHeader title="Orders" description={DESCRIPTION} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile
          label="Orders"
          value={total}
          hint="in this tenant"
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z"
              />
            </svg>
          }
        />
        <StatTile
          label="Shown here"
          value={rows.length}
          hint={`Page ${page} of ${totalPages}`}
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
              />
            </svg>
          }
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Orders placed from the website or mobile app appear here."
          icon={
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z"
              />
            </svg>
          }
        />
      ) : (
        <Table aria-label="Orders">
          <TableHead>
            <TableRow>
              <TableHeadCell>Order</TableHeadCell>
              <TableHeadCell>Date</TableHeadCell>
              <TableHeadCell>Status</TableHeadCell>
              <TableHeadCell>Total</TableHeadCell>
              <TableHeadCell>Actions</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((order) => {
              const actions = (ORDER_TRANSITIONS[order.status] ?? [])
                .map((target) => TARGET_ACTION[target])
                .filter((action): action is OrderAction => action !== undefined)
                .filter((action) => can(ACTION_CAPABILITY[action]));

              return (
                <TableRow key={order.id}>
                  <TableCell className="font-mono text-slate-900">
                    #{order.id.slice(0, 8)}
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge
                      status={order.status}
                      label={STATUS_LABELS[order.status] ?? order.status}
                    />
                  </TableCell>
                  <TableCell className="font-medium text-slate-900">
                    ₹{order.total.toString()}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/orders/${order.id}`}
                        className="text-sm font-medium text-brand-700 underline-offset-2 hover:underline"
                      >
                        Details
                      </Link>
                      {actions.length === 0 ? (
                        <span className="text-xs text-slate-500">No actions</span>
                      ) : (
                        actions.map((action) => (
                          <Button
                            key={action}
                            size="sm"
                            variant={action === 'cancel' ? 'danger' : 'primary'}
                            loading={transition.isPending}
                            aria-label={`${ACTION_LABEL[action]} order #${order.id.slice(0, 8)}`}
                            onClick={() => transition.mutate({ id: order.id, action })}
                          >
                            {ACTION_LABEL[action]}
                          </Button>
                        ))
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
