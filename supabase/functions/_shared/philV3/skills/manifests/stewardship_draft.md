---
name: stewardship_draft
label: 'Stewardship message'
goal: 'Stage a thank you, check in, or welcome for one donor'
version: 1.0.0
tier: light
workspace: donors
slash: stewardship
approvalClass: read_only
inputs: '{ nonprofitId, query, kind }'
outputs: a short cited stewardship message staged for a single resolved donor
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
  - the message names no donor to write to
  - no donor matches the query in this workspace
  - more than one donor matches (asks the user to disambiguate)
  - the resolved donor has no gift on record to ground the message
  - the donor read failed
---

Phil stewardship_draft skill (Edge / Deno runtime).

A `read_only` skill that STAGES a short, warm, cited stewardship message for a
single named donor. It is the action sibling of `donor_brief`: same donor
resolution, same giving read, but instead of a rundown it drafts a message the
human can approve and send. Given a nonprofit, a best-effort name/email query,
and a stewardship kind (thank_you | check_in | welcome) lifted from the message,
it resolves candidate donors behind the port and:

- abstains (recoverable) asking WHO when the query is empty/unusable,
- abstains (recoverable) when zero donors resolve,
- abstains (recoverable) LISTING the candidates when more than one resolves,
- abstains (recoverable) when the resolved donor has no citable gift yet,
- produces a short, cited draft message when exactly one donor resolves.

Evidence is first-class: the single factual claim (`donor_giving`) is grounded in
the donor's most recent gift via a `donation` citation, EXACTLY like donor_brief,
and the dollar figure the message states IS that cited gift's amount (so the
stated value can never diverge from the row it cites).

NO model loop: `run()` NEVER calls `args.provider.generate` (the message is a
deterministic warm template), so no model spend occurs. This skill NEVER writes:
it stages the draft on `draftAction` (the same bounded mirror donor_brief and the
commits_on_approve skills use); the actual SEND is a separate, human-approved
governed work item, NOT part of this skill. All I/O is behind the injected
`StewardshipDraftPort`; the skill body is pure mapping. Consumes the spine ONLY
via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.

The word "CRM" NEVER appears in any user-facing text this skill emits.
