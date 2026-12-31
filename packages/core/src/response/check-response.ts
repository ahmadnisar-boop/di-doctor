/**
 * Safe reading of DI API responses.
 * Shapes covered: spec v1.12 §4.1.3 (valid post), §4.1.4 (invalid, header-level, invoiceStatuses null),
 * §4.1.5 (misleading: header statusCode "00" + status "invalid" + item error), §4.2.3/§4.2.4 (validate endpoint).
 * HTTP codes: §4.1.6.
 * Observed live shapes the spec does not document (docs/live-behaviour.md): API-gateway faults 900901 / 900908, the
 * {"Code":"03"} malformed-JSON body, an empty body with HTTP 200, HTTP 404, and item invoiceNo 0 instead of null.
 */
import type { CheckResponseOptions, ResponseCheck, ResponseItemStatus, ResponseProblem } from '../types.js';
import { SPEC_VERSION } from '../spec.js';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined;

/** Gateway faults sit outside the DI wrapper, e.g. {"fault":{"code":900901,"message":"Invalid Credentials"}}. */
function gatewayFault(input: unknown): { code: string; message?: string } | undefined {
  if (!isObj(input)) return undefined;
  const f = isObj(input['fault']) ? input['fault'] : input;
  const code = str(f['code'])?.trim();
  if (!code || !/^9\d{5}$/.test(code)) return undefined;
  const message = (str(f['message']) ?? str(f['description']))?.trim();
  return message ? { code, message } : { code };
}

const GATEWAY_HINTS: Record<string, string> = {
  '900901':
    'The API gateway rejected the security token as invalid or expired. Check the Bearer token and that it belongs to this environment.',
  '900908':
    'The API gateway refused access to this resource. Usually the calling IP address is not whitelisted for this token, or the token is not authorised for this endpoint.',
};

/** Normalises "Valid" / "invalid" / "VALID" to a three-way status. Spec samples mix casing (§4.1.3 vs §4.1.5). */
function normStatus(v: unknown): 'valid' | 'invalid' | 'unknown' {
  const s = str(v)?.trim().toLowerCase();
  if (s === 'valid') return 'valid';
  if (s === 'invalid') return 'invalid';
  return 'unknown';
}

export function checkResponse(input: unknown, opts: CheckResponseOptions = {}): ResponseCheck {
  const result: ResponseCheck = {
    overall: 'unknown',
    kind: 'unknown',
    items: [],
    problems: [],
    warnings: [],
    specVersion: SPEC_VERSION,
  };

  // HTTP layer first (spec v1.12 §4.1.6). A non-200 status is reported even if a body is present.
  const http = opts.httpStatus;
  let httpBlocks = false;
  if (http !== undefined && http !== 200) {
    httpBlocks = true;
    if (http === 401) {
      result.problems.push({
        where: 'http',
        message:
          'HTTP 401 Unauthorized: the request was rejected before the invoice was processed. Check the Bearer token, that it matches the environment (sandbox vs production) and the seller NTN/CNIC.',
      });
    } else if (http === 404) {
      result.problems.push({
        where: 'http',
        message:
          'HTTP 404: the endpoint was not found. Check the URL (sandbox endpoints end in _sb) and the API version in the path. FBR has also returned 404 while its servers were down. Treat the invoice as not submitted.',
      });
    } else if (http === 500) {
      result.problems.push({
        where: 'http',
        message:
          'HTTP 500: FBR server-side error. The invoice was probably not processed. Retry later with the same payload; contact PRAL if it persists.',
      });
    } else {
      result.problems.push({
        where: 'http',
        message: `HTTP ${http}: not a status the spec describes (200, 401, 500). Treat the invoice as not submitted.`,
      });
    }
  }

  // Empty body (observed: some HTTP clients without gzip support see an empty 200 body).
  if (input === undefined || input === null || (typeof input === 'string' && input.trim() === '')) {
    if (!httpBlocks)
      result.problems.push({
        where: 'body',
        message:
          'The response body is empty. FBR has been seen returning an empty body with HTTP 200 to clients that do not accept gzip. Send "Accept-Encoding: gzip" and let the client decompress, then check again. Do not assume the invoice was accepted.',
      });
    return result;
  }

  // API gateway fault (observed, not in the spec): the request never reached the DI service.
  const fault = gatewayFault(input);
  if (fault) {
    result.problems.push({
      where: 'gateway',
      errorCode: fault.code,
      message: `${GATEWAY_HINTS[fault.code] ?? 'The API gateway rejected the request before it reached the DI service.'}${fault.message ? ` Gateway message: "${fault.message}".` : ''}`,
    });
    result.overall = 'invalid';
    return result;
  }

  // {"Code":"03","error":"..."} (observed): the DI service could not parse the request JSON.
  if (isObj(input) && str(input['Code'])?.trim() === '03' && !('validationResponse' in input)) {
    result.problems.push({
      where: 'body',
      errorCode: '03',
      message: `FBR could not parse the request JSON${str(input['error']) ? ` ("${str(input['error'])}")` : ''}. Common causes: \\u escapes from the JSON serializer, trailing commas, or a wrong Content-Type. Send plain UTF-8 JSON with Content-Type: application/json.`,
    });
    result.overall = 'invalid';
    return result;
  }

  // Locate the validationResponse object.
  let vr: Obj | undefined;
  if (isObj(input) && isObj(input['validationResponse'])) {
    vr = input['validationResponse'];
    result.kind = typeof input['invoiceNumber'] === 'string' ? 'post' : 'validate';
  } else if (isObj(input) && ('statusCode' in input || 'status' in input) && 'invoiceStatuses' in input) {
    // Caller passed the inner object only.
    vr = input;
    result.kind = 'validate';
    result.warnings.push(
      'Input looks like the inner validationResponse object, not the full response. Pass the whole response body to detect the FBR invoice number.',
    );
  }

  if (!vr) {
    if (!httpBlocks) {
      result.problems.push({
        where: 'body',
        message:
          'Unrecognised response shape: no validationResponse object found. Not guessing; check you passed the raw DI API response body.',
      });
    }
    result.overall = http === 401 ? 'invalid' : 'unknown';
    return result;
  }

  // Header level.
  const headerStatus = normStatus(vr['status']);
  const headerCode = str(vr['statusCode'])?.trim();
  let headerValid: boolean | undefined =
    headerStatus === 'valid' ? true : headerStatus === 'invalid' ? false : undefined;
  if (headerValid === undefined && headerCode !== undefined) {
    headerValid = headerCode === '00' ? true : headerCode === '01' ? false : undefined;
    if (headerValid !== undefined)
      result.warnings.push('No readable top-level status; fell back to statusCode. Treat with care.');
  }

  // Item level. invoiceStatuses may be null for header-level rejections (spec v1.12 §4.1.4).
  const rawItems = vr['invoiceStatuses'];
  const items: ResponseItemStatus[] = Array.isArray(rawItems)
    ? rawItems.map((it, i) => {
        const o = isObj(it) ? it : {};
        const entry: ResponseItemStatus = {
          itemSNo: str(o['itemSNo']) ?? String(i + 1),
          status: normStatus(o['status']),
        };
        // Live responses send invoiceNo 0 (not null) for rejected items.
        const invoiceNo = o['invoiceNo'] === 0 || o['invoiceNo'] === '0' ? undefined : str(o['invoiceNo']);
        const errorCode = str(o['errorCode']);
        const error = str(o['error']);
        if (invoiceNo) entry.invoiceNo = invoiceNo;
        if (errorCode) entry.errorCode = errorCode;
        if (error) entry.error = error;
        return entry;
      })
    : [];
  result.items = items;

  const failedItems = items.filter((it) => it.status !== 'valid');
  const problems: ResponseProblem[] = [];

  if (headerValid === false && failedItems.length === 0) {
    const p: ResponseProblem = {
      where: 'header',
      message: str(vr['error'])?.trim() || 'Rejected at header level without an error message.',
    };
    const code = str(vr['errorCode'])?.trim();
    if (code) p.errorCode = code;
    problems.push(p);
  }
  for (const it of failedItems) {
    const idx = items.indexOf(it);
    const p: ResponseProblem = {
      where: `items[${idx}]`,
      message:
        it.status === 'unknown'
          ? `Item ${it.itemSNo}: status is missing or unreadable.`
          : it.error || `Item ${it.itemSNo} rejected without an error message.`,
    };
    if (it.errorCode) p.errorCode = it.errorCode;
    problems.push(p);
  }
  result.problems.push(...problems);

  // Warnings about the traps.
  if (headerCode === '00' && headerValid === false) {
    result.warnings.push(
      'Top-level statusCode is "00" but status is "invalid". Never decide on statusCode alone (spec v1.12 §4.1.5 sample).',
    );
  }
  if (headerValid === true && failedItems.length > 0) {
    result.warnings.push(
      `Top-level status says valid but ${failedItems.length} item(s) failed. The invoice is NOT accepted.`,
    );
  }
  if (headerValid === true && !Array.isArray(rawItems)) {
    result.warnings.push(
      'Top-level status is valid but invoiceStatuses is missing or null, so item-level results could not be confirmed.',
    );
  }
  if (headerValid === undefined) {
    result.warnings.push('Could not read the top-level status or statusCode.');
  }

  // Overall verdict: valid only when header AND every item are valid AND HTTP did not block.
  const allItemsValid = items.length > 0 && failedItems.length === 0;
  if (httpBlocks) {
    result.overall = http === 401 ? 'invalid' : 'unknown';
  } else if (headerValid === true && (allItemsValid || !Array.isArray(rawItems))) {
    result.overall = 'valid';
  } else if (headerValid === false || failedItems.some((it) => it.status === 'invalid')) {
    result.overall = 'invalid';
  } else {
    result.overall = 'unknown';
  }

  if (result.overall === 'valid' && result.kind === 'post' && isObj(input)) {
    const n = str(input['invoiceNumber']);
    if (n) result.fbrInvoiceNumber = n;
  }
  return result;
}
