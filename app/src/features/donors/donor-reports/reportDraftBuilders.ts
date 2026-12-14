import { formatGiftDate, formatMoney } from './reportsModel';
import type {
  SidePortalLiveDraftPayload,
  SidePortalLiveDraftRecipient,
} from './reportSidePortalBridge';

const cleanName = (name?: string | null): string => (name || '').trim() || 'Supporter';

const firstNameOf = (name?: string | null): string => {
  const cleaned = (name || '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'anonymous') return 'Friend';
  return cleaned.split(/\s+/)[0] || 'Friend';
};

export interface ThankYouGiftInput {
  giftId: string;
  donorName: string;
  donorEmail?: string;
  donorId?: string | null;
  amount: number;
  date: string | null;
  designation?: string;
  donorYtdTotal: number;
  year: number;
  orgName?: string;
}

export function buildThankYouLiveDraft(input: ThankYouGiftInput): SidePortalLiveDraftPayload {
  const name = cleanName(input.donorName);
  const greeting = firstNameOf(input.donorName);
  const dateLabel = formatGiftDate(input.date);
  const amountLabel = formatMoney(input.amount);
  const ytdLabel = formatMoney(input.donorYtdTotal);
  const orgLabel = (input.orgName || '').trim() || 'our organization';
  const desigClause = input.designation ? ` toward ${input.designation}` : '';
  const body = `Dear ${greeting},\n\nThank you for your generous gift of ${amountLabel} received on ${dateLabel}${desigClause}. Your ${input.year} support (${ytdLabel} given so far this year) strengthens ${orgLabel}'s work every week.\n\nWith gratitude,\n${orgLabel}`;
  const citations = [
    `Gift ${amountLabel} received ${dateLabel}${input.designation ? ` (${input.designation})` : ''}`,
    `${input.year} year-to-date total: ${ytdLabel}`,
  ];
  const target = input.donorEmail ? `${name} (${input.donorEmail})` : name;
  return {
    id: `thank-you-${input.giftId}`,
    kind: 'stewardship_note',
    stewardshipKind: 'thank_you',
    title: `Thank-you note · ${name}`,
    donorName: name,
    donorEmail: input.donorEmail || undefined,
    donorId: input.donorId ?? null,
    donationId: input.giftId,
    subject: `Thank you for your ${amountLabel} gift`,
    initialBody: body,
    fallbackBody: body,
    prompt: `Draft a short, warm no-ask thank-you message to ${target} acknowledging their ${amountLabel} gift received on ${dateLabel}${desigClause}.`,
    citations,
    autoStream: true,
  };
}

export interface CheckInDonorInput {
  donorKey: string;
  donorName: string;
  donorEmail?: string;
  donorId?: string | null;
  lifetimeTotal: number;
  giftCount: number;
  lastGift: string | null;
  orgName?: string;
}

export function buildLapsedCheckInLiveDraft(input: CheckInDonorInput): SidePortalLiveDraftPayload {
  const name = cleanName(input.donorName);
  const greeting = firstNameOf(input.donorName);
  const lastDate = formatGiftDate(input.lastGift);
  const lifetimeLabel = formatMoney(input.lifetimeTotal);
  const orgLabel = (input.orgName || '').trim() || 'our team';
  const giftPhrase = `${input.giftCount} ${input.giftCount === 1 ? 'gift' : 'gifts'} (${lifetimeLabel} lifetime, most recently ${lastDate})`;
  const body = `Dear ${greeting},\n\nWe wanted to send a warm note to share how grateful we remain for your ${giftPhrase}. There is no ask in this note, only a heartfelt thank-you for the part you have played in our community and an open door whenever you would like an update.\n\nWarmly,\n${orgLabel}`;
  const target = input.donorEmail ? `${name} (${input.donorEmail})` : name;
  return {
    id: `check-in-${input.donorKey}`,
    kind: 'stewardship_note',
    stewardshipKind: 'check_in',
    title: `Warm check-in · ${name}`,
    donorName: name,
    donorEmail: input.donorEmail || undefined,
    donorId: input.donorId ?? null,
    subject: `Checking in with gratitude`,
    initialBody: body,
    fallbackBody: body,
    prompt: `Draft a short, warm no-ask check-in message to ${target} referencing their ${lifetimeLabel} lifetime support and last gift on ${lastDate}.`,
    citations: [
      `Last recorded gift: ${lastDate}`,
      `Lifetime giving: ${lifetimeLabel} across ${input.giftCount} ${input.giftCount === 1 ? 'gift' : 'gifts'}`,
    ],
    autoStream: true,
  };
}

export interface BandDonorActionInput {
  donorKey: string;
  donorName: string;
  donorEmail?: string;
  donorId?: string | null;
  bandLabel: string;
  bandTotal: number;
  bandGiftCount: number;
  lifetimeTotal: number;
  lastGiftDate: string | null;
  year: number;
  orgName?: string;
}

export function buildBandDonorBriefLiveDraft(
  input: BandDonorActionInput,
): SidePortalLiveDraftPayload {
  const name = cleanName(input.donorName);
  const bandMoney = formatMoney(input.bandTotal);
  const lifetimeMoney = formatMoney(input.lifetimeTotal);
  const lastDate = formatGiftDate(input.lastGiftDate);
  const body = `Pre-call donor brief for ${name}\n\n• ${input.year} tier (${input.bandLabel}): ${bandMoney} across ${input.bandGiftCount} ${input.bandGiftCount === 1 ? 'gift' : 'gifts'}\n• Lifetime recorded giving: ${lifetimeMoney}\n• Most recent gift in tier: ${lastDate}\n• Contact email: ${input.donorEmail || 'Not recorded on file'}\n\nSuggested call opener: Thank ${firstNameOf(input.donorName)} specifically for their ${bandMoney} support in ${input.year} before asking what part of the mission matters most to them right now.`;
  const target = input.donorEmail ? `${name} (${input.donorEmail})` : name;
  return {
    id: `brief-${input.donorKey}-${input.year}`,
    kind: 'donor_brief',
    title: `Call brief · ${name}`,
    donorName: name,
    donorEmail: input.donorEmail || undefined,
    donorId: input.donorId ?? null,
    subject: `Pre-call brief: ${name}`,
    initialBody: body,
    fallbackBody: body,
    prompt: `Prepare a concise, grounded pre-call donor brief for ${target} covering their ${bandMoney} given in ${input.year} (${input.bandLabel}) and ${lifetimeMoney} lifetime giving.`,
    citations: [
      `${input.year} ${input.bandLabel}: ${bandMoney} (${input.bandGiftCount} ${input.bandGiftCount === 1 ? 'gift' : 'gifts'})`,
      `Lifetime recorded total: ${lifetimeMoney} · last tier gift ${lastDate}`,
    ],
    autoStream: true,
  };
}

export function buildBandStewardshipLiveDraft(
  input: BandDonorActionInput,
): SidePortalLiveDraftPayload {
  const name = cleanName(input.donorName);
  const greeting = firstNameOf(input.donorName);
  const bandMoney = formatMoney(input.bandTotal);
  const lifetimeMoney = formatMoney(input.lifetimeTotal);
  const orgLabel = (input.orgName || '').trim() || 'our organization';
  const body = `Dear ${greeting},\n\nThank you for giving ${bandMoney} in ${input.year} (${lifetimeMoney} in recorded support overall). Your commitment helps ${orgLabel} plan ahead with confidence, and we wanted to share our gratitude with no ask attached.\n\nWarmly,\n${orgLabel}`;
  const target = input.donorEmail ? `${name} (${input.donorEmail})` : name;
  return {
    id: `band-note-${input.donorKey}-${input.year}`,
    kind: 'stewardship_note',
    stewardshipKind: 'thank_you',
    title: `Stewardship note · ${name}`,
    donorName: name,
    donorEmail: input.donorEmail || undefined,
    donorId: input.donorId ?? null,
    subject: `Thank you for your ${input.year} support`,
    initialBody: body,
    fallbackBody: body,
    prompt: `Draft a personal no-ask stewardship note to ${target} thanking them for ${bandMoney} given in ${input.year} and ${lifetimeMoney} in lifetime giving.`,
    citations: [
      `${input.year} ${input.bandLabel}: ${bandMoney}`,
      `Lifetime recorded total: ${lifetimeMoney}`,
    ],
    autoStream: true,
  };
}

export interface StatementCoverNoteInput {
  donorKey: string;
  donorName: string;
  donorEmail?: string;
  year: number;
  total: number;
  giftCount: number;
  orgName?: string;
}

export function buildStatementCoverLiveDraft(
  input: StatementCoverNoteInput,
): SidePortalLiveDraftPayload {
  const name = cleanName(input.donorName);
  const greeting = firstNameOf(input.donorName);
  const totalLabel = formatMoney(input.total);
  const orgLabel = (input.orgName || '').trim() || 'our organization';
  const body = `Dear ${greeting},\n\nThank you for supporting ${orgLabel} in ${input.year}. Your itemized ${input.year} giving summary reflects ${input.giftCount} recorded ${input.giftCount === 1 ? 'gift' : 'gifts'} totaling ${totalLabel} (full amount given; please confirm deductible treatment against your records or counsel).\n\nWith gratitude,\n${orgLabel}`;
  const target = input.donorEmail ? `${name} (${input.donorEmail})` : name;
  return {
    id: `statement-cover-${input.donorKey}-${input.year}`,
    kind: 'stewardship_note',
    stewardshipKind: 'thank_you',
    title: `${input.year} statement note · ${name}`,
    donorName: name,
    donorEmail: input.donorEmail || undefined,
    subject: `Your ${input.year} giving summary from ${orgLabel}`,
    initialBody: body,
    fallbackBody: body,
    prompt: `Draft a warm cover email to ${target} accompanying their ${input.year} giving summary (${input.giftCount} gifts totaling ${totalLabel}, full amount recorded without asserting tax deductibility).`,
    citations: [
      `${input.year} recorded total: ${totalLabel} across ${input.giftCount} ${input.giftCount === 1 ? 'gift' : 'gifts'}`,
      `Full gift amounts recorded; no deductible split stored`,
    ],
    autoStream: true,
  };
}

export interface CohortMailerInput {
  id: string;
  title: string;
  audienceLabel: string;
  subject: string;
  donors: ReadonlyArray<{
    name?: string | null;
    email?: string | null;
    donorId?: string | null;
    amount?: number;
  }>;
  totalGiving: number;
  contextLine: string;
  promptGoal: string;
  orgName?: string;
}

export function buildCohortMailerLiveDraft(input: CohortMailerInput): SidePortalLiveDraftPayload {
  const recipients: SidePortalLiveDraftRecipient[] = input.donors
    .filter((donor) => Boolean((donor.email || '').trim()))
    .map((donor) => ({
      name: cleanName(donor.name),
      email: (donor.email || '').trim(),
      ...(donor.donorId ? { donorId: donor.donorId } : {}),
    }));
  const orgLabel = (input.orgName || '').trim() || 'our organization';
  const totalLabel = formatMoney(input.totalGiving);
  const body = `Dear Friend,\n\nThank you for being part of ${orgLabel}'s community. ${input.contextLine}\n\nWe would love to share a brief update on what your support makes possible this season and hear how you are doing. Every message is reviewed and approved by our team before anything is sent.\n\nWarmly,\n${orgLabel}`;
  return {
    id: input.id,
    kind: 'segment_mailer',
    title: input.title,
    recipients,
    audienceLabel: input.audienceLabel,
    subject: input.subject,
    initialBody: body,
    fallbackBody: body,
    prompt: `${input.promptGoal} Ground the note in ${input.audienceLabel} (${totalLabel} recorded giving) with no unverified claims.`,
    citations: [
      `${input.audienceLabel} (${recipients.length} with email on file)`,
      `Recorded giving across group: ${totalLabel}`,
    ],
    autoStream: true,
  };
}
