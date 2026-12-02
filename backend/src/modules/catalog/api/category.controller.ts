import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type AuthenticatedPrincipal,
  type CategoryPage,
  type CategorySummary,
} from '@medichain/shared-types';

import { CurrentTenant, CurrentUser, RequireCapability } from '../../../common/decorators';
import { uuidParam } from '../../../common/pipes/parse-uuid.pipe';
import { CategoryService } from '../application/category.service';
import { CreateCategoryDto, ListCategoriesQuery, UpdateCategoryDto } from './dto/category.dto';

/**
 * Catalogue categories.
 *
 * Reads need `catalog:read`; writes need `catalog:write`. Deleting a category
 * clears it from its products rather than deleting them.
 */
@ApiTags('catalog')
@ApiBearerAuth()
@Controller('catalog/categories')
export class CategoryController {
  constructor(private readonly categories: CategoryService) {}

  @Get()
  @RequireCapability(Capability.CATALOG_READ)
  @ApiOperation({ summary: 'List catalogue categories' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListCategoriesQuery,
  ): Promise<CategoryPage> {
    return this.categories.list(tenantId, query);
  }

  @Post()
  @RequireCapability(Capability.CATALOG_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a catalogue category' })
  async create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: CreateCategoryDto,
  ): Promise<{ data: CategorySummary }> {
    return { data: await this.categories.create(tenantId, dto, principal.userId) };
  }

  @Patch(':id')
  @RequireCapability(Capability.CATALOG_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rename a category or change its description' })
  async update(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
    @Body() dto: UpdateCategoryDto,
  ): Promise<{ data: CategorySummary }> {
    return { data: await this.categories.update(tenantId, id, dto, principal.userId) };
  }

  @Delete(':id')
  @RequireCapability(Capability.CATALOG_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a category; its products become uncategorised' })
  async remove(
    @CurrentTenant() tenantId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', uuidParam('id')) id: string,
  ): Promise<{ data: { id: string } }> {
    await this.categories.remove(tenantId, id, principal.userId);
    return { data: { id } };
  }
}
