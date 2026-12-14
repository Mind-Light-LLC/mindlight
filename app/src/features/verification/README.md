# features/verification

First-class workspace verification surface: live `verification_status`, the
step checklist with per-step unlocks (tooltip-only copy), the "what the world
sees" split (platform-sourced attestations vs nonprofit-authored content), and
the honest Verification Score presentation (earned trust tier or the ladder,
never a placeholder number).

## Boundaries

- Import only via `@features/verification` (exports `VerificationView`).
- This surface WRITES, and did not always. `GoLiveGates` sets
  `public_map_items.is_published` and `nonprofits.allow_donations` and starts
  Stripe Connect; `OwnerDoorCard` promotes a Tier 0 member to owner. It still
  does not ENFORCE: eligibility is decided server-side on every one of those
  actions, and the client gate is a courtesy.

  Corrected 2026-09-03. This bullet read "READ-ONLY ... it never writes or
  enforces", which stopped being true when the go-live gates landed. Read-only
  and does-not-enforce are two different claims and only the second survived.

- Score integrity (non-negotiable): billing tier, paid plans, and commercial
  relationships are not inputs to anything here. `projection/` carries a
  string-level guard test; keep it green.
- Status transitions belong to the legacy wizard
  (`/workspace-verification/:nonprofitId?legacy=1`) and provisioning. This page
  only links to them.

## Layout

- `verificationDescriptor.ts`: the view-descriptor tree (workspace → tab →
  custom nodes for status, identity, org, payoff).
- `VerificationView.tsx`: host. Assembles sources, accent, custom components,
  and interactive state; mounts `ViewDescriptorRenderer`.
- `VerificationSurfaceContext.tsx` + `verificationCustomComponents.tsx`: the
  bridge custom nodes use to reach write handlers without putting them in the
  tree.
- `projection/verificationProjection.ts`: pure view-model builder (no React,
  no IO).
- `hooks/useVerificationSurfaceData.ts`: composes the nonprofit prop, trust
  snapshot, attestations, and map presence into projection inputs.
- `components/`: identity/org cards, go-live gates, status strip, dialog.
- `eligibility-grid/`: dark Four Rooms Verification room card grid behind `verification.eligibility_grid` (default off).

## The owner door

The one step a provisionally admitted member cannot take anywhere else.

Signup admits an unverifiable caller at Tier 0: a `nonprofit_team` row as
`staff`, no `nonprofit_admins` row, no `owner_id`, so the organization stays
claimable by whoever really runs it. That is deliberate, and it leaves the
person in a workspace they can never publish from, invite to, or be billed for.
`OwnerDoorCard` is the way out: Mind Light mails a one-time code to the address
the ORGANIZATION publishes (`nonprofits.contact_email`), and entering it
promotes the caller through the same writer the verified signup path uses.

Three properties worth keeping:

- The destination is never caller-supplied. There is no field for it. Mailing a
  code to an address someone typed proves nothing.
- The door is ABSENT for owners and administrators, not disabled, and its gate
  deliberately omits `canManageOrganizationSettings`. That flag needs a
  leadership role, and Tier 0 is `staff` by design, so folding it in would draw
  a control that its only audience can never press.
- Eligibility here is a courtesy. The Edge re-checks membership on both legs and
  refuses to promote when another active administrator already exists, checked
  before the code is spent.

This is the first workspace drawn from `@features/view-descriptor`. The rail
pill is visible and admin-only, restored 2026-08-24; it was config-hidden from
2026-08-05 until then.
