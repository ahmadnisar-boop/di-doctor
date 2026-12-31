import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkResponse } from '../src/response/check-response.js';
import { parseResponseText, stripTrailingCommas } from '../src/response/parse.js';
import { fixture } from './helpers.js';

describe('checkResponse', () => {
  it('valid post response (spec §4.1.3): valid, with FBR invoice number', () => {
    const r = checkResponse(fixture('responses/valid-post.json'));
    expect(r.overall).toBe('valid');
    expect(r.kind).toBe('post');
    expect(r.fbrInvoiceNumber).toBe('0000001DI1747119701593');
    expect(r.problems).toHaveLength(0);
    expect(r.items[0]?.status).toBe('valid');
  });

  it('valid validate-endpoint response (spec §4.2.3): valid, no invoice number', () => {
    const r = checkResponse(fixture('responses/valid-validate.json'));
    expect(r.overall).toBe('valid');
    expect(r.kind).toBe('validate');
    expect(r.fbrInvoiceNumber).toBeUndefined();
  });

  it('header-level rejection with invoiceStatuses null (spec §4.1.4)', () => {
    const r = checkResponse(fixture('responses/invalid-header-null-statuses.json'));
    expect(r.overall).toBe('invalid');
    expect(r.items).toHaveLength(0);
    expect(r.problems).toEqual([
      { where: 'header', errorCode: '0052', message: 'Provide proper HS Code with invoice no. null' },
    ]);
  });

  it('misleading header: statusCode 00 but status invalid (spec §4.1.5)', () => {
    const r = checkResponse(fixture('responses/invalid-misleading-header.json'));
    expect(r.overall).toBe('invalid');
    expect(r.problems[0]).toMatchObject({ where: 'items[0]', errorCode: '0046' });
    expect(r.warnings.some((w) => w.includes('statusCode is "00"'))).toBe(true);
  });

  it('header says Valid but one item failed: invalid, no invoice number, warning', () => {
    const r = checkResponse(fixture('responses/valid-header-failed-item.json'));
    expect(r.overall).toBe('invalid');
    expect(r.fbrInvoiceNumber).toBeUndefined();
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toMatchObject({ where: 'items[1]', errorCode: '0104' });
    expect(r.warnings.some((w) => w.includes('item(s) failed'))).toBe(true);
  });

  it('status casing is ignored', () => {
    const body = {
      validationResponse: { statusCode: '00', status: 'VALID', invoiceStatuses: [{ itemSNo: '1', status: 'valid' }] },
    };
    expect(checkResponse(body).overall).toBe('valid');
  });

  it('unknown shape: unknown, never guesses', () => {
    const r = checkResponse(fixture('responses/unknown-shape.json'));
    expect(r.overall).toBe('unknown');
    expect(r.problems[0]?.where).toBe('body');
  });

  it('non-object input is unknown', () => {
    expect(checkResponse('nope').overall).toBe('unknown');
    expect(checkResponse(null).overall).toBe('unknown');
  });

  it('inner validationResponse object alone is accepted with a warning', () => {
    const r = checkResponse(fixture('responses/inner-only.json'));
    expect(r.overall).toBe('valid');
    expect(r.warnings[0]).toMatch(/inner validationResponse/);
  });

  it('HTTP 401 → invalid with auth problem (spec §4.1.6)', () => {
    const r = checkResponse(fixture('responses/unknown-shape.json'), { httpStatus: 401 });
    expect(r.overall).toBe('invalid');
    expect(r.problems[0]).toMatchObject({ where: 'http' });
    expect(r.problems[0]?.message).toMatch(/401/);
  });

  it('HTTP 500 → unknown, retryable; valid body cannot override it', () => {
    const r = checkResponse(fixture('responses/valid-post.json'), { httpStatus: 500 });
    expect(r.overall).toBe('unknown');
    expect(r.fbrInvoiceNumber).toBeUndefined();
    expect(r.problems[0]?.message).toMatch(/Retry/);
  });

  it('HTTP 200 changes nothing', () => {
    expect(checkResponse(fixture('responses/valid-post.json'), { httpStatus: 200 }).overall).toBe('valid');
  });

  it('reports the spec version', () => {
    expect(checkResponse({}).specVersion).toBe('1.12');
  });
});

describe('checkResponse: live shapes not in the spec (docs/live-behaviour.md)', () => {
  it('live item error with top-level "01" and invoiceNo 0', () => {
    const r = checkResponse(fixture('responses/live-item-error-01.json'));
    expect(r.overall).toBe('invalid');
    expect(r.items[0]?.invoiceNo).toBeUndefined();
    expect(r.problems).toEqual([
      { where: 'items[0]', errorCode: '0078', message: 'Provide SRO item serial number at item 1' },
    ]);
  });

  it('gateway fault 900901: invalid token', () => {
    const r = checkResponse(fixture('responses/gateway-fault-900901.json'), { httpStatus: 401 });
    expect(r.overall).toBe('invalid');
    expect(r.problems.find((p) => p.where === 'gateway')).toMatchObject({ errorCode: '900901' });
    expect(r.problems.find((p) => p.where === 'gateway')?.message).toMatch(/token as invalid or expired/);
  });

  it('gateway fault 900908: IP or token not authorised', () => {
    const r = checkResponse(fixture('responses/gateway-fault-900908.json'));
    expect(r.overall).toBe('invalid');
    expect(r.problems[0]?.message).toMatch(/IP address is not whitelisted/);
    expect(r.problems[0]?.message).toMatch(/Resource forbidden/);
  });

  it('{"Code":"03"}: FBR could not parse the request', () => {
    const r = checkResponse(fixture('responses/malformed-request-code-03.json'));
    expect(r.overall).toBe('invalid');
    expect(r.problems[0]).toMatchObject({ where: 'body', errorCode: '03' });
  });

  it('empty body with HTTP 200 is unknown, with a gzip hint', () => {
    for (const body of ['', '   ', undefined, null]) {
      const r = checkResponse(body, { httpStatus: 200 });
      expect(r.overall).toBe('unknown');
      expect(r.problems[0]?.message).toMatch(/gzip/);
    }
  });

  it('HTTP 404 explains wrong URL or server down', () => {
    const r = checkResponse('', { httpStatus: 404 });
    expect(r.overall).toBe('unknown');
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]?.message).toMatch(/_sb/);
  });

  it('a 6-digit code that is not 9xxxxx is not mistaken for a gateway fault', () =>
    expect(checkResponse({ code: 123456 }).problems[0]?.where).toBe('body'));
});

describe('parseResponseText', () => {
  it('strict JSON passes through without warnings', () =>
    expect(parseResponseText('{"a":1}')).toEqual({ ok: true, value: { a: 1 }, warnings: [] }));
  it('trailing commas are removed with a warning', () => {
    const p = parseResponseText(readFileSync(resolve('fixtures/responses/trailing-commas.txt'), 'utf8'));
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(p.warnings[0]).toMatch(/trailing commas/);
      expect(checkResponse(p.value).overall).toBe('valid');
    }
  });
  it('commas inside strings are kept', () =>
    expect(stripTrailingCommas('{"e":"a,}", "b":[1,],}')).toBe('{"e":"a,}", "b":[1]}'));
  it('empty text becomes an empty body', () =>
    expect(parseResponseText('  ')).toEqual({ ok: true, value: '', warnings: [] }));
  it('other invalid JSON is an error', () => expect(parseResponseText('{oops').ok).toBe(false));
});
