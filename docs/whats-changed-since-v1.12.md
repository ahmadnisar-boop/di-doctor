# What changed around the DI API since spec v1.12

The technical specification has not changed. As of November 2026 the newest version is still v1.12 (last updated 24 July 2025), and FBR's [DI Technical Assistance page](https://fbr.gov.pk/di-technical-assistance/173967/173970) links only that version. No new endpoints or payload fields have been published.

The rules around the API did change in 2026. None of the changes below alters what DI Doctor validates today. They are listed so integrators know what to expect, written in our own words. This is not legal or tax advice; read the official documents.

## Who must integrate

Every sales-tax-registered person. The phase-in dates set by SRO 1852(I)/2025 ran from 1 November to 31 December 2025, and all of them have passed. The legal basis is Chapter XIV of the Sales Tax Rules 2006 (Rule 150Q onwards), as replaced by SRO 69(I)/2025. FBR lists these on its [DI legal provisions page](https://www.fbr.gov.pk/di-legal-provisions/173967/173968).

## 72-hour edit and cancel window (STGO 01/2026, 30 March 2026)

- **What it allows:** a valid invoice issued by mistake can be edited or cancelled within 72 hours. After that, the Commissioner Inland Revenue must approve the change.
- **How it works (PRAL _Digital Invoicing User Manual_ v1.6):**
  - Changes are made in the **portal**, not through the API.
  - Only item lines can be edited.
  - The invoice keeps its number and date.
  - Cancellations are capped as a share of the previous month.
  - Invoices already in a filed return, or linked to Annexure-C, are excluded.
- **For integrations:** an accepted invoice can later show as edited or cancelled in IRIS. There is still no cancel endpoint.
- **Sources:**
  - [STGO 01/2026](https://download1.fbr.gov.pk/Docs/2026331133557466STGO01of2026.pdf) (official; a scanned PDF).
  - User Manual v1.6, dated April 2026. FBR's download server still carries [v1.5](https://download1.fbr.gov.pk/Docs/20257301171649798DIUserManualV1.5.pdf).

## Finance Act 2026 (from 1 July 2026)

Source: FBR's [Sales Tax Act 1990, updated to 30 June 2026](https://download1.fbr.gov.pk/Docs/20267171373418951SalesTaxAct1990updatedupto30.06.2026.pdf) (official).

- **Section 21(2):** registration can be suspended or blacklisted for not integrating or not issuing electronic invoices. Invoices from a suspended person are not accepted for input tax.
- **Section 33:** higher penalties for failing to integrate on time. Licensed integrators can also be penalised.
- **Section 9:** debit and credit notes are to follow an electronic mechanism the Board prescribes. Details are pending.
- **Section 23(1):** exempt supplies and advance receipt invoices will need a unique FBR invoice number, from a date the Board notifies.

## Federal excise in the same invoice (SROs 1666(I) and 1667(I)/2026, September 2026)

- **What press and secondary sources report:** Chapter XIV now also covers federal excise duty and ICT services tax. One invoice may carry sales tax, FED and ICT tax if each is shown separately, and FED line details (type, rate, amount, SRO reference) become required.
- **What is missing:** PRAL has not published JSON field names for this.
- **For DI Doctor:** it will add checks once a specification describes the fields.

## Outages

FBR announced a planned maintenance window from 8 to 10 August 2026 covering DI and IRIS. The PRAL user manual states that failed uploads are not retried automatically, so integrations must resubmit after a connectivity failure. No rate limits have been published.
