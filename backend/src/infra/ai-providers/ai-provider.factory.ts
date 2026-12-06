// Phase 5: provider factory.
//
// Only adapters that are actually installed can be selected. This is the honest
// alternative to a registry that claims "bedrock" support and then throws at
// the first token.

import { AiConfigurationError } from './ai-errors';
import type { AiProvider } from './ai-provider.interface';
import { OpenAiCompatibleProvider } from './openai.provider';

/** Provider keys that speak the OpenAI chat-completions wire format. */
const OPENAI_COMPATIBLE_KEYS: ReadonlySet<string> = new Set([
  'openai',
  'azure-openai',
  'custom',
  'groq',
  'together',
  'openrouter',
  'ollama',
]);

/** Build the adapter for a provider key. Throws for an unsupported provider. */
export function createAiProvider(key: string): AiProvider {
  const normalised = key.trim().toLowerCase();
  if (OPENAI_COMPATIBLE_KEYS.has(normalised)) {
    return new OpenAiCompatibleProvider(normalised);
  }

  throw new AiConfigurationError(
    `No AI adapter is installed for provider "${key}". ` +
      'Install an adapter or select an OpenAI-compatible provider.',
  );
}
