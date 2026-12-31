/**
 * Turns a raw DI API response body into a value for checkResponse. Pure: takes text, returns data.
 * Strict JSON first. If that fails, one tolerant pass removes trailing commas before } or ], which live FBR responses
 * have been seen to contain (docs/live-behaviour.md), and reports that as a warning.
 */
export type ParsedResponse =
  { ok: true; value: unknown; warnings: string[] } | { ok: false; error: string; warnings: string[] };

export function parseResponseText(text: string): ParsedResponse {
  if (text.trim() === '') return { ok: true, value: '', warnings: [] };
  try {
    return { ok: true, value: JSON.parse(text) as unknown, warnings: [] };
  } catch (e) {
    const strictError = (e as Error).message;
    const repaired = stripTrailingCommas(text);
    if (repaired !== text) {
      try {
        return {
          ok: true,
          value: JSON.parse(repaired) as unknown,
          warnings: [
            'The response is not strict JSON: it has trailing commas. DI Doctor removed them to read it. A strict JSON parser in your integration will fail on this body; parse leniently or handle the error.',
          ],
        };
      } catch {
        // fall through to the strict error
      }
    }
    return { ok: false, error: `Response body is not valid JSON: ${strictError}`, warnings: [] };
  }
}

/** Removes commas that are followed (after whitespace) by } or ], ignoring anything inside strings. */
export function stripTrailingCommas(text: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inString) {
      out += ch;
      if (ch === '\\') {
        out += text[i + 1] ?? '';
        i++;
      } else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j]!)) j++;
      if (text[j] === '}' || text[j] === ']') continue;
    }
    out += ch;
  }
  return out;
}
