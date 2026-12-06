// Phase 5: parse a model's OCR response into candidate fields.
//
// Models are not parsers. They wrap JSON in prose, in a fenced code block, or
// in both, even when asked for "JSON only". This function extracts the object,
// validates its shape, and fails with a typed error rather than letting a
// malformed response reach a reviewer as an empty extraction.

import { AiInvalidResponseError } from '../../../infra/ai-providers';
import type { RawOcrField } from '../domain/prescription-ocr.types';

export interface ParsedOcrResponse {
  readonly fields: readonly RawOcrField[];
  readonly rawText: string;
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse the content returned by the vision call.
 *
 * @param provider provider key, used only to make the error actionable.
 */
export function parseOcrResponse(provider: string, content: string): ParsedOcrResponse {
  const json = extractJsonObject(content);

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new AiInvalidResponseError(provider, 'content is not valid JSON');
  }

  if (!isRecord(parsed)) {
    throw new AiInvalidResponseError(provider, 'content is not a JSON object');
  }

  const rawFields = parsed.fields;
  if (!Array.isArray(rawFields)) {
    throw new AiInvalidResponseError(provider, 'response has no fields array');
  }

  const fields: RawOcrField[] = [];
  for (const candidate of rawFields) {
    if (!isRecord(candidate) || typeof candidate.name !== 'string') continue;
    fields.push({
      name: candidate.name,
      value: candidate.value,
      confidence: candidate.confidence,
    });
  }

  return {
    fields,
    rawText: typeof parsed.rawText === 'string' ? parsed.rawText : '',
  };
}

/**
 * Pull the outermost `{…}` out of a model response.
 *
 * Returns the original text when braces are absent, so `JSON.parse` produces
 * the "not valid JSON" error rather than this helper masking it.
 */
function extractJsonObject(content: string): string {
  const trimmed = content.trim();

  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fenced?.[1]?.trim() ?? trimmed;

  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return candidate;
  return candidate.slice(start, end + 1);
}
