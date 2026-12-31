import type { Rule } from '../types.js';
import { findings, isNonEmptyString, INVOICE_TYPES } from '../helpers.js';

/** spec v1.12 §4.1.2: field table says "Sales Invoice"; every sample and the document-type list (§5.2) say "Sale Invoice". */
export const h01InvoiceType: Rule = {
  id: 'H01',
  title: 'invoiceType is "Sale Invoice" or "Debit Note"',
  specRef: 'spec v1.12 §4.1.2, §5.2, §7 (0003, 0011)',
  level: 'header',
  errorCode: '0003',
  check({ invoice }) {
    const f = findings(this);
    const v = invoice['invoiceType'];
    if (!isNonEmptyString(v))
      return [
        f.fail(
          'invoiceType',
          'invoiceType is missing or empty.',
          'Set invoiceType to "Sale Invoice" or "Debit Note".',
          { errorCode: '0011' },
        ),
      ];
    if ((INVOICE_TYPES as readonly string[]).includes(v)) return [f.pass('invoiceType', `invoiceType is "${v}".`)];
    if (v === 'Sales Invoice') {
      return [
        f.cannotVerify(
          'invoiceType',
          'invoiceType is "Sales Invoice".',
          'The spec field table lists "Sales Invoice" but every sample and the document-type reference list use "Sale Invoice". We recommend "Sale Invoice". See docs/spec-traps.md.',
        ),
      ];
    }
    // §5.2 lists only Sale Invoice and Debit Note. §7 has credit-note codes (0036, 0037, 0064, 0068, 0071), but live
    // FBR rejects invoiceType "Credit Note" with 0003 (docs/live-behaviour.md).
    if (v.trim().toLowerCase() === 'credit note') {
      return [
        f.fail(
          'invoiceType',
          'invoiceType "Credit Note" is not a document type the DI API accepts (spec §5.2 lists only "Sale Invoice" and "Debit Note"; live FBR answers 0003).',
          'Use "Sale Invoice" or "Debit Note" only. A Debit Note needs invoiceRefNo set to the original FBR invoice number. Which adjustment document applies to your case is a tax question.',
        ),
      ];
    }
    return [
      f.fail(
        'invoiceType',
        `invoiceType "${v}" is not recognised.`,
        'Use exactly "Sale Invoice" or "Debit Note" (case-sensitive).',
      ),
    ];
  },
};
