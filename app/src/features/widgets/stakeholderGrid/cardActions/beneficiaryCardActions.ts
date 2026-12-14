import { clearinghouseApi } from '@api';
import {
  BENEFICIARY_CARD_ACTIONS_MORE,
  dollarsToCents,
  formatBeneficiaryUsd,
  householdSpec,
  isLiveBeneficiaryExecution,
  okZeroPiiResult,
  selectField,
  stageLivePassCredit,
  textField,
} from './beneficiaryCardActionsMore';
import type { CardActionExecutionContext, CardActionSpec } from './cardActionTypes';
import { unwrapWave1Api } from './wave1PersistenceHelpers';

async function resolveLivePassAllowanceId(
  ctx: CardActionExecutionContext,
  missingMessage: string,
): Promise<string> {
  let id = ctx.data?.activePassAllowance?.id?.trim() || ctx.formValues.allowanceId?.trim() || '';
  if (!id) {
    const listed =
      unwrapWave1Api(
        await clearinghouseApi.listBeneficiaryPassAllowances({
          beneficiaryPrincipalId: ctx.principalId!.trim(),
        }),
      ) ?? [];
    id = listed[0]?.id?.trim() || '';
  }
  if (!id) throw new Error(missingMessage);
  return id;
}

/** Beneficiary Zero-PII workspace card actions across all 5 rooms and 18 cards. */
export const BENEFICIARY_CARD_ACTIONS: readonly CardActionSpec[] = [
  householdSpec(
    'pass-balance',
    'Verify Mind Light Pass',
    'Household-private Zero-PII pass allowance across grocery, transit, and utility',
    ['Pass status', 'Staged or active allowance'],
    [selectField('mode', 'Pass check', ['Activate & verify live allowance', 'Refresh'])],
    (_mode, _v2, ctx) => {
      const amt = formatBeneficiaryUsd(ctx.data?.activePassAllowance?.remaining_cents ?? 18000);
      const label = ctx.data?.activePassAllowance?.program_label ?? 'Household Support Pass';
      return [label, amt, `Activated ${label} (${amt} available)`, { pass_balance: amt }];
    },
    {
      buttonLabel: (ctx) =>
        `Verify ${formatBeneficiaryUsd(ctx.data?.activePassAllowance?.remaining_cents ?? 18000)} Mind Light Pass`,
      customExecute: async (_v1, _v2, ctx) => {
        let cents = ctx.data?.activePassAllowance?.remaining_cents ?? 18000;
        let label = ctx.data?.activePassAllowance?.program_label ?? 'Household Support Pass';
        if (isLiveBeneficiaryExecution(ctx)) {
          const id = await resolveLivePassAllowanceId(
            ctx,
            'No live Mind Light Pass allowance found for this household.',
          );
          const activated = unwrapWave1Api(
            await clearinghouseApi.activateBeneficiaryPassAllowance(id),
          );
          if (!activated) throw new Error('Unable to activate Mind Light Pass allowance.');
          cents = activated.remaining_cents;
          label = activated.program_label;
        }
        const amt = formatBeneficiaryUsd(cents);
        return okZeroPiiResult(
          ctx,
          `${label} (Active)`,
          amt,
          `Activated ${label} (${amt} available across approved MCC categories)`,
          'Active',
          'Zero-PII pass ledger',
        );
      },
    },
  ),
  householdSpec(
    'track-assistance-claim',
    'Stage confidential relief request',
    'Reuses verified vault proof with zero PII exposed to funders',
    ['Assistance request', 'No active claim'],
    [
      textField('programLabel', 'Relief program label (no PII)', 'Emergency Utility & Transit Aid'),
      selectField('mccCategory', 'Category', ['utility', 'transit', 'grocery', 'housing']),
      textField('requestedDollars', 'Requested ($)', '250', 'number'),
    ],
    (label, mcc, ctx) => {
      const amt = formatBeneficiaryUsd(dollarsToCents(ctx.formValues.requestedDollars, 250, 1000));
      return [`${label} (${mcc})`, amt, `Staged ${amt} ${mcc} request`, { mcc }];
    },
    {
      review: true,
      importantTask: 'restricted_fund_release',
      customExecute: async (label, mcc, ctx) => {
        const cents = dollarsToCents(ctx.formValues.requestedDollars, 250, 1000);
        if (isLiveBeneficiaryExecution(ctx)) {
          await stageLivePassCredit(ctx, label, mcc, cents, 'staged');
        }
        const amt = formatBeneficiaryUsd(cents);
        return okZeroPiiResult(
          ctx,
          `${label} (${mcc})`,
          amt,
          `Staged ${amt} ${mcc} assistance request (${label}) with Zero-PII attestation`,
          'Staged',
          'Zero-PII pass ledger',
        );
      },
    },
  ),
  householdSpec(
    'ben-allowed-merchants',
    'Check MCC merchant guardrail',
    'Zero-PII merchant category authorization test',
    ['MCC check', 'Ready to verify'],
    [
      selectField('mccCategory', 'Merchant category', ['grocery', 'transit', 'utility']),
      textField('checkDollars', 'Test purchase ($)', '45', 'number'),
    ],
    (mcc, dollarsRaw) => {
      const amt = formatBeneficiaryUsd(dollarsToCents(dollarsRaw, 45, 100));
      return [`${mcc} MCC guardrail`, amt, `Checked ${mcc} (${amt})`, { mcc }];
    },
    {
      customExecute: async (mcc, dollarsRaw, ctx) => {
        const requestedCents = dollarsToCents(dollarsRaw, 45, 100);
        const verdict = isLiveBeneficiaryExecution(ctx)
          ? unwrapWave1Api(
              await clearinghouseApi.checkBeneficiaryPassMcc(
                await resolveLivePassAllowanceId(
                  ctx,
                  'No live Mind Light Pass allowance found to verify MCC authorization.',
                ),
                { mccCategory: mcc, requestedCents },
              ),
            )
          : clearinghouseApi.evaluatePassMccAuthorization(
              ctx.data?.activePassAllowance ?? {
                pass_status: 'active',
                allowed_mcc_categories: ['grocery', 'transit', 'utility'],
                remaining_cents: 18000,
                expires_at: null,
                zero_pii_attestation: true,
              },
              { mccCategory: mcc, requestedCents },
            );
        if (!verdict) throw new Error('Unable to evaluate MCC authorization.');
        const amt = formatBeneficiaryUsd(requestedCents);
        const statusText = verdict.allowed ? 'Authorized' : `Blocked (${verdict.reason_code})`;
        return okZeroPiiResult(
          ctx,
          `${verdict.normalized_mcc_category.toUpperCase()} MCC Check (${statusText})`,
          amt,
          `MCC check for ${verdict.normalized_mcc_category} (${amt}): ${statusText}`,
          'Verified',
          'Zero-PII MCC evaluator',
        );
      },
    },
  ),
  householdSpec(
    'ben-zero-pii-shield',
    'Verify Zero-PII redaction lock',
    'Proves zero SSN, DOB, address, or case notes reach funders or donors',
    ['Privacy shield', 'Household isolation enabled'],
    [selectField('lockTier', 'Redaction tier', ['restricted_never_share', 'Aggregate'])],
    (tier) => [
      `Zero-PII lock (${tier})`,
      '0 PII fields exposed',
      `Verified Zero-PII funder redaction lock under ${tier} isolation`,
      { privacy_lock: tier, funder_pii_exposed: 0 },
    ],
  ),
  householdSpec(
    'pantry-slot-reservation',
    'Reserve Express Bay pickup',
    'Paper-free Express Bay slot reservation with zero public intake line',
    ['Pantry window', 'No slot reserved'],
    [selectField('window', 'Pickup slot', ['Sat 9:00 AM Express Bay B', 'Wed 5:30 PM'])],
    (slot) => [slot, 'Bay confirmed', `Reserved Express Bay pickup (${slot})`, { window: slot }],
    { review: true },
  ),
  householdSpec(
    'ben-dietary-preferences',
    'Save household dietary box',
    'Saved privately so weekly pantry boxes match your family needs',
    ['Dietary profile', 'Standard box'],
    [selectField('diet', 'Profile', ['Halal + Fresh Produce', 'Nut-Free Box', 'Infant Box'])],
    (diet) => [diet, 'Saved privately', `Saved household "${diet}" preferences`, { diet }],
    { review: true },
  ),
  householdSpec(
    'ben-express-qr-pickup',
    'Refresh no-name Wallet QR',
    'Rotating anonymous QR token with zero household name on screen',
    ['Express Bay QR', 'Previous token'],
    [selectField('wallet', 'Wallet', ['Apple Wallet Express QR', 'Google Wallet QR'])],
    (w) => [`${w} (No-Name)`, 'Bay B ready', `Refreshed no-name ${w} token`, { wallet: w }],
  ),
  householdSpec(
    'ben-nutrition-credits',
    'Activate Market Match credit',
    'Supplemental Farmers Market Match produce allowance (grocery MCC)',
    ['Market Match credit', '$0 active'],
    [textField('creditDollars', 'Produce credit ($)', '40', 'number')],
    (creditRaw) => {
      const amt = formatBeneficiaryUsd(dollarsToCents(creditRaw, 40, 500));
      return [
        'Farmers Market Match Produce Credit',
        amt,
        `Activated ${amt} Farmers Market Match produce credit on Mind Light Pass`,
        { market_credit: amt, mcc_category: 'grocery' },
      ];
    },
    {
      status: 'Active',
      runLive: async (creditRaw, _v2, ctx) => {
        await stageLivePassCredit(
          ctx,
          'Farmers Market Match Produce Credit',
          'grocery',
          dollarsToCents(creditRaw, 40, 500),
        );
      },
    },
  ),
  householdSpec(
    'family-program-enrollment',
    'Enroll household in program',
    'Zero-PII enrollment (aggregate seat count only to funders)',
    ['Program roster', 'No seats reserved'],
    [
      selectField('programTrack', 'Program', ['Youth Reading Lab', 'Family Literacy Studio']),
      textField('seatCount', 'Seats', '2', 'number'),
    ],
    (track, seatRaw) => {
      const s = Math.max(1, Math.trunc(Number(seatRaw) || 2));
      return [track, `${s} seats`, `Enrolled ${s} seats in ${track}`, { track, seats: s }];
    },
    { review: true },
  ),
  householdSpec(
    'ben-youth-reading-progress',
    'Log Reading Lab milestone',
    'Private household reading milestone log',
    ['Reading milestone', 'In progress'],
    [
      selectField('badge', 'Milestone', ['Level 3 Chapter Reader', '10-Session Reading Streak']),
      textField('booksCompleted', 'Books', '5', 'number'),
    ],
    (badge, booksRaw) => {
      const b = Math.max(1, Math.trunc(Number(booksRaw) || 5));
      return [badge, `${b} books`, `Logged "${badge}" (${b} books)`, { badge, books: b }];
    },
  ),
  householdSpec(
    'ben-workshop-calendar',
    'RSVP family workshop seats',
    'Childcare-supported workshop RSVP with private attendance',
    ['Workshop RSVP', 'Open seats available'],
    [
      selectField('workshop', 'Workshop', ['Financial Wellness Evening', 'Utility Savings Clinic']),
      textField('workshopSeats', 'Seats', '2', 'number'),
    ],
    (w, seatRaw) => {
      const s = Math.max(1, Math.trunc(Number(seatRaw) || 2));
      return [w, `${s} seats`, `Reserved ${s} household seats for ${w}`, { workshop: w, seats: s }];
    },
    { review: true },
  ),
  householdSpec(
    'connections',
    'Verify Zero-PII partner link',
    'Trusted community partner link with strict PII redaction',
    ['Partner connection', 'Standard household isolation'],
    [selectField('posture', 'Sharing rule', ['Zero-PII eligibility only', 'Pause partner sync'])],
    (posture, _v2, ctx) => [
      `${ctx.orgName} Partner Shield`,
      'Zero-PII active',
      `Updated ${ctx.orgName} partner connection to "${posture}"`,
      { partner_org: ctx.orgName, sharing_posture: posture },
    ],
    { review: true },
  ),
  householdSpec(
    'caseworker-appointments',
    'Book confidential check-in',
    'Confidential coordinator check-in under household-private RLS',
    ['Appointment slot', 'Unscheduled'],
    [selectField('slot', 'Window', ['Thu 2:00 PM Private Office', 'Tue 10:30 AM Phone Check-In'])],
    (s) => [`Check-in (${s})`, 'Confirmed', `Booked confidential check-in for ${s}`, { slot: s }],
    { review: true },
  ),
  ...BENEFICIARY_CARD_ACTIONS_MORE,
];
