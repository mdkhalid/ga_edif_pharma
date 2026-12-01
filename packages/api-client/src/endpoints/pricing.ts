import type { PriceSimulationRequest, PriceSimulationResult } from '@medichain/shared-types';

import { unwrap, type MediChainClient } from '../client';

/**
 * Pricing simulator client (B2, read-only).
 *
 * The server runs the same engine the cart and invoice use and returns the
 * priced lines plus totals. There is no create/update route: a simulation
 * writes nothing, and the only write that can follow is placing an order,
 * which is a different capability and a different slice.
 */
export interface PricingApi {
  simulate(request: PriceSimulationRequest): Promise<PriceSimulationResult>;
}

export function createPricingApi(client: MediChainClient): PricingApi {
  return {
    async simulate(request) {
      return unwrap<PriceSimulationResult>(
        await client.POST('/pricing/simulate', {
          body: { ...request, lines: [...request.lines] },
        }),
      );
    },
  };
}
