import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AiConfigSummary,
  type AiProviderStatusSummary,
  type AiUsageSummary,
  type AuthenticatedPrincipal,
} from '@medichain/shared-types';

import { CurrentTenant, CurrentUser, RequireCapability } from '../../../common/decorators';
import { aiUsageLedger, providerRegistry } from '../ai.types';
import { AiRuntimeService } from '../ai-runtime.service';
import { AiSettingsService } from '../ai-settings.service';
import { SetProviderKeyDto, UpdateAiConfigDto } from './dto/ai-admin.dto';

/**
 * Admin AI platform configuration (docs/13 §5).
 *
 * This is the backend the admin portal's AI settings screen calls. Reading needs
 * `settings:read`; changing the provider, model, budget, features or a key needs
 * `settings:write`. A provider key is write-only: it is accepted here, encrypted
 * at rest, and never returned — not even masked with the original characters.
 *
 * Changes take effect within the settings cache TTL (30 s) on every replica, and
 * immediately on the instance that served the request. No redeploy, no restart.
 */
@ApiTags('admin-ai')
@ApiBearerAuth()
@Controller('admin/ai')
export class AiAdminController {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly runtime: AiRuntimeService,
  ) {}

  @Get('config')
  @RequireCapability(Capability.SETTINGS_READ)
  @ApiOperation({ summary: 'Current AI configuration (provider keys masked)' })
  async getConfig(): Promise<{ data: AiConfigSummary }> {
    return { data: await this.settings.getAdminConfig() };
  }

  @Put('config')
  @RequireCapability(Capability.SETTINGS_WRITE)
  @ApiOperation({ summary: 'Update AI configuration; applied without a restart' })
  async updateConfig(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: UpdateAiConfigDto,
  ): Promise<{ data: AiConfigSummary }> {
    return { data: await this.settings.updateConfig(tenantId, dto, principal.userId) };
  }

  @Get('providers')
  @RequireCapability(Capability.SETTINGS_READ)
  @ApiOperation({ summary: 'List providers with capabilities and session usage' })
  async listProviders(): Promise<{ data: readonly AiProviderStatusSummary[] }> {
    const config = await this.settings.getAdminConfig();

    const data = config.providers.map((provider) => {
      const entry = providerRegistry.getEntry(provider.provider);
      let capabilities: string[] = [];
      try {
        capabilities = Array.from(this.runtime.getClient(provider.provider).capabilities);
      } catch {
        // No adapter is installed for this configured key. It is still listed
        // so an operator can see and remove it, but it advertises no capability.
      }

      return {
        ...provider,
        registered: entry !== undefined,
        enabled: entry?.enabled ?? false,
        capabilities,
        model: entry?.config.model ?? null,
        callsThisSession: entry?.callCountThisSession ?? 0,
        spendThisSession: entry?.budgetSpentThisMonth ?? 0,
        lastCallAt: entry?.lastCallMetadata?.timestamp ?? null,
      };
    });

    return { data };
  }

  @Put('providers/:key/key')
  @RequireCapability(Capability.SETTINGS_WRITE)
  @ApiOperation({ summary: 'Set or rotate a provider API key (write-only)' })
  async setProviderKey(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('key') key: string,
    @Body() dto: SetProviderKeyDto,
  ): Promise<{ data: AiConfigSummary }> {
    return {
      data: await this.settings.setProviderKey(tenantId, key, dto, principal.userId),
    };
  }

  @Delete('providers/:key/key')
  @RequireCapability(Capability.SETTINGS_WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a provider API key' })
  async clearProviderKey(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('key') key: string,
  ): Promise<void> {
    await this.settings.clearProviderKey(tenantId, key, principal.userId);
  }

  @Get('usage')
  @RequireCapability(Capability.SETTINGS_READ)
  @ApiOperation({ summary: 'Token, cost and latency usage by feature (process-local)' })
  async usage(): Promise<{ data: AiUsageSummary }> {
    return {
      data: {
        // Process-local counters: they reset on restart and are not shared
        // between replicas. Persistence is tracked as a separate slice rather
        // than implied by an endpoint that cannot actually deliver it.
        byFeature: aiUsageLedger.snapshot(),
        providers: providerRegistry.getAllEntries().map((entry) => ({
          provider: entry.provider,
          model: entry.config.model,
          callsThisSession: entry.callCountThisSession,
          spendThisSession: entry.budgetSpentThisMonth,
          lastCallAt: entry.lastCallMetadata?.timestamp ?? null,
        })),
      },
    };
  }
}
