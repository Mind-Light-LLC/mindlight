# outbound

The outbound approval card: outward communications (donor thank-yous, donor
updates, volunteer confirmations) drafted by Phil or staff, approved by a named
human on a card, and sent by the platform. Collaboration fabric Phase 1; the
narrative lives in [COLLABORATION_FABRIC.md](../../../docs/product/COLLABORATION_FABRIC.md).

State by slice:

- Slice 1 (spine): `public.outbound_messages` plus the read-only domain
  ([outboundMessages.ts](../../api/domains/outboundMessages.ts)). The browser
  can only SELECT under org-scoped RLS; there is no client write path.
- Slice 2 (this folder): `OutboundApprovalCard` (editable draft, provenance,
  approve and cancel) and `OutboundApprovalQueue` (pending plus failed, one
  org-scoped read). Mounted under Team, Approvals, Outbound. Visible by default
  since 2026-09-14 (`VITE_OUTBOUND_APPROVAL=0` hides it): the coordination
  loop's step 5 is a named human approving here, so the surface has to be seen.
- The coordination loop (`docs/product/COORDINATION_LOOP.md`, 2026-09-14):
  `EnquiriesPanel` lists what strangers asked on the public volunteer page and
  records the organization's decision through the `volunteer-enquiry` door
  (confirm stages a grounded confirmation into the queue below, decline records
  a refusal); `LoopReceiptView` shows the ledger's receipt for any enquiry
  (verdict, every recorded step with its principal and door, export as JSON).
  The receipt is assembled by `coordination_loop_receipt` and never softened
  here: `bypassed` and `platform_staff_acted` read exactly as the triggers
  measured them.
- Slice 3 (edge): every transition goes through the `outbound-approval` Edge
  function ([outboundApproval.ts](../../api/domains/outboundApproval.ts) is the
  caller). It re-derives authority from the JWT (active membership with an
  elevated org role or approver-grade operator role), stamps `approved_by`
  server-side, resolves the recipient from the typed refs, and routes through
  `send-email`, which owns the From lock, consent, suppression, unsubscribe,
  and the `email_sends` audit. Guard-blocked sends come back as failed cards
  with the reason.
- Slice 4 (reply routing) and the Phil draft-staging hookup are separate work:
  reply routing needs Dishant's hands (`OPS_EMAIL_REPLY_TO`, inbound MX), and
  the Phil path touches the phil-v3 governance surface, which is surfaced on
  its own per `.claude/rules/phil.md`.

Import via the barrel only: `@features/outbound`.
