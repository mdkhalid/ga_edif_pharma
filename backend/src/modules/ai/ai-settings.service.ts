// Phase 5: AI platform settings.
//
// Runtime configuration lives in `platform_setting` (docs/13, §4). Environment
// variables are bootstrap defaults only; an admin change is written here and is
// live within the 30-second cache TTL, with no redeploy and no restart.
//
// Secrets (provider API keys) are AES-256-GCM encrypted before they are stored
// and are only ever decrypted in memory for the provider call. The admin API
// returns a fingerprint, never the key.

import { Inject, Injectable } from '@nestjs/common';

import { ValidationFailedError } from '../../common/exceptions/domain.exception';
import { sha256Hex } from '../../common/utils/crypto.util';
import { EncryptionService } from '../../common/utils/encryption.service';
import { AppConfigService } from '../../config/app-config.service';
import { PRISMA_EXTENDED, type ExtendedPrismaClient } from '../../database/prisma.service';
import { AuditService } from '../audit';

/** The four configurable Phase 5 feature switches. */
export interface AiFeatureFlags {
  readonly prescriptionOcr: boolean;
  readonly semanticSearch: boolean;
  readonly demandForecast: boolean;
  readonly descriptionEnrich: boolean;
}

/** Fully resolved settings for an outbound provider call. */
export interface AiRuntimeSettings {
  readonly enabled: boolean;
  readonly defaultProvider: string;
  readonly defaultModel: string;
  readonly apiKey: string;
  readonly baseUrl?: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly monthlyBudgetUsd: number;
  readonly features: AiFeatureFlags;
}

/** A provider's key state, safe to return to an admin. */
export interface AiProviderKeySummary {
  readonly provider: string;
  readonly isDefault: boolean;
  readonly hasKey: boolean;
  /** First 12 hex characters of a SHA-256 digest of the key, never the key. */
  readonly keyFingerprint: string | null;
  readonly baseUrl: string | null;
}

/** Admin configuration view: runtime settings with the secret removed. */
export interface AiConfigSummary {
  readonly enabled: boolean;
  readonly defaultProvider: string;
  readonly defaultModel: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly monthlyBudgetUsd: number;
  readonly features: AiFeatureFlags;
  readonly providers: readonly AiProviderKeySummary[];
}

export interface UpdateAiConfigInput {
  readonly enabled?: boolean;
  readonly defaultProvider?: string;
  readonly defaultModel?: string;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
  readonly monthlyBudgetUsd?: number;
  readonly features?: Partial<AiFeatureFlags>;
}

export interface SetProviderKeyInput {
  readonly apiKey: string;
  readonly baseUrl?: string;
}

const CATEGORY = 'ai';
const CACHE_TTL_MS = 30_000;
const PROVIDER_KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;

const SETTING_KEYS = {
  enabled: 'ai.enabled',
  defaultProvider: 'ai.defaultProvider',
  defaultModel: 'ai.defaultModel',
  timeoutMs: 'ai.timeoutMs',
  maxRetries: 'ai.maxRetries',
  monthlyBudgetUsd: 'ai.monthlyBudgetUsd',
  providerApiKey: (provider: string): string => `ai.provider.${provider}.apiKey`,
  providerBaseUrl: (provider: string): string => `ai.provider.${provider}.baseUrl`,
} as const;

const FEATURE_SETTING_KEYS: Readonly<Record<keyof AiFeatureFlags, string>> = {
  prescriptionOcr: 'ai.feature.prescription_ocr',
  semanticSearch: 'ai.feature.semantic_search',
  demandForecast: 'ai.feature.demand_forecasting',
  descriptionEnrich: 'ai.feature.description_enrichment',
};

interface SettingRow {
  readonly key: string;
  readonly value: string | null;
  readonly encryptedValue: string | null;
}

@Injectable()
export class AiSettingsService {
  private cache: { readonly value: AiRuntimeSettings; readonly expiresAt: number } | null = null;

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    @Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient,
  ) {}

  /** Runtime settings, cached for 30 seconds so a change is live within that window. */
  async getRuntimeSettings(): Promise<AiRuntimeSettings> {
    const now = Date.now();
    if (this.cache !== null && this.cache.expiresAt > now) {
      return this.cache.value;
    }

    const rows = await this.loadRows();
    const value = this.buildSettings(rows);
    this.cache = { value, expiresAt: now + CACHE_TTL_MS };
    return value;
  }

  /** Admin view. Always reads fresh so a response reflects the write just made. */
  async getAdminConfig(): Promise<AiConfigSummary> {
    const rows = await this.loadRows();
    const settings = this.buildSettings(rows);

    return {
      enabled: settings.enabled,
      defaultProvider: settings.defaultProvider,
      defaultModel: settings.defaultModel,
      timeoutMs: settings.timeoutMs,
      maxRetries: settings.maxRetries,
      monthlyBudgetUsd: settings.monthlyBudgetUsd,
      features: settings.features,
      providers: this.listProviders(rows, settings.defaultProvider),
    };
  }

  /** Write non-secret configuration. Only present fields are changed. */
  async updateConfig(
    tenantId: string,
    patch: UpdateAiConfigInput,
    actorId: string,
  ): Promise<AiConfigSummary> {
    assertOptionalProvider(patch.defaultProvider);
    if (patch.defaultModel !== undefined && patch.defaultModel.trim().length === 0) {
      throw new ValidationFailedError('defaultModel must not be empty.');
    }
    assertRange('timeoutMs', patch.timeoutMs, 1_000, 120_000);
    assertRange('maxRetries', patch.maxRetries, 0, 10);
    assertRange('monthlyBudgetUsd', patch.monthlyBudgetUsd, 0, 1_000_000);

    const writes: Promise<void>[] = [];
    if (patch.enabled !== undefined) {
      writes.push(this.writeSetting(SETTING_KEYS.enabled, String(patch.enabled), 'BOOLEAN', actorId));
    }
    if (patch.defaultProvider !== undefined) {
      writes.push(this.writeSetting(SETTING_KEYS.defaultProvider, patch.defaultProvider, 'STRING', actorId));
    }
    if (patch.defaultModel !== undefined) {
      writes.push(this.writeSetting(SETTING_KEYS.defaultModel, patch.defaultModel.trim(), 'STRING', actorId));
    }
    if (patch.timeoutMs !== undefined) {
      writes.push(this.writeSetting(SETTING_KEYS.timeoutMs, String(patch.timeoutMs), 'NUMBER', actorId));
    }
    if (patch.maxRetries !== undefined) {
      writes.push(this.writeSetting(SETTING_KEYS.maxRetries, String(patch.maxRetries), 'NUMBER', actorId));
    }
    if (patch.monthlyBudgetUsd !== undefined) {
      writes.push(
        this.writeSetting(
          SETTING_KEYS.monthlyBudgetUsd,
          String(patch.monthlyBudgetUsd),
          'NUMBER',
          actorId,
        ),
      );
    }

    if (patch.features !== undefined) {
      for (const flag of Object.keys(FEATURE_SETTING_KEYS) as (keyof AiFeatureFlags)[]) {
        const enabled = patch.features[flag];
        if (enabled === undefined) continue;
        writes.push(
          this.writeSetting(
            FEATURE_SETTING_KEYS[flag],
            String(enabled),
            'BOOLEAN',
            actorId,
          ),
        );
      }
    }

    await Promise.all(writes);
    this.invalidate();
    await this.audit.record({
      tenantId,
      action: 'ai.config.updated',
      entity: 'PlatformSetting',
      actorId,
      // Field names only. Values can include a provider/model choice but never a
      // secret; the audit trail is widely readable and immutable. `entityId` is
      // intentionally omitted: `platform_setting.key` is not a UUID, and
      // `audit_log.entity_id` is. The setting names in metadata identify the rows.
      metadata: {
        changed: Object.keys(patch).sort(),
        settings: changedSettingKeys(patch),
      },
    });
    return this.getAdminConfig();
  }

  /**
   * Set or rotate a provider key (write-only).
   *
   * The key is encrypted before it touches the database. There is deliberately
   * no read-back method: a compromised admin session can replace a key, which
   * is detectable, but cannot exfiltrate one.
   */
  async setProviderKey(
    tenantId: string,
    provider: string,
    input: SetProviderKeyInput,
    actorId: string,
  ): Promise<AiConfigSummary> {
    assertProvider(provider);

    const apiKey = input.apiKey.trim();
    if (apiKey.length === 0) {
      throw new ValidationFailedError('apiKey must not be empty.');
    }
    if (apiKey.length > 4_096) {
      throw new ValidationFailedError('apiKey is too long.');
    }

    const keyName = SETTING_KEYS.providerApiKey(provider);
    const encrypted = this.encryption.encrypt(apiKey, aadFor(keyName));
    await this.writeSetting(keyName, null, 'SECRET', actorId, encrypted);

    if (input.baseUrl !== undefined) {
      const baseUrl = input.baseUrl.trim();
      if (baseUrl.length > 0) {
        assertHttpUrl(baseUrl);
        await this.writeSetting(
          SETTING_KEYS.providerBaseUrl(provider),
          baseUrl,
          'STRING',
          actorId,
        );
      }
    }

    this.invalidate();
    await this.audit.record({
      tenantId,
      action: 'ai.provider.key.set',
      entity: 'PlatformSetting',
      actorId,
      metadata: { provider, settingKey: keyName, fingerprint: sha256Hex(apiKey).slice(0, 12) },
    });
    return this.getAdminConfig();
  }

  /** Remove a provider key. Falls back to the bootstrap key for the default provider. */
  async clearProviderKey(tenantId: string, provider: string, actorId: string): Promise<boolean> {
    assertProvider(provider);
    const keyName = SETTING_KEYS.providerApiKey(provider);
    const result = await this.prisma.platformSetting.deleteMany({
      where: { key: keyName },
    });
    this.invalidate();
    if (result.count > 0) {
      await this.audit.record({
        tenantId,
        action: 'ai.provider.key.cleared',
        entity: 'PlatformSetting',
        actorId,
        metadata: { provider, settingKey: keyName },
      });
    }
    return result.count > 0;
  }

  /** Drop the in-process cache (used by writes, and by tests). */
  invalidate(): void {
    this.cache = null;
  }

  private async loadRows(): Promise<Map<string, SettingRow>> {
    const rows = await this.prisma.platformSetting.findMany({
      where: { category: CATEGORY },
      select: { key: true, value: true, encryptedValue: true },
    });

    return new Map(rows.map((row) => [row.key, row]));
  }

  private buildSettings(rows: Map<string, SettingRow>): AiRuntimeSettings {
    const env = this.appConfig.ai;
    const defaultProvider = readString(rows.get(SETTING_KEYS.defaultProvider), env.defaultProvider);
    const isEnvProvider = defaultProvider === env.defaultProvider;

    const storedKey = this.readSecret(rows, SETTING_KEYS.providerApiKey(defaultProvider));
    const apiKey = storedKey ?? (isEnvProvider ? env.apiKey : '');
    const baseUrl = readString(
      rows.get(SETTING_KEYS.providerBaseUrl(defaultProvider)),
      isEnvProvider ? env.baseUrl : '',
    );

    return {
      enabled: readBoolean(rows.get(SETTING_KEYS.enabled), env.enabled),
      defaultProvider,
      defaultModel: readString(rows.get(SETTING_KEYS.defaultModel), env.defaultModel),
      apiKey,
      baseUrl: baseUrl.length > 0 ? baseUrl : undefined,
      timeoutMs: readNumber(rows.get(SETTING_KEYS.timeoutMs), env.timeoutMs),
      maxRetries: readNumber(rows.get(SETTING_KEYS.maxRetries), env.maxRetries),
      monthlyBudgetUsd: readNumber(
        rows.get(SETTING_KEYS.monthlyBudgetUsd),
        env.monthlyBudgetUsd,
      ),
      features: {
        prescriptionOcr: readBoolean(
          rows.get(FEATURE_SETTING_KEYS.prescriptionOcr),
          env.features.prescriptionOcr,
        ),
        semanticSearch: readBoolean(
          rows.get(FEATURE_SETTING_KEYS.semanticSearch),
          // `FF_RAG_ENABLED` is the deployment-level opt-in; the admin flag is
          // the runtime switch. An explicit row always wins, so an operator can
          // turn semantic search off without changing the environment.
          env.features.semanticSearch || this.appConfig.bootstrapFlags.FF_RAG_ENABLED === true,
        ),
        demandForecast: readBoolean(
          rows.get(FEATURE_SETTING_KEYS.demandForecast),
          env.features.demandForecast,
        ),
        descriptionEnrich: readBoolean(
          rows.get(FEATURE_SETTING_KEYS.descriptionEnrich),
          env.features.descriptionEnrich,
        ),
      },
    };
  }

  private listProviders(
    rows: Map<string, SettingRow>,
    defaultProvider: string,
  ): readonly AiProviderKeySummary[] {
    const env = this.appConfig.ai;
    const providers = new Set<string>([env.defaultProvider, defaultProvider]);

    for (const key of rows.keys()) {
      const match = /^ai\.provider\.([a-z0-9-]+)\.(?:apiKey|baseUrl)$/.exec(key);
      const provider = match?.[1];
      if (provider !== undefined) providers.add(provider);
    }

    return Array.from(providers)
      .sort((a, b) => a.localeCompare(b))
      .map((provider) => {
        const storedKey = this.readSecret(rows, SETTING_KEYS.providerApiKey(provider));
        const envKey = provider === env.defaultProvider ? env.apiKey : '';
        const effectiveKey = storedKey ?? envKey;
        const baseUrl = readString(
          rows.get(SETTING_KEYS.providerBaseUrl(provider)),
          provider === env.defaultProvider ? env.baseUrl : '',
        );

        return {
          provider,
          isDefault: provider === defaultProvider,
          hasKey: effectiveKey.length > 0,
          keyFingerprint: effectiveKey.length > 0 ? sha256Hex(effectiveKey).slice(0, 12) : null,
          baseUrl: baseUrl.length > 0 ? baseUrl : null,
        };
      });
  }

  /**
   * Decrypt a stored secret.
   *
   * A failed decrypt is rethrown rather than treated as "not configured": the
   * documented failure mode is a loud one, because silently falling back to a
   * different key would send requests as the wrong credential.
   */
  private readSecret(rows: Map<string, SettingRow>, key: string): string | null {
    const row = rows.get(key);
    if (row?.encryptedValue === null || row?.encryptedValue === undefined) return null;
    return this.encryption.decrypt(row.encryptedValue, aadFor(key));
  }

  private async writeSetting(
    key: string,
    value: string | null,
    type: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'JSON' | 'SECRET',
    actorId: string,
    encryptedValue: string | null = null,
  ): Promise<void> {
    await this.prisma.platformSetting.upsert({
      where: { key },
      create: {
        key,
        category: CATEGORY,
        type,
        value,
        encryptedValue,
        updatedBy: actorId,
      },
      update: {
        type,
        value,
        encryptedValue,
        updatedBy: actorId,
        version: { increment: 1 },
      },
    });
  }
}

function aadFor(key: string): string {
  // Binding the ciphertext to its setting key stops a value being copied from a
  // low-privilege row into `ai.provider.openai.apiKey` and authenticating there.
  return `platform_setting:${key}`;
}

/** The setting rows a patch would touch, for the audit row. */
function changedSettingKeys(patch: UpdateAiConfigInput): string[] {
  const keys: string[] = [];
  if (patch.enabled !== undefined) keys.push(SETTING_KEYS.enabled);
  if (patch.defaultProvider !== undefined) keys.push(SETTING_KEYS.defaultProvider);
  if (patch.defaultModel !== undefined) keys.push(SETTING_KEYS.defaultModel);
  if (patch.timeoutMs !== undefined) keys.push(SETTING_KEYS.timeoutMs);
  if (patch.maxRetries !== undefined) keys.push(SETTING_KEYS.maxRetries);
  if (patch.monthlyBudgetUsd !== undefined) keys.push(SETTING_KEYS.monthlyBudgetUsd);

  if (patch.features !== undefined) {
    for (const flag of Object.keys(FEATURE_SETTING_KEYS) as (keyof AiFeatureFlags)[]) {
      if (patch.features[flag] !== undefined) keys.push(FEATURE_SETTING_KEYS[flag]);
    }
  }

  return keys.sort();
}

function readString(row: SettingRow | undefined, fallback: string): string {
  return typeof row?.value === 'string' && row.value.length > 0 ? row.value : fallback;
}

function readBoolean(row: SettingRow | undefined, fallback: boolean): boolean {
  if (typeof row?.value !== 'string') return fallback;
  return row.value === 'true';
}

function readNumber(row: SettingRow | undefined, fallback: number): number {
  if (typeof row?.value !== 'string') return fallback;
  const parsed = Number(row.value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function assertProvider(provider: string): void {
  if (!PROVIDER_KEY_PATTERN.test(provider)) {
    throw new ValidationFailedError(
      'provider must be a lowercase key (letters, digits and hyphens, max 40).',
    );
  }
}

function assertOptionalProvider(provider: string | undefined): void {
  if (provider !== undefined) assertProvider(provider);
}

function assertRange(
  field: string,
  value: number | undefined,
  min: number,
  max: number,
): void {
  if (value === undefined) return;
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ValidationFailedError(`${field} must be between ${min} and ${max}.`);
  }
}

function assertHttpUrl(value: string): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new ValidationFailedError('baseUrl is not a valid URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ValidationFailedError('baseUrl must use HTTP or HTTPS.');
  }
}
