---
name: donor_brief
label: 'Donor brief'
goal: 'Pull a short cited giving history on one donor'
version: 1.0.0
tier: light
workspace: donors
slash: donor-brief
approvalClass: read_only
inputs: '{ nonprofitId, query }'
outputs: a short cited giving brief on a single resolved donor
sources:
  - table: crm_contacts
    access: read
  - table: donations
    access: read
factualClaims:
  - donor_giving
allowedCitationKinds:
  - donation
sideEffects: []
abstainWhen:
  - the message names no donor to brief on
  - no donor matches the query in this workspace
  - more than one donor matches (asks the user to disambiguate)
  - the donor read failed
---

Phil donor_brief skill (Edge / Deno runtime).

A `read_only` skill that prepares a short giving brief on a single named donor.
Given a nonprofit and a best-effort name/email query lifted from the message, it
resolves candidate donors behind the port and:

- abstains (recoverable) asking WHO when the query is empty/unusable,
- abstains (recoverable) when zero donors resolve,
- abstains (recoverable) LISTING the candidates when more than one resolves
  (Phil asks a structured question rather than guessing),
- produces a short, cited brief when exactly one donor resolves.

Evidence is first-class: the single factual claim (`donor_giving`) is cited to
the giving ledger via a `donation` citation (the donor's most recent gift row).

NO model loop: `run()` NEVER calls `args.provider.generate` (the brief is
deterministic structured text), so no model spend occurs. All I/O is behind the
injected `DonorBriefPort`; the skill body is pure mapping. Consumes the spine
ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.

The word "CRM" NEVER appears in any user-facing text this skill emits.
