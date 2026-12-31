# Live FBR behaviour not in the spec

The official _Technical Specification for DI API_ v1.12 is DI Doctor's source of truth. This page covers the exceptions: things the live API does that the document does not say, or says differently. Each one is reported as an **advisory** (a warning marked `basis: "observed"` with a link to this page). An advisory never fails `validate` on its own, but `--strict` makes warnings count. Where the spec does define a rule, the spec wins, and the live evidence only sharpens the message.

**Evidence levels**

- **Official:** an FBR or PRAL document.
- **Vendor:** a maintained commercial integration, such as Odoo's Pakistan e-invoicing module (`l10n_pk_edi`).
- **Community:** public forum threads that include raw API responses, and public repositories that keep dated sandbox logs.

Community evidence can be wrong or out of date. If live FBR behaves differently for you, please [open a "spec vs live" issue](https://github.com/ahmadnisar-boop/di-doctor/issues/new?template=spec_vs_live.yml) with an anonymised response.

Research for this page was done in November 2026.

## I14: extraTax on reduced-rate lines

- **Spec:** `extraTax` is an optional decimal (§4.1.2). Error 0091 says extra tax "must be empty" but never says when.
- **Live:** on "Goods at Reduced Rate" lines, `extraTax: 0` gets 0091, and leaving the field out (or sending `null`) gets 0300. Accepted reduced-rate payloads send `"extraTax": ""`.
- **DI Doctor:**
  - Rule I14 gives an advisory unless reduced-rate lines carry `""`.
  - I02 no longer flags `extraTax: ""`.
  - The invoice schema accepts `""` for this field.
- **Evidence:** community, with several independent reports between July 2025 and October 2026:
  - [Manager.io forum: Pakistan digital invoicing thread](https://forum.manager.io/t/pakistan-digital-invoicing-solution-for-manager-io-users/61431), pages 8 and 16
  - [Manager.io forum: FBR DI extension thread](https://forum.manager.io/t/fbr-di-integration-extension-for-manager-io/64997)

## I07: SRO schedule and item serial

- **Spec:** `sroScheduleNo` and `sroItemSerialNo` are both "Optional" (§4.1.2). Errors 0077 and 0078 exist but their conditions are not stated. The spec's own production sample sends a schedule with an empty serial.
- **Live:**
  - A filled schedule with an empty serial is rejected with 0078.
  - The live 0077 message says a schedule is required where the rate is not 18%.
  - Accepted reduced-rate, exempt and zero-rated payloads all carry both fields.
- **DI Doctor:** rule I07 gives two advisories:
  - schedule without a serial (0078);
  - a simple rate other than 18%, or "Exempt", without a schedule (0077).

  Compound rates are not checked, because the condition for them is unknown.

- **Evidence:** community: Manager.io forum (live 0078, January 2026), and public sandbox logs of reduced-rate, exempt and zero-rated scenarios passing with both fields set.

## I04: Tax rounding

- **Spec:** error 0104 says the calculated percentage sales tax does not match. No tolerance or rounding rule is given.
- **Live:**
  - Sales tax rounded to whole rupees was rejected with 0104, and two-decimal values were accepted.
  - Half-up rounding was accepted (for example 33.125 sent as 33.13).
  - FBR recomputes tax on `valueSalesExcludingST`. Discount is not subtracted again.
- **DI Doctor:**
  - The default tolerance is ±0.01. It was ±1.00 before v0.2.0.
  - `round2` rounds half-up without floating-point drift.
  - `--tolerance` still overrides the default.
  - Lines with a discount stay `cannot-verify`, because the spec doesn't say whether the rate applies before or after the discount.
- **Evidence:** community: Manager.io forum (pages 8 and 9), and public sandbox logs.

## I08: Sale type spelling

- **Spec:** §9 prints sale types such as "Goods at Standard Rate (default)" and "Exempt Goods". The same document's samples use "Goods at standard rate (default)".
- **Live:** the transaction-type reference list and accepted payloads use these spellings:

  | §9 spelling                      | Spelling accepted live           |
  | -------------------------------- | -------------------------------- |
  | Goods at Standard Rate (default) | Goods at standard rate (default) |
  | Exempt Goods                     | Exempt goods                     |
  | Steel Melting and re-rolling     | Steel melting and re-rolling     |
  | Cotton Ginners                   | Cotton ginners                   |
  | Processing/ Conversion of Goods  | Processing/Conversion of Goods   |

  SN024's sale type really contains a pipe, `SRO.297(|)/2023`. Spelling it with "I" fails.

- **DI Doctor:**
  - An exact match with either spelling passes.
  - A difference only in casing or spacing is an advisory that names the live spelling.
  - A different sale type fails (§9) and carries error code 0204 (see below).
  - `di-doctor scenarios` shows both spellings.
- **Evidence:**
  - Vendor: the Odoo `l10n_pk_edi` sale-type data.
  - Community: sandbox logs and forum threads. Reports disagree on whether FBR is case-sensitive here, which is why a casing-only difference is an advisory and not a failure.

## Live-only error codes

These codes are returned by the live API but are missing from §7:

| Code | Meaning (our words)                                                                                   |
| ---- | ----------------------------------------------------------------------------------------------------- |
| 0204 | Sandbox: the line's sale type is not the one the scenario expects.                                    |
| 0205 | Sandbox: the scenario is for registered buyers, but the buyer is not on FBR's active registered list. |
| 0065 | The seller's steel-sector registration does not allow this sale type.                                 |

Some codes in §7 also come back with different wording live: 0007, 0013, 0019, 0091 and 0104. Always match on the error code, never on the text. `di-doctor explain` shows a "Live wording" note for these.

**Evidence:** community: scenario-testing guide comment threads, forum threads and sandbox logs, 2025–2026.

## Undocumented response shapes

The spec documents HTTP 200, 401 and 500 and the `validationResponse` wrapper (§4.1.3–4.1.6). Live integrations also meet these:

| Shape                                                                    | What it means                                                                | `check-response`                 |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | -------------------------------- |
| Top-level `statusCode "01"` with the item error inside `invoiceStatuses` | How live FBR reports item errors. The spec sample shows `"00"` instead.      | Handled; overall is invalid      |
| Item `invoiceNo: 0`                                                      | A rejected item (the spec shows `null`)                                      | Treated as no invoice number     |
| `{"fault": {"code": 900901, ...}}`                                       | The API gateway rejected the token                                           | Invalid, with token hint         |
| `{"fault": {"code": 900908, ...}}`                                       | The API gateway refused access (IP not whitelisted, or token not authorised) | Invalid, with whitelisting hint  |
| `{"Code": "03", "error": ...}`                                           | FBR could not parse the request JSON (often `\u` escapes)                    | Invalid, with serializer hint    |
| Empty body with HTTP 200                                                 | Seen by clients that do not accept gzip                                      | Unknown, with gzip hint          |
| HTTP 404                                                                 | Wrong URL, or FBR servers down                                               | Unknown, treat as not submitted  |
| JSON with trailing commas                                                | Not strict JSON                                                              | Parsed leniently, with a warning |

**Evidence:** community: forum threads and public integration notes, 2025–2026.

## Credit notes

- **Spec:** §5.2 lists two document types, "Sale Invoice" and "Debit Note". §7 still contains credit-note error codes (0036, 0037, 0064, 0068, 0071).
- **Live:** `invoiceType: "Credit Note"` is rejected with 0003. Vendor integrations deliberately do not send refunds through the API.
- **DI Doctor:** rule H01 fails "Credit Note" with a specific explanation.
- **Evidence:**
  - Vendor: Odoo `l10n_pk_edi`.
  - Community: public sandbox logs.

## Not settled

The research did not settle these, so DI Doctor keeps them as described in the spec or `cannot-verify`:

- Whether 9-digit buyer NTNs are accepted.
- What production does when `scenarioId` is sent.
- The scope of 0008 (withholding equals tax or zero) and 0079 (5% above 20,000).
- The Third Schedule and compound-rate formulas.
- Whether `furtherTax` and `totalValues` are recomputed.
