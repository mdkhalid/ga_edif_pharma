import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AuthenticatedPrincipal,
  type SemanticIndexResult,
  type SemanticSearchResponse,
} from '@medichain/shared-types';

import { RequireAnyCapability, CurrentTenant, CurrentUser } from '../../../common/decorators';
import { SaltEngineService } from '../../salt-engine';
import { SemanticSearchService } from '../application/semantic-search.service';
import {
  ReindexEmbeddingsDto,
  SearchProductsQuery,
  SemanticSearchQuery,
} from './dto/search.dto';

/**
 * Search endpoints. Thin HTTP over the salt engine and the semantic-search
 * service: parsing, matching, ranking and fallback belong to the services, not
 * the transport.
 *
 * `/search/semantic` is additive. The salt endpoint's behaviour and response
 * shape are unchanged, so a client that does not know about embeddings keeps
 * working exactly as before.
 */
@ApiTags('search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(
    private readonly salts: SaltEngineService,
    private readonly semantic: SemanticSearchService,
  ) {}

  @Get('products')
  @RequireAnyCapability(Capability.SALT_READ, Capability.CATALOG_READ)
  @ApiOperation({ summary: 'Search products by salt combination' })
  @ApiResponse({ status: 200, description: 'Matching products; `exact` marks canonical-key hits.' })
  async searchProducts(
    @CurrentTenant() tenantId: string,
    @Query() query: SearchProductsQuery,
  ): Promise<{
    data: Array<{ id: string; name: string; schedule: string; price: string; exact: boolean }>;
    meta: { page: number; pageSize: number; total: number; totalPages: number; hasNext: boolean; hasPrev: boolean };
  }> {
    return this.salts.search(tenantId, query.q, {
      schedule: query.schedule,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get('semantic')
  @RequireAnyCapability(Capability.SALT_READ, Capability.CATALOG_READ)
  @ApiOperation({
    summary: 'Semantic product search',
    description:
      'Embeds the query and ranks products by cosine similarity. Falls back to salt ' +
      'search, with `degraded: true` and a machine-readable reason, when AI is unavailable.',
  })
  async semanticSearch(
    @CurrentTenant() tenantId: string,
    @Query() query: SemanticSearchQuery,
  ): Promise<{ data: SemanticSearchResponse }> {
    return {
      data: await this.semantic.search(tenantId, query.q, {
        limit: query.limit,
        minScore: query.minScore,
      }),
    };
  }

  @Post('semantic/reindex')
  @RequireAnyCapability(Capability.CATALOG_WRITE, Capability.SETTINGS_WRITE)
  @ApiOperation({
    summary: 'Embed stale catalogue products (bounded)',
    description:
      'Embeds up to `limit` products whose text or model changed. Run again while ' +
      '`remaining` is greater than zero. Requires catalogue or settings write.',
  })
  async reindexEmbeddings(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: ReindexEmbeddingsDto,
  ): Promise<{ data: SemanticIndexResult }> {
    return {
      data: await this.semantic.reindex(tenantId, principal.userId, { limit: dto.limit }),
    };
  }
}
