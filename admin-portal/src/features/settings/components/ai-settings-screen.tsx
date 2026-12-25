'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createAdminAiApi } from '@medichain/api-client';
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
} from '@medichain/ui';
import {
  Capability,
  type AiConfigSummary,
  type AiFeatureFlags,
  type AiProviderStatusSummary,
  type AiUsageSummary,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';

const FEATURE_LABELS: ReadonlyArray<readonly [keyof AiFeatureFlags, string, string]> = [
  ['prescriptionOcr', 'Prescription OCR', 'Read a prescription image into review-only fields.'],
  ['semanticSearch', 'Semantic search', 'Embedding-based catalogue search.'],
  ['demandForecast', 'Demand forecasting', 'Predict stock demand from order history.'],
  ['descriptionEnrich', 'Description enrichment', 'Draft product copy for catalogue review.'],
];

/**
 * Admin AI configuration.
 *
 * Everything on this screen is live configuration: the backend reads
 * `platform_setting` behind a 30-second cache, so a provider switch, key
 * rotation or feature flag takes effect without a redeploy or restart. Provider
 * keys are write-only — the API returns a fingerprint, and there is deliberately
 * no control here that could read one back.
 */
export function AiSettingsScreen() {
  const { can } = usePermission();
  const canWrite = can(Capability.SETTINGS_WRITE);

  const config = useQuery({
    queryKey: ['admin-ai', 'config'],
    queryFn: () => callAuthed((client) => createAdminAiApi(client).getConfig()),
  });

  const providers = useQuery({
    queryKey: ['admin-ai', 'providers'],
    queryFn: () => callAuthed((client) => createAdminAiApi(client).listProviders()),
  });

  const usage = useQuery({
    queryKey: ['admin-ai', 'usage'],
    queryFn: () => callAuthed((client) => createAdminAiApi(client).getUsage()),
  });

  if (config.isPending) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-full max-w-2xl" />
        </div>
        <Card>
          <div className="space-y-4">
            <Skeleton className="h-5 w-48" />
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-16 w-full" />
              ))}
            </div>
            <Skeleton className="h-24 w-full" />
          </div>
        </Card>
        <Card>
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            {Array.from({ length: 2 }, (_, index) => (
              <Skeleton key={index} className="h-24 w-full" />
            ))}
          </div>
        </Card>
        <Card>
          <div className="space-y-3">
            <Skeleton className="h-5 w-48" />
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        </Card>
      </div>
    );
  }

  if (config.isError || config.data === undefined) {
    const forbidden = config.error instanceof ApiError && config.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="AI configuration"
          description="Provider, model, budget and feature switches. Changes apply within 30 seconds and are recorded in the audit trail."
        />
        <Alert variant="danger">
          <AlertTitle>Could not load AI configuration</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the settings:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI configuration"
        description="Provider, model, budget and feature switches. Changes apply within 30 seconds and are recorded in the audit trail."
      />

      <ConfigForm config={config.data} canWrite={canWrite} />

      <ProviderKeys
        providers={providers.data ?? []}
        canWrite={canWrite}
        loading={providers.isPending}
      />

      <UsagePanel usage={usage.data} loading={usage.isPending} />
    </div>
  );
}

function ConfigForm({ config, canWrite }: { config: AiConfigSummary; canWrite: boolean }) {
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(config.enabled);
  const [defaultProvider, setDefaultProvider] = useState(config.defaultProvider);
  const [defaultModel, setDefaultModel] = useState(config.defaultModel);
  const [timeoutMs, setTimeoutMs] = useState(String(config.timeoutMs));
  const [maxRetries, setMaxRetries] = useState(String(config.maxRetries));
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(String(config.monthlyBudgetUsd));
  const [features, setFeatures] = useState<AiFeatureFlags>(config.features);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      callAuthed((client) =>
        createAdminAiApi(client).updateConfig({
          enabled,
          defaultProvider: defaultProvider.trim(),
          defaultModel: defaultModel.trim(),
          timeoutMs: Number(timeoutMs),
          maxRetries: Number(maxRetries),
          monthlyBudgetUsd: Number(monthlyBudgetUsd),
          features,
        }),
      ),
    onSuccess: () => {
      setError(null);
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['admin-ai'] });
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : 'Could not save the AI configuration.'),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Runtime configuration</CardTitle>
        <CardDescription>
          The environment supplies bootstrap defaults; a value saved here overrides it.
        </CardDescription>
      </CardHeader>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setSaved(false);
          if (defaultProvider.trim() === '' || defaultModel.trim() === '') {
            setError('Provider and model are required.');
            return;
          }
          save.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ai-provider">Default provider</Label>
            <Input
              id="ai-provider"
              value={defaultProvider}
              disabled={!canWrite}
              onChange={(event) => setDefaultProvider(event.target.value)}
              placeholder="openai"
            />
            <p className="text-xs text-slate-500">
              OpenAI-compatible: openai, azure-openai, custom, groq, ollama.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-model">Model</Label>
            <Input
              id="ai-model"
              value={defaultModel}
              disabled={!canWrite}
              onChange={(event) => setDefaultModel(event.target.value)}
              placeholder="gpt-4o-mini"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-timeout">Timeout (ms)</Label>
            <Input
              id="ai-timeout"
              type="number"
              min={1000}
              max={120000}
              value={timeoutMs}
              disabled={!canWrite}
              onChange={(event) => setTimeoutMs(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-retries">Retries</Label>
            <Input
              id="ai-retries"
              type="number"
              min={0}
              max={10}
              value={maxRetries}
              disabled={!canWrite}
              onChange={(event) => setMaxRetries(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-budget">Monthly budget (USD)</Label>
            <Input
              id="ai-budget"
              type="number"
              min={0}
              step="0.01"
              value={monthlyBudgetUsd}
              disabled={!canWrite}
              onChange={(event) => setMonthlyBudgetUsd(event.target.value)}
            />
            <p className="text-xs text-slate-500">
              0 disables the cap. Calls fail closed once the cap is reached.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-enabled">AI enabled</Label>
            <label className="flex h-10 items-center gap-2 text-sm text-slate-700" htmlFor="ai-enabled">
              <input
                id="ai-enabled"
                type="checkbox"
                className="size-4 accent-brand-700"
                checked={enabled}
                disabled={!canWrite}
                onChange={(event) => setEnabled(event.target.checked)}
              />
              Allow AI features to call the provider
            </label>
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">Features</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {FEATURE_LABELS.map(([key, label, description]) => (
              <label
                key={key}
                className="flex items-start gap-2 rounded-[var(--radius-control)] border border-slate-200 p-3 text-sm"
                htmlFor={`ai-feature-${key}`}
              >
                <input
                  id={`ai-feature-${key}`}
                  type="checkbox"
                  className="mt-0.5 size-4 accent-brand-700"
                  checked={features[key]}
                  disabled={!canWrite}
                  onChange={(event) =>
                    setFeatures((current) => ({ ...current, [key]: event.target.checked }))
                  }
                />
                <span>
                  <span className="block font-medium text-slate-900">{label}</span>
                  <span className="block text-xs text-slate-500">{description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {error !== null && (
          <Alert variant="danger">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {saved && (
          <Alert variant="success">
            <AlertDescription>Saved. It is live within 30 seconds.</AlertDescription>
          </Alert>
        )}

        {canWrite && (
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save configuration'}
          </Button>
        )}
      </form>
    </Card>
  );
}

function ProviderKeys({
  providers,
  canWrite,
  loading,
}: {
  providers: readonly AiProviderStatusSummary[];
  canWrite: boolean;
  loading: boolean;
}) {
  if (loading) {
    return (
      <Card>
        <div className="space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full max-w-xl" />
          {Array.from({ length: 2 }, (_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Provider keys</CardTitle>
        <CardDescription>
          Keys are encrypted at rest and never returned. Rotating one takes effect on the next call.
        </CardDescription>
      </CardHeader>

      <div className="space-y-3">
        {providers.length === 0 ? (
          <EmptyState
            title="No providers configured"
            description="Add a provider key to let AI features call it."
          />
        ) : (
          providers.map((provider) => (
            <ProviderKeyRow key={provider.provider} provider={provider} canWrite={canWrite} />
          ))
        )}
      </div>
    </Card>
  );
}

function ProviderKeyRow({
  provider,
  canWrite,
}: {
  provider: AiProviderStatusSummary;
  canWrite: boolean;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl ?? '');
  const [error, setError] = useState<string | null>(null);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin-ai'] });

  const setKey = useMutation({
    mutationFn: () =>
      callAuthed((client) =>
        createAdminAiApi(client).setKey(provider.provider, {
          apiKey: apiKey.trim(),
          ...(baseUrl.trim() === '' ? {} : { baseUrl: baseUrl.trim() }),
        }),
      ),
    onSuccess: () => {
      setEditing(false);
      setApiKey('');
      setError(null);
      refresh();
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : 'Could not save the key.'),
  });

  const clearKey = useMutation({
    mutationFn: () =>
      callAuthed((client) => createAdminAiApi(client).clearKey(provider.provider)),
    onSuccess: () => {
      setError(null);
      refresh();
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : 'Could not remove the key.'),
  });

  return (
    <Card variant="outlined" size="sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
            {provider.provider}
            {provider.isDefault && <Badge variant="brand">default</Badge>}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {provider.hasKey
              ? `key fingerprint ${provider.keyFingerprint ?? '—'}`
              : 'no key configured'}
            {provider.model !== null ? ` · ${provider.model}` : ''}
            {provider.registered
              ? ` · ${provider.capabilities.join(', ') || 'no capabilities'}`
              : ' · no adapter'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {provider.callsThisSession} call{provider.callsThisSession === 1 ? '' : 's'} this
            process · {provider.spendThisSession.toFixed(2)} paisa
          </p>
        </div>

        {canWrite && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing((v) => !v)}>
              {editing ? 'Cancel' : provider.hasKey ? 'Rotate key' : 'Set key'}
            </Button>
            {provider.hasKey && (
              <Button
                size="sm"
                variant="danger"
                loading={clearKey.isPending}
                onClick={() => {
                  if (window.confirm(`Remove the stored key for ${provider.provider}?`)) {
                    clearKey.mutate();
                  }
                }}
              >
                Remove
              </Button>
            )}
          </div>
        )}
      </div>

      {error !== null && (
        <Alert variant="danger" className="mt-2">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {canWrite && editing && (
        <form
          className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (apiKey.trim() === '') {
              setError('Enter a key to store.');
              return;
            }
            setError(null);
            setKey.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor={`key-${provider.provider}`}>API key (write-only)</Label>
            <Input
              id={`key-${provider.provider}`}
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`url-${provider.provider}`}>Base URL (optional)</Label>
            <Input
              id={`url-${provider.provider}`}
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder="https://api.openai.com/v1"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" disabled={setKey.isPending}>
              {setKey.isPending ? 'Saving…' : 'Store key'}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function UsagePanel({
  usage,
  loading,
}: {
  usage: AiUsageSummary | undefined;
  loading: boolean;
}) {
  if (loading) {
    return (
      <Card>
        <div className="space-y-3">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-full max-w-xl" />
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      </Card>
    );
  }
  if (usage === undefined) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Usage this process</CardTitle>
        <CardDescription>
          Token, cost and latency counters reset on restart and are not shared between replicas.
        </CardDescription>
      </CardHeader>

      {usage.byFeature.length === 0 ? (
        <EmptyState
          title="No AI calls yet"
          description="No AI calls since this process started."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>Feature</TableHeadCell>
              <TableHeadCell className="text-right">Calls</TableHeadCell>
              <TableHeadCell className="text-right">Failures</TableHeadCell>
              <TableHeadCell className="text-right">Tokens</TableHeadCell>
              <TableHeadCell className="text-right">Cost (paisa)</TableHeadCell>
              <TableHeadCell className="text-right">Avg latency</TableHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {usage.byFeature.map((row) => (
              <TableRow key={row.feature}>
                <TableCell>{row.feature}</TableCell>
                <TableCell className="text-right tabular-nums">{row.calls}</TableCell>
                <TableCell className="text-right tabular-nums">{row.failures}</TableCell>
                <TableCell className="text-right tabular-nums">{row.tokensUsed}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.tokensCost.toFixed(2)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.averageLatencyMs} ms
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
