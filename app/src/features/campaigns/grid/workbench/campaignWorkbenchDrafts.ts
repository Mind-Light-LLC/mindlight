/**
 * Deterministic, zero-hallucination Side Portal live artifact payload builders for all five
 * Campaigns cards (`raised`, `gift-range`, `case`, `quiet-phase`, `timeline`).
 * Every figure cites verified campaign gifts, open pledges, goals, or operator notes. No em dashes.
 */
import {
  commitmentsFor,
  type CampaignsPageCampaign,
  type CampaignsPageData,
} from '../data/campaignsPageData';
import { percentOf, usd } from '../cards/faceModel';
import type { CampaignSidePortalDraftInput } from './campaignSidePortalBridge';
import {
  labelForWorkbenchStatus,
  milestoneProgressPercent,
  uiStatusFromCampaign,
  type CampaignMilestoneItem,
  type CampaignWorkbenchStatus,
  type GiftPyramidTierSummary,
  type QuietPhaseProspect,
} from './campaignWorkbenchModel';

interface VerifiedMoneyFigures {
  received: number | null;
  giftsCount: number | null;
  promised: number | null;
  paidPledges: number | null;
  pledgesCount: number | null;
  goal: number | null;
  status: CampaignWorkbenchStatus;
}

export function readVerifiedMoneyFigures(
  data: Pick<CampaignsPageData, 'campaign' | 'giftTotals' | 'pledges' | 'reads'>,
  overrides?: { goal?: number | null; status?: CampaignWorkbenchStatus },
): VerifiedMoneyFigures {
  const campaign = data.campaign;
  const gifts =
    campaign && data.reads.giftTotals.state === 'ready' ? data.giftTotals[campaign.id] : undefined;
  const pledgesReady = Boolean(campaign) && data.reads.pledges.state === 'ready';
  const commitments = campaign ? commitmentsFor(data.pledges, campaign.name) : null;
  return {
    received: gifts ? gifts.received : null,
    giftsCount: gifts ? gifts.gifts : null,
    promised: pledgesReady && commitments ? commitments.promised : null,
    paidPledges: pledgesReady && commitments ? commitments.paid : null,
    pledgesCount: pledgesReady && commitments ? commitments.amounts.length : null,
    goal: overrides?.goal !== undefined ? overrides.goal : (campaign?.goal ?? null),
    status: overrides?.status ?? uiStatusFromCampaign(campaign?.status),
  };
}

function buildMoneyCitations(campaignName: string, figures: VerifiedMoneyFigures): string[] {
  const cites: string[] = [
    `Campaign: ${campaignName} (${labelForWorkbenchStatus(figures.status)})`,
  ];
  if (figures.goal !== null) cites.push(`Goal: ${usd(figures.goal)}`);
  if (figures.received !== null && figures.giftsCount !== null) {
    cites.push(
      `Verified gifts received: ${usd(figures.received)} across ${figures.giftsCount} gifts`,
    );
  }
  if (figures.promised !== null && figures.pledgesCount !== null) {
    const paidText = figures.paidPledges !== null ? ` (${usd(figures.paidPledges)} paid)` : '';
    cites.push(
      `Open pledges: ${usd(figures.promised)} across ${figures.pledgesCount} pledges${paidText}`,
    );
  }
  return cites;
}

export function buildProgressUpdateEmailDraft(params: {
  campaign: CampaignsPageCampaign;
  figures: VerifiedMoneyFigures;
}): CampaignSidePortalDraftInput {
  const { campaign, figures } = params;
  const combined =
    figures.received !== null && figures.promised !== null
      ? figures.received + figures.promised
      : null;
  const pct = combined !== null ? percentOf(combined, figures.goal) : null;
  const statusLabel = labelForWorkbenchStatus(figures.status);
  const headlineClause =
    combined !== null && figures.goal !== null
      ? `${usd(combined)} toward our ${usd(figures.goal)} goal${pct !== null ? ` (${pct}%)` : ''}`
      : combined !== null
        ? `${usd(combined)} in combined gifts and pledges`
        : 'our latest recorded campaign activity';

  const parts: string[] = [];
  if (figures.received !== null && figures.giftsCount !== null) {
    parts.push(`${usd(figures.received)} received across ${figures.giftsCount} gifts`);
  }
  if (figures.promised !== null && figures.pledgesCount !== null) {
    parts.push(`${usd(figures.promised)} committed across ${figures.pledgesCount} open pledges`);
  }
  const breakdownLine =
    parts.length > 0
      ? `Recorded breakdown: ${parts.join(' and ')}.`
      : 'Recorded breakdown: Gift or pledge totals are refreshing in our ledger.';

  return {
    id: `campaign-progress-email-${campaign.id}`,
    kind: 'stewardship_note',
    artifactKind: 'campaign-case',
    stewardshipKind: 'check_in',
    title: `${campaign.name} · Progress Update Email`,
    subject: `${campaign.name} progress update: ${headlineClause}`,
    fallbackBody: `Dear Supporter,\n\nThank you for standing with us on ${campaign.name} (${statusLabel}). Thanks to early generosity, our verified ledger currently reflects ${headlineClause}.\n${breakdownLine}\n\nEvery dollar goes toward our mission commitments, and nothing is announced publicly until each milestone is verified. Thank you for making this momentum possible.\n\nWith gratitude,`,
    prompt: `Draft a warm, factual campaign progress update email for ${campaign.name} (${statusLabel}) grounded strictly in verified figures: ${parts.join(', ') || 'recorded campaign ledger'}, toward ${figures.goal !== null ? usd(figures.goal) : 'an open campaign goal'}. Do not invent donor names or unrecorded gifts.`,
    citations: buildMoneyCitations(campaign.name, figures),
    autoStream: true,
  };
}

export function buildGiftPyramidBriefDraft(params: {
  campaign: CampaignsPageCampaign;
  goal: number | null;
  tiers: readonly GiftPyramidTierSummary[];
  unattributedPledges: number;
}): CampaignSidePortalDraftInput {
  const { campaign, goal, tiers, unattributedPledges } = params;
  const totalSecured = tiers.reduce((sum, t) => sum + t.securedAmount, 0);
  const totalCount = tiers.reduce((sum, t) => sum + t.securedCount, 0);
  const citations: string[] = [
    `Campaign: ${campaign.name}`,
    goal !== null ? `Target goal: ${usd(goal)}` : 'Target goal: Not set yet (modeled at $100,000)',
    `Attributed commitments: ${usd(totalSecured)} across ${totalCount} pledges`,
    ...tiers.map(
      (tier) =>
        `${tier.label}: ${tier.securedCount} of ${tier.targetGifts} (${usd(tier.securedAmount)})`,
    ),
    ...(unattributedPledges > 0
      ? [`Unattributed open pledges on record: ${unattributedPledges}`]
      : []),
  ];
  const tierLines = tiers
    .map(
      (t) =>
        `- ${t.label} (min ${usd(t.minGift)}): ${t.securedCount} of ${t.targetGifts} secured (${usd(t.securedAmount)} committed vs ${usd(t.targetSubtotal)} tier target)`,
    )
    .join('\n');
  const goalHeader =
    goal !== null
      ? `Target campaign goal: ${usd(goal)} (${usd(totalSecured)} committed across ${totalCount} pledges).`
      : 'Target campaign goal: Not yet saved on campaign record; set a working goal to lock lead-gift sizing.';
  const hygieneNote =
    unattributedPledges > 0
      ? `\nData hygiene note: ${unattributedPledges} open pledge(s) do not name a campaign and are excluded until attributed.\n`
      : '';

  return {
    id: `campaign-pyramid-brief-${campaign.id}`,
    kind: 'donor_brief',
    artifactKind: 'campaign-case',
    title: `${campaign.name} · Gift Pyramid Strategy Brief`,
    subject: `${campaign.name}: Gift Pyramid Strategy Brief`,
    fallbackBody: `Gift Pyramid Strategy Brief · ${campaign.name}\n${goalHeader}\n\nTier coverage:\n${tierLines}${hygieneNote}\nNext solicitation priorities:\n1. Secure the 20%+ Anchor Lead Gift first to establish quiet-phase credibility.\n2. Schedule personal briefings for the Major Gift (10%) tier before widening community asks.`,
    prompt: `Generate a Gift Pyramid Strategy Brief for ${campaign.name} (goal ${goal !== null ? usd(goal) : 'unset'}) using only verified tier counts: ${tiers.map((t) => `${t.label} ${t.securedCount}/${t.targetGifts} (${usd(t.securedAmount)})`).join('; ')}. Highlight tier gaps and sequencing.`,
    citations,
    autoStream: true,
  };
}

export function buildCaseForSupportDraft(params: {
  campaign: CampaignsPageCampaign;
  orgName: string;
  headline: string;
  pillarNote: string;
  figures: VerifiedMoneyFigures;
}): CampaignSidePortalDraftInput {
  const { campaign, orgName, headline, pillarNote, figures } = params;
  const citations = buildMoneyCitations(campaign.name, figures);
  if (headline.trim()) citations.push(`Case headline: ${headline.trim()}`);
  if (pillarNote.trim()) citations.push('Operator pillar notes attached');
  if (campaign.document) {
    citations.push(
      `Saved campaign document: ${campaign.document.words.toLocaleString('en-US')} words`,
    );
  }
  const effectiveHeadline =
    headline.trim() || `${campaign.name}: Community-grounded case for support`;
  const effectivePillar =
    pillarNote.trim() ||
    'Direct program delivery grounded in verified organizational records and named human oversight.';
  const goalLine =
    figures.goal !== null
      ? `We are raising ${usd(figures.goal)} for ${campaign.name}.`
      : `We are preparing the formal dollar target for ${campaign.name}.`;
  const progressLine =
    figures.received !== null && figures.promised !== null
      ? `Recorded progress stands at ${usd(figures.received)} in gifts received and ${usd(figures.promised)} in open pledges.`
      : 'Gift and pledge ledgers remain governed under organizational review.';

  return {
    id: `campaign-case-support-${campaign.id}`,
    kind: 'donor_brief',
    artifactKind: 'campaign-case',
    bodyLabel: 'Case for Support',
    title: `${campaign.name} · Case for Support`,
    subject: `Case for Support: ${campaign.name}`,
    fallbackBody: `CASE FOR SUPPORT · ${campaign.name.toUpperCase()}\nOrganization: ${orgName}\nHeadline: ${effectiveHeadline}\n\n1. Why This Campaign Matters Now\n${effectivePillar}\n\n2. Verified Financial Target & Early Momentum\n${goalLine}\n${progressLine}\n\n3. Governance & Stewardship Commitment\nEvery restricted commitment and outward publication is reviewed and approved by a named leader before release.`,
    prompt: `Draft a structured Case for Support for ${orgName}'s campaign "${campaign.name}" using headline "${effectiveHeadline}", pillar note "${effectivePillar}", and verified ledger totals (${figures.goal !== null ? `goal ${usd(figures.goal)}` : 'goal pending'}). Do not invent unrecorded program metrics.`,
    citations,
    autoStream: true,
  };
}

export function buildLeadershipAskEmailDraft(params: {
  campaign: CampaignsPageCampaign;
  prospect: QuietPhaseProspect;
  figures: VerifiedMoneyFigures;
}): CampaignSidePortalDraftInput {
  const { campaign, prospect, figures } = params;
  const firstName = prospect.name.trim().split(/\s+/)[0] || 'Friend';
  const askClause =
    prospect.askAmount > 0
      ? `a quiet-phase leadership commitment of ${usd(prospect.askAmount)}`
      : 'a quiet-phase leadership conversation';
  const citations = [
    ...buildMoneyCitations(campaign.name, figures),
    `Leadership prospect: ${prospect.name} (${prospect.stage})`,
    ...(prospect.askAmount > 0 ? [`Planned leadership ask: ${usd(prospect.askAmount)}`] : []),
  ];
  const momentumLine =
    figures.received !== null && figures.promised !== null
      ? `Early leadership partners have already placed ${usd(figures.received + figures.promised)} in verified gifts and pledges toward the campaign.`
      : 'We are currently briefing a small circle of trusted partners before any public announcement.';

  return {
    id: `campaign-leadership-ask-${campaign.id}-${prospect.id}`,
    kind: 'stewardship_note',
    artifactKind: 'campaign-case',
    stewardshipKind: 'check_in',
    donorName: prospect.name,
    donorEmail: prospect.email,
    title: `Leadership Ask · ${prospect.name}`,
    subject: `Private invitation: ${campaign.name} quiet phase`,
    fallbackBody: `Dear ${firstName},\n\nAs we build the quiet phase of ${campaign.name}${figures.goal !== null ? ` (${usd(figures.goal)} goal)` : ''}, I would be grateful to share our case for support with you personally.\n${momentumLine}\n\nWould you be open to a brief conversation next week to explore ${askClause}?\n\nWarm regards,`,
    prompt: `Draft a personal, respectful quiet-phase leadership ask email to ${prospect.name} (stage: ${prospect.stage}) for campaign "${campaign.name}" inviting a conversation around ${askClause}. Cite only verified campaign totals and never fabricate past gifts.`,
    citations,
    autoStream: true,
  };
}

export function buildLaunchReadinessBriefDraft(params: {
  campaign: CampaignsPageCampaign;
  milestones: readonly CampaignMilestoneItem[];
  spanLine: string;
  figures: VerifiedMoneyFigures;
}): CampaignSidePortalDraftInput {
  const { campaign, milestones, spanLine, figures } = params;
  const completed = milestones.filter((m) => m.completed);
  const open = milestones.filter((m) => !m.completed);
  const pct = milestoneProgressPercent(milestones);
  const combined =
    figures.received !== null && figures.promised !== null
      ? figures.received + figures.promised
      : null;
  const goalPct = combined !== null ? percentOf(combined, figures.goal) : null;
  const citations = [
    ...buildMoneyCitations(campaign.name, figures),
    `Timeline span: ${spanLine}`,
    `Launch checklist: ${completed.length} of ${milestones.length} milestones complete (${pct}%)`,
  ];
  const thresholdLine =
    goalPct !== null
      ? `Quiet-phase funding threshold: ${goalPct}% of goal committed (75% recommended before public kick-off).`
      : 'Quiet-phase funding threshold: Confirm campaign goal and pledge totals before scheduling public kick-off.';
  const openBlock =
    open.length > 0
      ? `Open milestones requiring sign-off (${open.length}):\n${open.map((m) => `- [${m.phaseName}] ${m.title}${m.dueDate ? ` (target ${m.dueDate})` : ''}`).join('\n')}`
      : 'All listed launch milestones are marked complete.';

  return {
    id: `campaign-launch-readiness-${campaign.id}`,
    kind: 'donor_brief',
    artifactKind: 'campaign-case',
    title: `${campaign.name} · Launch Readiness Brief`,
    subject: `${campaign.name}: Campaign Launch Readiness Brief`,
    fallbackBody: `Campaign Launch Readiness Brief · ${campaign.name}\nSchedule status: ${spanLine}\nChecklist completion: ${completed.length} of ${milestones.length} milestones complete (${pct}%).\n${thresholdLine}\n\n${openBlock}`,
    prompt: `Produce a Campaign Launch Readiness Brief for "${campaign.name}" grounded in ${completed.length}/${milestones.length} completed milestones (${pct}%), schedule status "${spanLine}", and verified funding progress. Highlight blockers before public launch.`,
    citations,
    autoStream: true,
  };
}
