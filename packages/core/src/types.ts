/**
 * Shared types for DI Doctor.
 * Field names follow the JSON samples in spec v1.12 §4.1.1 / §4.1.2.
 */

export type Verdict = 'pass' | 'fail' | 'cannot-verify';

export interface Finding {
  /** Stable rule identifier, e.g. "H03" or "I04". */
  ruleId: string;
  /** One-line name of the rule. */
  title: string;
  verdict: Verdict;
  /** Only meaningful when verdict is "fail". Warnings never affect the exit code. */
  severity?: 'error' | 'warning';
  /** JSON path of the offending value, e.g. "items[0].salesTaxApplicable". */
  path: string;
  /** What is wrong (or what was checked, for pass). */
  message: string;
  /** How to fix it. */
  fix?: string;
  /** Why we could not verify (only for cannot-verify). */
  reason?: string;
  /** Spec citation, e.g. "spec v1.12 §4.1.2". */
  specRef: string;
  /** FBR error code the spec ties to this failure, when documented. Used by the simulator. */
  errorCode?: string;
  /**
   * Where the rule comes from. "spec" (default when absent): spec v1.12. "observed": live FBR behaviour the spec does not
   * state, reported only as a warning ("advisory") with a `source` link. See docs/live-behaviour.md.
   */
  basis?: 'spec' | 'observed';
  /** Evidence for an observed rule (URL or docs/live-behaviour.md anchor). */
  source?: string;
}

export type Environment = 'sandbox' | 'production';

export interface ValidateOptions {
  environment: Environment;
  /** Allowed absolute difference (PKR) between declared and computed sales tax. Default 0.01. */
  taxTolerance?: number;
  /** Treat warnings (including advisories about observed FBR behaviour) as failures for the exit decision. */
  strict?: boolean;
  /** Seller's business activity as registered with FBR (spec §10). With `sector`, enables the scenario-applicability check. */
  activity?: string;
  /** Seller's sector (spec §10). */
  sector?: string;
}

export interface ValidationResult {
  findings: Finding[];
  summary: { pass: number; fail: number; warnings: number; cannotVerify: number };
  /** No error-level failures (and, with `strict`, no warnings either). Drives the CLI exit code. */
  ok: boolean;
  specVersion: string;
}

/** Invoice header as described in spec v1.12 §4.1.2. Values are deliberately `unknown`: we validate, not assume. */
export type InvoiceInput = Record<string, unknown>;

export type ResponseOverall = 'valid' | 'invalid' | 'unknown';

export interface ResponseItemStatus {
  itemSNo: string | null;
  status: 'valid' | 'invalid' | 'unknown';
  invoiceNo?: string;
  errorCode?: string;
  error?: string;
}

export interface ResponseProblem {
  /** Where the problem was found: "header", "items[0]", "http". */
  where: string;
  errorCode?: string;
  message: string;
}

export interface ResponseCheck {
  overall: ResponseOverall;
  /** FBR invoice number. Only set when overall is "valid". */
  fbrInvoiceNumber?: string;
  /** Kind of response detected from its shape. */
  kind: 'post' | 'validate' | 'unknown';
  items: ResponseItemStatus[];
  problems: ResponseProblem[];
  warnings: string[];
  specVersion: string;
}

export interface CheckResponseOptions {
  /** HTTP status code of the response, if known. */
  httpStatus?: number;
}

export interface ErrorExplanation {
  code: string;
  title: string;
  meaning: string;
  commonCauses: string[];
  fieldsToCheck: string[];
  fix: string;
  relatedScenarios?: string[];
  specRef: string;
  /** Sales codes come from spec §7, purchase codes from §8. */
  side: 'sale' | 'purchase' | 'unknown';
  /** False when the code is not in our list; the other fields then hold generic guidance. */
  known: boolean;
  /** "observed": the code is not in spec v1.12 but is returned by the live API. Absent means it is in the spec. */
  basis?: 'spec' | 'observed';
  /** Evidence for an observed code. */
  source?: string;
  /** Note when live responses word this error differently from the spec. Match on the code, never the text. */
  liveWording?: string;
}

export interface ScenarioInfo {
  id: string;
  description: string;
  /** Sale type as printed in spec v1.12 §9. */
  saleType: string;
  /** Spelling seen accepted by the live API when it differs from §9 (observed; see docs/live-behaviour.md). */
  liveSaleType?: string;
  /** Extra note from the spec, e.g. retailer-only scenarios. */
  note?: string;
}

export interface ScenarioListResult {
  activity: string;
  sector: string;
  scenarios: ScenarioInfo[];
  notes: string[];
  specVersion: string;
}
