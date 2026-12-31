# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-31

Live FBR behaviour that spec v1.12 does not state is now reported as **advisories**: warnings marked `basis: "observed"` with a link to the evidence in [`docs/live-behaviour.md`](docs/live-behaviour.md). They never fail an invoice unless you pass `--strict`.

### Added

- `validate --strict` (`ValidateOptions.strict`, MCP `strict`): warnings count as failures. `ValidationResult.ok` drives the exit code.
- `Finding.basis` and `Finding.source`.
- Rule I14: `extraTax` must be `""` on reduced-rate lines (live 0091 / 0300).
- Rule I07 now also flags a rate other than 18%, or "Exempt", with no SRO schedule (live 0077).
- `check-response` recognises API-gateway faults (900901, 900908), the `{"Code":"03"}` malformed-request body, empty bodies (gzip hint) and HTTP 404, and treats item `invoiceNo: 0` as no number.
- `parseResponseText()` reads strict JSON and, with a warning, JSON with trailing commas. Used by the CLI and the MCP tool.
- `explain` knows 0204, 0205 and 0065 (returned live, missing from §7), and 900901, 900908 and 03. Codes whose live wording differs from §7 carry a note.
- `scenarios` shows the sale-type spelling accepted live where it differs from §9.
- Docs: [`live-behaviour.md`](docs/live-behaviour.md), [`whats-changed-since-v1.12.md`](docs/whats-changed-since-v1.12.md), and new rows 23–29 in `spec-traps.md`.

### Changed

- **Default tax tolerance is now ±0.01 PKR (was ±1.00).** Live FBR rejected sales tax rounded to whole rupees. Tax is rounded half-up to 2 decimals without floating-point drift (33.125 → 33.13). `--tolerance` still overrides.
- I08: a sale type that matches the scenario only when casing or spacing is ignored is now an advisory (it passed before). A real mismatch still fails and now carries error code 0204.
- I07 (SRO schedule without serial) is now an advisory with code 0078 and a source.
- H01 gives a specific explanation for `"Credit Note"`, which the API does not accept.
- The invoice schema accepts `extraTax: ""`, and the response schema accepts item `invoiceNo: 0`.

### Fixed

- I02 and the 0091 explanation told users to send `extraTax: 0`. On reduced-rate lines FBR rejects that.
- The spec link in every output footer and in the issue templates returned 404. It now points at the official v1.12 PDF.

## [0.1.3] - 2026-12-31

### Security

- `@modelcontextprotocol/sdk` raised to `^1.32.3` and the lockfile refreshed, so its transitive `cross-spawn` (Windows command and argument injection advisories) and `hono` (low-severity advisory) resolve to patched versions. DI Doctor only runs the SDK as a stdio server, so practical exposure was low.
- Development tooling: the `minimatch` override raised to `^11.0.25` to clear newer advisories in the 11.x line (used by ESLint only, never shipped).
- `pnpm audit` now reports no known vulnerabilities.

## [0.1.2] - 2026-11-16

### Fixed

- `di-doctor --version` printed a stale hardcoded `0.0.1`, and the MCP server advertised `0.1.0` regardless of the installed version. Both now read the version from the package manifest.

## [0.1.1] - 2026-11-16

No functional changes. First version published to npm by the Release workflow with provenance.

### Changed

- Repository prepared for public release: design notes replace the private planning document, per-package READMEs, complete package metadata, code of conduct, Prettier formatting, CI on Node 20/22/24, pinned-major GitHub Actions, idempotent release workflow.
- `main` is protected (pull request, passing CI, signed commits); `pnpm release` now opens a release PR and tags after the merge.
- `di-doctor` and `@di-doctor/core` are published to npm from the Release workflow using npm trusted publishing (OIDC) with provenance; no stored npm token.

### Security

- Development tooling: `minimatch` pinned to 11.x via a pnpm override (GHSA advisory on 10.x; the package is only used by ESLint and never shipped).

## [0.1.0] - 2026-11-12

First release. Based on the FBR/PRAL *Technical Specification for DI API* v1.12 (July 2025).

### Added
- `validate`: 29 offline pre-flight rules (16 header, 13 item), each citing its spec section and returning `pass`, `fail` or `cannot-verify`. Sales-tax arithmetic is checked only for sale types whose base the spec defines; everything else is reported honestly as cannot-verify.
- `check-response`: safe reading of DI API responses, including the case where the top-level status code says valid while an item failed, null item lists, and HTTP 401/500.
- `explain`: plain-English cause and fix for all 86 sales error codes and 22 purchase error codes in the spec.
- `scenarios`: required sandbox scenarios for every business activity and sector, with the expected sale type.
- `simulate` and `serve`: a local sandbox simulator producing FBR-shaped responses with the real endpoint paths, Bearer auth, and optional simulated outages and latency.
- MCP server (`di-doctor mcp`) with five read-only tools.
- JSON Schema 2020-12 for the invoice payload and the API response.
- `rules` and `codes` commands, `--json` output, stdin support, exit codes 0/1/2.
- Documentation: integration guide, simulator fidelity statement, generated rules reference, and notes on 22 inconsistencies found in the spec.

[Unreleased]: https://github.com/ahmadnisar-boop/di-doctor/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/ahmadnisar-boop/di-doctor/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/ahmadnisar-boop/di-doctor/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/ahmadnisar-boop/di-doctor/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/ahmadnisar-boop/di-doctor/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/ahmadnisar-boop/di-doctor/releases/tag/v0.1.0
