import type { Rule } from '../types.js';
import { findings, isNonEmptyString, live } from '../helpers.js';
import { looseSaleType } from '../sale-types.js';

/**
 * spec v1.12 §9 ties each sandbox scenario to one sale type. A different sale type fails; live sandbox answers with
 * error 0204, which §7 does not list (observed). §9, its own samples and the live reference list disagree on casing and
 * spacing (e.g. "Goods at Standard Rate (default)" vs "Goods at standard rate (default)"), and FBR compares the text, so a
 * casing-only difference is an advisory naming the spelling seen accepted live.
 */
export const i08ScenarioSaleType: Rule = {
  id: 'I08',
  title: 'saleType matches the sandbox scenario',
  specRef: 'spec v1.12 §9',
  level: 'item',
  errorCode: '0204',
  check({ item, index, options, scenario }) {
    if (options.environment !== 'sandbox' || !scenario) return [];
    const st = item!['saleType'];
    if (!isNonEmptyString(st)) return [];
    const f = findings(this);
    const path = `items[${index}].saleType`;
    const accepted = scenario.liveSaleType ?? scenario.saleType;
    if (st === scenario.saleType || st === scenario.liveSaleType)
      return [f.pass(path, `saleType matches scenario ${scenario.id}.`)];
    if (looseSaleType(st) === looseSaleType(scenario.saleType))
      return [
        f.advise(
          path,
          `saleType "${st}" matches scenario ${scenario.id} only when case and spacing are ignored. FBR compares the text.`,
          `Use the exact spelling seen accepted by the live API: "${accepted}".`,
          live('i08-sale-type-spelling'),
          '0007',
        ),
      ];
    return [
      f.fail(
        path,
        `saleType "${st}" does not match scenario ${scenario.id}, which expects "${scenario.saleType}". Live sandbox rejects this with error 0204 (not listed in the spec).`,
        `Use "${accepted}" for ${scenario.id}, or change scenarioId.`,
      ),
    ];
  },
};
