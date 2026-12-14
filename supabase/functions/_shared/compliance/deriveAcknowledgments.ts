// Compliance spine — S2 gift acknowledgment derivation.
//
//   contributions → which gifts need acknowledging, which are clear, which we
//                   cannot judge
//
// Pure: no I/O, no ambient clock, no model. Same contract as the federal
// engine: `clear` is an earned answer, `unknown` is never silence, and nothing
// is dropped on the floor.

import {
  ACK_AUTHORITY,
  QPQ_PENALTY_CAP,
  QPQ_PENALTY_PER_CONTRIBUTION,
  QUID_PRO_QUO_THRESHOLD,
  SETTLED_STATUSES,
  SUBSTANTIATION_THRESHOLD,
  SUPPORTED_CURRENCIES,
} from './acknowledgmentRules.ts';
import type {
  AcknowledgmentDerivation,
  AcknowledgmentObligation,
  ContributionFacts,
} from './types.ts';

const usd = (n: number) => `$${n.toLocaleString('en-US')}`;

/**
 * Derives acknowledgment obligations for one contribution.
 *
 * Order matters. Quid pro quo is evaluated first because it is the org's OWN
 * penalty exposure (§6714) whereas substantiation exposure falls on the donor.
 * A single gift can carry both.
 */
function forContribution(c: ContributionFacts, out: AcknowledgmentDerivation): void {
  const trace: string[] = [];

  if (!SETTLED_STATUSES.includes(c.status)) {
    out.unknown.push({
      contributionId: c.id,
      reason:
        `Status '${c.status}' is not a settled gift this engine models, so we cannot say whether ` +
        'it needs acknowledging. Refunded or pending gifts are a different question.',
    });
    return;
  }

  if (!SUPPORTED_CURRENCIES.includes(c.currency.toLowerCase())) {
    out.unknown.push({
      contributionId: c.id,
      reason:
        `Currency '${c.currency}' is not USD. The $250 and $75 thresholds are dollar figures in ` +
        'US tax law and this engine does not convert.',
    });
    return;
  }

  // ── §6115 / §6714: quid pro quo disclosure (the org's own exposure) ───────
  const givesSomethingBack = c.deductibleAmount !== null && c.deductibleAmount < c.amount;
  const qpqUnknown = c.deductibleAmount === null;

  if (qpqUnknown && c.amount > QUID_PRO_QUO_THRESHOLD) {
    // The dangerous case. Reading a null deductible amount as "nothing was given
    // back" would clear this gift and, at scale, report zero disclosure
    // obligations forever. We do not know, so we say so.
    out.unknown.push({
      contributionId: c.id,
      reason:
        `This gift is over ${usd(QUID_PRO_QUO_THRESHOLD)}, but we do not know whether the donor ` +
        'received goods or services in return (no deductible amount is recorded). If they did, ' +
        `a written disclosure is required and ${usd(QPQ_PENALTY_PER_CONTRIBUTION)} per ` +
        `contribution applies for failing to provide one. Record what the donor received.`,
    });
  } else if (givesSomethingBack && c.amount > QUID_PRO_QUO_THRESHOLD) {
    const received = c.amount - (c.deductibleAmount as number);
    out.obligations.push({
      kind: 'quid-pro-quo-disclosure',
      contributionId: c.id,
      certainty: 'derived',
      exposure: 'organization',
      requirement:
        `Furnish a written disclosure: only ${usd(c.deductibleAmount as number)} of this ` +
        `${usd(c.amount)} gift is deductible, because the donor received about ${usd(received)} ` +
        'in goods or services. The disclosure must include a good-faith estimate of that value.',
      authority: [ACK_AUTHORITY.pub1771, ACK_AUTHORITY.quidProQuo, ACK_AUTHORITY.quidProQuoPenalty],
      trace: [
        ...trace,
        `Deductible amount ${usd(c.deductibleAmount as number)} is less than the ${usd(c.amount)} ` +
          'given, so the donor received goods or services.',
        `The gift exceeds ${usd(QUID_PRO_QUO_THRESHOLD)}, so §6115 requires a written disclosure.`,
        `§6714 penalises the organization ${usd(QPQ_PENALTY_PER_CONTRIBUTION)} per undisclosed ` +
          `contribution, capped at ${usd(QPQ_PENALTY_CAP)} per fundraising event or mailing.`,
      ],
    });
  }

  // ── §170(f)(8): substantiation (the donor's exposure) ─────────────────────
  if (c.amount < SUBSTANTIATION_THRESHOLD) {
    if (!qpqUnknown) {
      out.clear.push({
        contributionId: c.id,
        reason:
          `${usd(c.amount)} is under the ${usd(SUBSTANTIATION_THRESHOLD)} substantiation ` +
          'threshold, and we know whether goods or services were provided.',
      });
    }
    return;
  }

  if (c.thankedAt === null) {
    out.obligations.push({
      kind: 'substantiation',
      contributionId: c.id,
      certainty: 'derived',
      exposure: 'donor',
      requirement:
        `Send a written acknowledgment stating the ${usd(c.amount)} amount and whether the donor ` +
        'received any goods or services. Without it the donor cannot deduct this gift.',
      authority: [ACK_AUTHORITY.pub1771, ACK_AUTHORITY.substantiation],
      trace: [
        ...trace,
        `${usd(c.amount)} is at or above the ${usd(SUBSTANTIATION_THRESHOLD)} threshold, so ` +
          '§170(f)(8) requires a contemporaneous written acknowledgment.',
        'No acknowledgment is recorded against this gift.',
        'The donor needs it before they file their return. We cannot see when they file, so ' +
          'the practical deadline is "promptly", not a date we can compute.',
        'This exposure falls on the DONOR — they lose the deduction. There is no penalty ' +
          'against the organization for a missing acknowledgment.',
      ],
    });
    return;
  }

  // Thanked, but a thank-you is not automatically a compliant acknowledgment.
  out.unknown.push({
    contributionId: c.id,
    reason:
      `This ${usd(c.amount)} gift was thanked on ${c.thankedAt.slice(0, 10)}, but we only recorded ` +
      'THAT it was thanked, not what the message said. A §170(f)(8) acknowledgment must state the ' +
      'amount and whether goods or services were provided; a plain thank-you note does not qualify. ' +
      'We cannot confirm this gift is substantiated.',
  });
}

/**
 * Derive gift acknowledgment obligations across a set of contributions.
 *
 * Every input contribution appears in exactly one of `obligations`, `clear`, or
 * `unknown` — except a quid pro quo gift at or above $250, which can raise a
 * disclosure obligation AND a substantiation obligation. Nothing is dropped.
 */
export function deriveAcknowledgments(
  contributions: readonly ContributionFacts[],
): AcknowledgmentDerivation {
  const out: AcknowledgmentDerivation = { obligations: [], clear: [], unknown: [] };
  for (const c of contributions) forContribution(c, out);
  return out;
}
