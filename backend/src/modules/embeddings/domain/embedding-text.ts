// Phase 5: the text that gets embedded for a product.
//
// Retrieval is only as good as this string. A product's name alone carries too
// little signal ("Paracetamol 650mg Strip of 15"); its composition, aliases and
// description are what make "something for fever and body ache" land on the
// right rows. The builder is pure so a change to the wording can be reviewed and
// tested without an embedding provider.

import { sha256Hex } from '../../../common/utils/crypto.util';
import type { EmbeddableProduct } from './embedding.types';

/**
 * Upper bound on the embedded text.
 *
 * Providers truncate at their own token limit, silently. Cutting here keeps the
 * content hash honest about what was actually sent and stops a pathological
 * description from dominating the request.
 */
export const MAX_EMBEDDING_TEXT_CHARS = 4_000;

/** Builds the canonical text for a product embedding. */
export function buildProductEmbeddingText(product: EmbeddableProduct): string {
  const lines: string[] = [`Product: ${product.name.trim()}`];

  if (product.strength !== null && product.strength.trim().length > 0) {
    lines.push(`Strength: ${product.strength.trim()}`);
  }

  if (product.compositionNames.length > 0) {
    lines.push(`Composition: ${product.compositionNames.join(', ')}`);
  } else if (product.compositionKey !== null && product.compositionKey.trim().length > 0) {
    lines.push(`Composition: ${product.compositionKey}`);
  }

  const aliases = product.saltAliases
    .map((alias) => alias.trim())
    .filter((alias) => alias.length > 0);
  if (aliases.length > 0) {
    lines.push(`Also known as: ${aliases.join(', ')}`);
  }

  if (product.description !== null && product.description.trim().length > 0) {
    lines.push(product.description.trim());
  }

  return lines.join('\n').slice(0, MAX_EMBEDDING_TEXT_CHARS);
}

/**
 * Digest of the exact text that was embedded.
 *
 * `model` is deliberately not part of the hash: it is stored as its own column,
 * and a model change must invalidate the row even when the text has not moved.
 */
export function embeddingContentHash(text: string): string {
  return sha256Hex(text);
}
