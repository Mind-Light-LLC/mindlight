import { corporateCsrLiveApi, stakeholderPrincipalsApi, volunteerEnquiryApi } from '@api';
import type { CardActionExecutionContext, CardActionSpec } from './cardActionTypes';
import {
  DONOR_RECEIPT_IMPACT_PASS_ACTIONS,
  defineDonorAction,
  donorField,
  formText,
  formatUsdCents,
  isLiveDonorExecution,
  parsePositiveNumber,
  usdCentsFromForm,
} from './donorIndividualCardActionsMore';
import {
  createCustomWorkspaceWithUndo,
  requireWave1TargetNonprofit,
  toSafeWave1Error,
  unwrapWave1Api,
} from './wave1PersistenceHelpers';

async function resolveLiveCorporatePrincipalId(ctx: CardActionExecutionContext): Promise<string> {
  const direct =
    ctx.formValues.corporatePrincipalId?.trim() ||
    ctx.data?.stagedShiftHold?.corporate_principal_id?.trim();
  if (direct) return direct;
  const list = unwrapWave1Api(await stakeholderPrincipalsApi.listMyPrincipalMemberships()) ?? [];
  const corp = list.find((m) => m.principal?.principalKind === 'corporate')?.principalId;
  if (!corp) throw new Error('Connect an employer corporate CSR principal before submitting.');
  return corp;
}

async function submitShiftEnquiry(ctx: CardActionExecutionContext, name: string, key: string) {
  if (!isLiveDonorExecution(ctx)) return;
  const nonprofitId = requireWave1TargetNonprofit(
    ctx,
    'Select a target nonprofit before submitting a volunteer shift request.',
  );
  const opportunityId =
    ctx.formValues.opportunityId?.trim() || ctx.data?.stagedShiftHold?.opportunity_id?.trim();
  if (!opportunityId)
    throw new Error('Select a live volunteer shift opportunity before submitting.');
  const email = formText(ctx, key);
  if (!email) throw new Error('Enter a supporter email before submitting.');
  const receipt = unwrapWave1Api(
    await volunteerEnquiryApi.submit({
      nonprofitId,
      opportunityId,
      name,
      email,
      note: ctx.card.title,
    }),
  );
  if (!receipt?.accepted) throw new Error('Volunteer shift enquiry was not accepted.');
}

const DONOR_GIVING_AND_SHIFT_ACTIONS: readonly CardActionSpec[] = [
  defineDonorAction(
    'my-gifts|Stage personal recurring gift|Individual Giving Ledger|Staged||board_allocation|money_movement',
    {
      fields: [
        donorField('giftAmountUsd', 'Gift amount (USD)', '250', 'number'),
        donorField('designatedFund', 'Designated fund', 'Emergency Family Pantry Fund'),
      ],
      plan: (ctx) => {
        const cents = usdCentsFromForm(ctx.formValues.giftAmountUsd, 250);
        const fund = formText(ctx, 'designatedFund', 'Emergency Family Pantry Fund');
        return [
          `Stage ${formatUsdCents(cents)} monthly gift to ${fund}`,
          `${ctx.orgName} · ${fund} on unified Individual account`,
          ['No staged change', `${formatUsdCents(cents)} monthly to ${fund}`],
          `Staged ${formatUsdCents(cents)} monthly personal gift to ${fund} (${ctx.orgName})`,
          `${formatUsdCents(cents)} / mo`,
          { amount_cents: cents, cadence: 'monthly', fund },
        ];
      },
    },
  ),
  defineDonorAction(
    'employer-match-trigger|Request 1:1 employer CSR match|Corporate CSR Clearinghouse|Staged||tax_receipt|money_movement',
    {
      fields: [
        donorField('giftAmountUsd', 'Verified gift (USD)', '500', 'number'),
        donorField('recipientEin', '501(c)(3) EIN', '94-3218840'),
      ],
      plan: (ctx) => {
        const amt = formatUsdCents(usdCentsFromForm(ctx.formValues.giftAmountUsd, 500));
        const ein = formText(ctx, 'recipientEin', '94-3218840');
        return [
          `1:1 Employer Match Request (${ctx.orgName})`,
          `EIN ${ein} · CA AB 488 & IRS Pub 1771 verified`,
          ['501(c)(3) receipt unsubmitted', `${amt} match queued in Corporate CSR`],
          `Submitted ${amt} employer match request for ${ctx.orgName}`,
          amt,
        ];
      },
      liveEffect: async (ctx) => {
        if (!isLiveDonorExecution(ctx)) return undefined;
        const nonprofitId = requireWave1TargetNonprofit(
          ctx,
          'Select a target nonprofit before requesting an employer match.',
        );
        const row = unwrapWave1Api(
          await corporateCsrLiveApi.submitExternalReceiptMatch({
            corporatePrincipalId: await resolveLiveCorporatePrincipalId(ctx),
            employeeId: ctx.principalId!.trim(),
            nonprofitId,
            recipientName: ctx.orgName,
            recipientEin: formText(ctx, 'recipientEin', '94-3218840'),
            receiptStoragePath:
              ctx.formValues.receiptStoragePath?.trim() || `receipts/${nonprofitId}/irs-1771.pdf`,
            employeeGiftCents: usdCentsFromForm(ctx.formValues.giftAmountUsd, 500),
            ab488Verified: true,
            ofacCleared: true,
            quidProQuoZero: true,
            source: 'external_receipt',
            clampToEmployeeCap: true,
          }),
        );
        if (!row) throw new Error('Employer match request did not return a persisted record.');
        const amt = formatUsdCents(row.requested_match_cents);
        return {
          summary: `Submitted ${amt} employer match request for ${ctx.orgName}`,
          amount: amt,
        };
      },
    },
  ),
  defineDonorAction(
    'connections|Join or switch supporter room|Bilateral Workspace Grants|Active|secondary|funder_request',
    {
      fields: [
        donorField('roomName', 'Supporter room', 'San Lorenzo Family Help Center'),
        donorField('inviteToken', 'Invite token (optional)', '', 'text', false),
      ],
      plan: (ctx) => {
        const room = formText(ctx, 'roomName', ctx.orgName);
        const token = formText(ctx, 'inviteToken');
        return [
          `Switch active supporter room to ${room}`,
          `Unified Giving & Volunteer room active for ${room}`,
          [ctx.orgName, `${room} (Giving + Volunteer synced)`],
          `${token ? 'Joined' : 'Switched to'} ${room} supporter room on Individual account`,
          token ? 'Joined via Invite' : 'Active Room',
        ];
      },
      liveEffect: async (ctx) => {
        if (!isLiveDonorExecution(ctx)) return undefined;
        const token = formText(ctx, 'inviteToken');
        if (token) {
          unwrapWave1Api(
            await stakeholderPrincipalsApi.acceptStakeholderInviteLink({
              token,
              principalId: ctx.principalId!.trim(),
            }),
          );
          return undefined;
        }
        const list =
          unwrapWave1Api(await stakeholderPrincipalsApi.listMyPrincipalMemberships()) ?? [];
        const prev = list.find((m) => m.isDefault);
        const explicitId = ctx.formValues.membershipId?.trim();
        const target = explicitId
          ? list.find((m) => m.id === explicitId)
          : (list.find((m) => !m.isDefault) ?? list[0]);
        if (!target) throw new Error('No supporter room membership found to switch to.');
        unwrapWave1Api(await stakeholderPrincipalsApi.switchDefaultPrincipalMembership(target.id));
        if (!prev || prev.id === target.id) return undefined;
        return {
          undo: async () => {
            const rev = await stakeholderPrincipalsApi.switchDefaultPrincipalMembership(prev.id);
            return rev.error
              ? { ok: false, errorMessage: toSafeWave1Error(rev.error, 'donor') }
              : { ok: true };
          },
        };
      },
    },
  ),
  defineDonorAction(
    'custom-workspaces|Create personal giving & shift room|Individual Custom Workspaces|Active||board_allocation',
    {
      fields: [donorField('workspaceLabel', 'Room name', '2026 Family Giving & Saturday Shifts')],
      plan: (ctx) => {
        const label = formText(ctx, 'workspaceLabel', '2026 Family Giving & Saturday Shifts');
        return [
          `Create personal room "${label}"`,
          'Private Individual scope (D-2026-10-06d descriptor governance)',
          ['Standard 5 tabs', `Added "${label}" on Individual scope`],
          `Created personal room "${label}" on Individual account`,
          'Giving + Shifts',
        ];
      },
      liveEffect: async (ctx) => {
        if (!isLiveDonorExecution(ctx)) return undefined;
        const undo = await createCustomWorkspaceWithUndo({
          workspaceScopeId: ctx.workspaceScopeId!.trim(),
          scopeKind: 'principal',
          label: formText(ctx, 'workspaceLabel', '2026 Family Giving & Saturday Shifts'),
          sourceMode: 'describe',
          provenanceSummary: 'Unified Donor and Volunteer Individual tracker',
        });
        return undo ? { undo } : undefined;
      },
    },
  ),
  defineDonorAction(
    'reserve-volunteer-shift|Claim or reschedule Saturday shift|Volunteer Coordination Loop|Active',
    {
      fields: [
        donorField('shiftSlot', 'Saturday shift', 'Sat 9:00 AM Pantry Distribution'),
        donorField('volunteerEmail', 'Supporter email', 'maya.lin@mindlight.studio'),
      ],
      plan: (ctx) => {
        const slot = formText(ctx, 'shiftSlot', 'Sat 9:00 AM Pantry Distribution');
        const email = formText(ctx, 'volunteerEmail', 'maya.lin@mindlight.studio');
        return [
          `Reserve ${slot}`,
          `Confirmed for ${email} · Express QR synced to Wallet Pass`,
          ['Open volunteer slot', `Reserved: ${slot}`],
          `Reserved ${slot} at ${ctx.orgName} on Individual account`,
          '1 Spot Reserved',
        ];
      },
      liveEffect: (ctx) => submitShiftEnquiry(ctx, 'Maya Lin', 'volunteerEmail'),
    },
  ),
  defineDonorAction('my-hours|Log & certify volunteer hours|QR Volunteer Service Transcript', {
    fields: [donorField('hoursLogged', 'Service hours', '4', 'number')],
    plan: (ctx) => {
      const hrs = parsePositiveNumber(ctx.formValues.hoursLogged, 4);
      return [
        `Log & certify ${hrs} volunteer hours`,
        `${ctx.orgName} · Eligible for employer VTO and Dollars-for-Doers match`,
        ['Pending certification', `+${hrs} QR-certified hours (VTO eligible)`],
        `Logged and certified ${hrs} volunteer hours with ${ctx.orgName}`,
        `${hrs} hrs certified`,
      ];
    },
    liveEffect: async (ctx) => {
      if (!isLiveDonorExecution(ctx)) return;
      const hrs = parsePositiveNumber(ctx.formValues.hoursLogged, 4);
      unwrapWave1Api(
        await corporateCsrLiveApi.logEmployeeVolunteerHours({
          corporatePrincipalId: await resolveLiveCorporatePrincipalId(ctx),
          employeeId: ctx.principalId!.trim(),
          nonprofitId: requireWave1TargetNonprofit(
            ctx,
            'Select a target nonprofit before logging volunteer hours.',
          ),
          nonprofitName: ctx.orgName,
          hoursLogged: hrs,
          vtoHoursClaimed: hrs,
          stageDollarsForDoers: true,
          waiverSigned: true,
          walletPassSynced: true,
          qrVerified: true,
        }),
      );
    },
  }),
  defineDonorAction(
    'donor-team-invites|Send coworker or friend shift invite|Volunteer Group Invites|Staged|secondary|donor_email',
    {
      fields: [donorField('inviteeEmail', 'Guest email', 'alex.rivera@mindlight.studio')],
      plan: (ctx) => {
        const e = formText(ctx, 'inviteeEmail', 'alex.rivera@mindlight.studio');
        return [
          `Send Saturday shift invite to ${e}`,
          `Shared ${ctx.orgName} shift slot without exposing personal gift history`,
          ['No pending invite', `Shift invite staged for ${e}`],
          `Sent Saturday volunteer shift invite to ${e}`,
          '1 Guest Spot',
        ];
      },
      liveEffect: (ctx) => submitShiftEnquiry(ctx, 'Invited Guest', 'inviteeEmail'),
    },
  ),
  defineDonorAction(
    'donor-program-stories|Send stewardship note to nonprofit Phil inbox|Bilateral Stewardship Thread||secondary|donor_email',
    {
      fields: [donorField('stewardshipNote', 'Note', 'Thank you to the Saturday pantry crew.')],
      plan: (ctx) => {
        const n = formText(ctx, 'stewardshipNote', 'Thank you to the Saturday pantry crew.');
        return [
          `Send stewardship note to ${ctx.orgName} Phil inbox`,
          n,
          ['Quarterly briefing read', `Note queued: "${n}"`],
          `Sent supporter stewardship note to ${ctx.orgName} Phil inbox`,
          'Relayed to Phil inbox',
          { recipient_org: ctx.orgName, note: n },
        ];
      },
    },
  ),
];

/** Donor & Volunteer Individual workspace card actions across all 5 tabs and 18 cards. */
export const DONOR_INDIVIDUAL_CARD_ACTIONS: readonly CardActionSpec[] = [
  ...DONOR_GIVING_AND_SHIFT_ACTIONS,
  ...DONOR_RECEIPT_IMPACT_PASS_ACTIONS,
];
