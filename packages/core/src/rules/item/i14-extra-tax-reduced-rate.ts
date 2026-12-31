import type { Rule } from '../types.js';
import { findings, live, normalise } from '../helpers.js';

/**
 * Advisory (observed, not in spec v1.12). §7 0091 says extra tax "must be empty" without saying when. Live sandbox runs
 * show the condition: on "Goods at Reduced Rate" lines FBR rejects extraTax 0 with 0091, and a missing extraTax with 0300.
 * Accepted payloads send the empty string "".
 */
export const i14ExtraTaxReducedRate: Rule = {
  id: 'I14',
  title: 'extraTax is "" on reduced-rate lines (observed FBR behaviour)',
  specRef: 'spec v1.12 §7 (0091, 0300)',
  level: 'item',
  errorCode: '0091',
  basis: 'observed',
  check({ item, index }) {
    const st = item!['saleType'];
    if (typeof st !== 'string' || normalise(st) !== normalise('Goods at Reduced Rate')) return [];
    const f = findings(this);
    const path = `items[${index}].extraTax`;
    const v = item!['extraTax'];
    if (v === '') return [f.pass(path, 'extraTax is "" on a reduced-rate line.')];
    const source = live('i14-extratax-on-reduced-rate-lines');
    if (!('extraTax' in item!) || v === null)
      return [
        f.advise(
          path,
          'extraTax is missing on a reduced-rate line. Live FBR has rejected this with error 0300.',
          'Send "extraTax": "" (an empty string) on reduced-rate lines.',
          source,
          '0300',
        ),
      ];
    return [
      f.advise(
        path,
        `extraTax is ${JSON.stringify(v)} on a reduced-rate line. Live FBR has rejected a value here, including 0, with error 0091.`,
        'Send "extraTax": "" (an empty string) on reduced-rate lines.',
        source,
      ),
    ];
  },
};
