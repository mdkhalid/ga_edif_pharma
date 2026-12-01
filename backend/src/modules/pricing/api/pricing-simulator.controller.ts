import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type PriceSimulationResult } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { PricingService } from '../application/pricing.service';
import { SimulatePriceRequestDto } from './dto/price-simulation.dto';

/**
 * Read-only pricing simulator (B2).
 *
 * `POST` only because the input is a structured list of lines; the operation
 * still writes nothing and holds no state. It runs the same engine the cart
 * and invoice use, with the organisation's real price-list overrides, so a
 * manager can see what a quote will look like before placing an order. The
 * export of a quote is a separate capability and a separate slice.
 */
@ApiTags('pricing')
@ApiBearerAuth()
@Controller('pricing')
export class PricingSimulatorController {
  constructor(private readonly pricing: PricingService) {}

  @Post('simulate')
  @RequireCapability(Capability.PRICING_READ)
  @ApiOperation({ summary: 'Simulate pricing for a set of lines' })
  async simulate(
    @CurrentTenant() tenantId: string,
    @Body() body: SimulatePriceRequestDto,
  ): Promise<{ data: PriceSimulationResult }> {
    return {
      data: await this.pricing.simulate(
        {
          organisationId: body.organisationId,
          asOf: body.asOf,
          lines: body.lines.map((line) => ({
            productId: line.productId,
            categoryId: line.categoryId,
            quantity: line.quantity,
            baseUnitPrice: line.baseUnitPrice,
          })),
        },
        tenantId,
      ),
    };
  }
}
