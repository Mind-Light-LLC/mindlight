/**
 * Pure expanded model builder for Funder reports (`reports`, `media-gallery`).
 * Pairs awarded grants with live program highlights and governed report generation.
 */
import type { ProgramOutcome } from '@api';
import {
  clampStencilText,
  compactSlotMoney,
  type ExpandedAction,
  type MediaGalleryModel,
} from '@features/widgets';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { countOf, expandedReadState } from '../expandedModelState';
import { compactUsd } from './fundingFace';
import {
  buildReportOutcomeHighlights,
  type AwardedGrant,
  type AwardedGrantsRead,
} from './reportsFace';

export interface ReportsExpandedInput {
  data: ProgramsPageData;
  awardsRead: AwardedGrantsRead;
  outcomes: readonly ProgramOutcome[];
  visibility: 'full' | 'summary';
  selectedProgramId: string;
  generatingAwardId: string | null;
  generatedIds: ReadonlySet<string>;
  statusNote?: string | null;
}

const ZERO_LINE = 'No awarded grants on record yet. Funder reports start with an award.';

export function pickReportProgram(
  data: ProgramsPageData,
  selectedProgramId: string,
): ProgramsPageProgram | null {
  return data.programs.find((p) => p.id === selectedProgramId) ?? data.programs[0] ?? null;
}

export function buildReportsExpandedModel(input: ReportsExpandedInput): MediaGalleryModel {
  const {
    data,
    awardsRead,
    outcomes,
    visibility,
    selectedProgramId,
    generatingAwardId,
    generatedIds,
    statusNote,
  } = input;

  const readState = expandedReadState(data.reads.programs, {
    state: awardsRead.state,
    error: awardsRead.state === 'failed' ? 'Awarded grants could not load.' : null,
  });
  if (readState.loading || readState.error) {
    return { ...readState, items: [], zeroLine: ZERO_LINE };
  }

  const awards: readonly AwardedGrant[] = awardsRead.awards ?? [];
  if (awards.length === 0) {
    return {
      headline: '0 awards',
      items: [],
      zeroLine: ZERO_LINE,
    };
  }

  const totalAwarded = awards.reduce((sum, a) => sum + (a.awardedAmount ?? 0), 0);

  if (visibility === 'summary') {
    return {
      headline: countOf(awards.length, 'award'),
      headlineDelta: totalAwarded > 0 ? `${compactUsd(totalAwarded)} total` : undefined,
      statusPill: 'Totals only',
      items: [
        {
          id: 'summary-awards',
          eyebrow: 'Awarded grants',
          title: countOf(awards.length, 'award'),
          meta: 'Totals only across awarded grants',
          metric:
            totalAwarded > 0
              ? compactSlotMoney(totalAwarded, 'pill')
              : countOf(awards.length, 'award'),
          action: { id: 'open-grants', label: 'Open Grants', tone: 'quiet' },
        },
      ],
      zeroLine: ZERO_LINE,
    };
  }

  const selectedProgram = pickReportProgram(data, selectedProgramId);
  const highlights = buildReportOutcomeHighlights(data, selectedProgram, outcomes, []);
  const firstAward = awards[0] ?? null;

  const lens =
    data.programs.length > 0
      ? {
          activeId: selectedProgram?.id ?? data.programs[0]?.id ?? '',
          chips: data.programs.slice(0, 5).map((p) => ({
            id: p.id,
            label: clampStencilText(p.name, 'chip'),
          })),
        }
      : undefined;

  const headerActions: ExpandedAction[] = [
    { id: 'open-portal', label: 'Open in Side Portal', tone: 'outline' },
  ];
  if (firstAward) {
    headerActions.push({ id: 'read-requirements', label: 'Read requirements', tone: 'outline' });
  }
  headerActions.push({ id: 'open-grants', label: 'Open Grants', tone: 'quiet' });

  return {
    headline: countOf(awards.length, 'award'),
    headlineDelta: totalAwarded > 0 ? `${compactUsd(totalAwarded)} awarded` : undefined,
    statusPill: clampStencilText(
      statusNote ?? `${countOf(highlights.length, 'highlight')} ready`,
      'chip',
    ),
    lens,
    headerActions,
    items: awards.map((award) => {
      const isGenerating = generatingAwardId === award.id;
      const isGenerated = generatedIds.has(award.id);
      return {
        id: award.id,
        eyebrow: clampStencilText(award.funder ?? 'Awarded grant', 'eyebrow'),
        title: clampStencilText(award.title, 'rowTitle'),
        meta: clampStencilText(
          isGenerated
            ? 'Report saved and ready for review'
            : selectedProgram
              ? `${highlights.length} highlights · ${selectedProgram.name}`
              : `${highlights.length} verified highlights`,
          'rowTitle',
        ),
        metric:
          award.awardedAmount !== null
            ? compactSlotMoney(award.awardedAmount, 'pill')
            : 'Award on record',
        action: isGenerated
          ? { id: 'open-draft', label: 'Review draft', tone: 'outline' }
          : {
              id: 'generate-report',
              label: isGenerating ? 'Generating...' : 'Generate report',
              tone: 'primary',
              disabled: generatingAwardId !== null,
              confirm: {
                prompt: `Generate and save a funder progress report for ${clampStencilText(award.title, 'eyebrow')}?`,
                confirmLabel: 'Generate report',
              },
            },
      };
    }),
    zeroLine: ZERO_LINE,
  };
}
