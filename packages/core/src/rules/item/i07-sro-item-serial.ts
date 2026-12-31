import type { Rule } from '../types.js';
import { findings, isNonEmptyString, live } from '../helpers.js';
import { parseSimpleRate } from '../../validate/rate.js';

/**
 * spec v1.12 §7 0077 / 0078 name both errors but never state when they fire, and both fields are "Optional" in §4.1.2.
 * Live responses fill in the conditions, so both checks are advisories (basis "observed"):
 * - 0078: a filled sroScheduleNo without sroItemSerialNo is rejected (the spec's own production sample does exactly this).
 * - 0077: the live message says the schedule is required where the rate is not 18%.
 */
export const i07SroItemSerial: Rule = {
  id: 'I07',
  title: 'SRO schedule and item serial are present where FBR expects them (observed FBR behaviour)',
  specRef: 'spec v1.12 §7 (0077, 0078), §5.7, §5.10',
  level: 'item',
  basis: 'observed',
  check({ item, index }) {
    const f = findings(this);
    const schedule = item!['sroScheduleNo'];
    const rate = item!['rate'];
    const out = [];

    if (isNonEmptyString(schedule)) {
      const path = `items[${index}].sroItemSerialNo`;
      if (isNonEmptyString(item!['sroItemSerialNo']))
        out.push(f.pass(path, 'sroScheduleNo and sroItemSerialNo are both set.'));
      else
        out.push(
          f.advise(
            path,
            'sroScheduleNo is set but sroItemSerialNo is empty. Live FBR has rejected this with error 0078.',
            'Send the SRO item serial number alongside the schedule. The valid values come from the SRO item reference API (spec §5.10).',
            live('i07-sro-schedule-and-item-serial'),
            '0078',
          ),
        );
    } else {
      const pct = parseSimpleRate(rate);
      const needsSchedule =
        (pct !== null && pct !== 18) || (typeof rate === 'string' && rate.trim().toLowerCase() === 'exempt');
      const path = `items[${index}].sroScheduleNo`;
      if (needsSchedule)
        out.push(
          f.advise(
            path,
            `rate is "${String(rate)}" but sroScheduleNo is empty. Live FBR has rejected lines with a rate other than 18% and no SRO schedule (error 0077).`,
            'Send the SRO schedule (and item serial) that applies to this rate. The valid values come from the SRO schedule reference API (spec §5.7).',
            live('i07-sro-schedule-and-item-serial'),
            '0077',
          ),
        );
    }
    return out;
  },
};
