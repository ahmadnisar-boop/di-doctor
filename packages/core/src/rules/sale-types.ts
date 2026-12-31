import saleTypes from '../data/sale-types.json' with { type: 'json' };
import { normalise } from './helpers.js';

export type TaxBase = 'simple-percent' | 'retail-price' | 'quantity' | 'unspecified';
export interface SaleTypeInfo {
  /** Spelling printed in spec v1.12 §9. */
  saleType: string;
  /** Spelling seen accepted by the live API, when it differs from §9 (observed). */
  liveSaleType?: string;
  taxBase: TaxBase;
  restrictions: { code: string; note: string }[];
}

export const SALE_TYPES: readonly SaleTypeInfo[] = saleTypes.types as SaleTypeInfo[];

/** Ignores case, repeated spaces and spaces around "/" (spec §9, its samples and the live list disagree on these). */
export const looseSaleType = (s: string): string => normalise(s).replace(/\s*\/\s*/g, '/');

/** Loose lookup by §9 or live spelling. */
export function getSaleType(value: unknown): SaleTypeInfo | undefined {
  if (typeof value !== 'string') return undefined;
  const n = looseSaleType(value);
  return SALE_TYPES.find(
    (s) => looseSaleType(s.saleType) === n || (s.liveSaleType && looseSaleType(s.liveSaleType) === n),
  );
}
