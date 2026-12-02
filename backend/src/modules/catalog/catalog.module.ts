import { Module } from '@nestjs/common';

import { DatabaseModule } from '../../database/database.module';
import { AuditModule } from '../audit';
import { CatalogController } from './api/catalog.controller';
import { CategoryController } from './api/category.controller';
import { CatalogService } from './application/catalog.service';
import { CategoryService } from './application/category.service';

/**
 * Catalogue bounded context. Reached through `./index`, never by deep import.
 */
@Module({
  imports: [DatabaseModule, AuditModule],
  controllers: [CatalogController, CategoryController],
  providers: [CatalogService, CategoryService],
  exports: [CatalogService],
})
export class CatalogModule {}
