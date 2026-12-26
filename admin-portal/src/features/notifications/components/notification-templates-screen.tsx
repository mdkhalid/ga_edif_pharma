'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardTitle,
  EmptyState,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from '@medichain/ui';
import { ApiError, createNotificationTemplatesApi } from '@medichain/api-client';
import { Capability } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';
import { TemplateForm } from './template-form';

/**
 * Tenant notification templates.
 *
 * Wording here is what customers are told, so the screen is intentionally plain:
 * the body is text, placeholders are simple `{{name}}` substitutions, and every
 * change is written to the audit trail by the API.
 */
export function NotificationTemplatesScreen() {
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { can } = usePermission();
  const canWrite = can(Capability.SETTINGS_WRITE);
  const queryClient = useQueryClient();

  const templates = useQuery({
    queryKey: ['notification-templates'],
    queryFn: () => callAuthed((client) => createNotificationTemplatesApi(client).list()),
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      callAuthed((client) => createNotificationTemplatesApi(client).remove(id)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notification-templates'] }),
    onError: (err) =>
      setActionError(err instanceof Error ? err.message : 'Could not delete the template.'),
  });

  if (templates.isPending) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-full max-w-2xl" />
        </div>
        <Card>
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        </Card>
      </div>
    );
  }

  if (templates.isError || templates.data === undefined) {
    const forbidden = templates.error instanceof ApiError && templates.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Notification templates"
          description="Wording for the channels this tenant sends on."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load notification templates</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the settings:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const rows = templates.data;
  const editing = rows.find((row) => row.id === editingId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification templates"
        description={`${rows.length} template${
          rows.length === 1 ? '' : 's'
        } for the channels this tenant sends on.`}
        actions={
          canWrite && !showCreate && editing === undefined ? (
            <Button size="sm" onClick={() => setShowCreate(true)}>
              New template
            </Button>
          ) : undefined
        }
      />

      {actionError !== null && (
        <Alert variant="danger">
          <AlertTitle>Action failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {canWrite && showCreate && (
        <TemplateForm
          onDone={() => {
            setShowCreate(false);
          }}
        />
      )}

      {canWrite && editing !== undefined && (
        <TemplateForm
          template={editing}
          onDone={() => {
            setEditingId(null);
          }}
        />
      )}

      {rows.length === 0 ? (
        <EmptyState
          icon={
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
              />
            </svg>
          }
          title="No templates yet"
          description="Without a template, messages use the built-in wording in the application."
        />
      ) : (
        <div className="space-y-3">
          <CardTitle>Templates</CardTitle>
          <Table>
            <TableHead>
              <TableRow>
                <TableHeadCell>Name</TableHeadCell>
                <TableHeadCell>Channel</TableHeadCell>
                <TableHeadCell>Body</TableHeadCell>
                <TableHeadCell>Updated</TableHeadCell>
                {canWrite && <TableHeadCell>Actions</TableHeadCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((template) => (
                <TableRow key={template.id}>
                  <TableCell className="font-medium text-slate-900">
                    {template.name}
                    {template.subject !== null && (
                      <span className="mt-0.5 block text-xs font-normal text-slate-500">
                        {template.subject}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-slate-500">{template.channel}</TableCell>
                  <TableCell className="max-w-md truncate text-slate-500">
                    {template.body}
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {new Date(template.updatedAt).toLocaleDateString()}
                  </TableCell>
                  {canWrite && (
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          aria-label={`Edit ${template.name}`}
                          onClick={() => {
                            setEditingId(template.id);
                            setShowCreate(false);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          aria-label={`Delete ${template.name}`}
                          disabled={remove.isPending}
                          onClick={() => {
                            if (window.confirm(`Delete template “${template.name}”?`)) {
                              remove.mutate(template.id);
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
