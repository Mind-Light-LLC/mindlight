import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { V8Meters, V8Number, cardRegistry, cardSize as s } from '@features/widgets';
import { makeCommunityCard } from './communityCenterCardFactory';
import type { AudienceRoleKey } from './positionPersonasData';
import {
  renderCompactCardChart,
  roomCardPageForAccent,
  type CompactCardChart,
} from './stakeholderSubRoomCharts';
import { BENEFICIARIES_SUB_ROOMS } from './subRoomsBeneficiaries';
import { BOARD_SUB_ROOMS } from './subRoomsBoard';
import { CORPORATE_SUB_ROOMS } from './subRoomsCorporate';
import { DONORS_SUB_ROOMS } from './subRoomsDonors';
import { FOUNDATIONS_SUB_ROOMS } from './subRoomsFoundations';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export interface CompactCardSeed {
  key: string;
  title: string;
  icon: LucideIcon;
  size: '2x1' | '1x1';
  pill: string;
  pillOk?: boolean;
  approvable?: boolean;
  statNum?: number;
  statFmt?: 'usd' | 'int';
  statUnit?: string;
  statText?: string;
  sub?: string;
  source?: string;
  agentNote?: string;
  chart?: CompactCardChart;
  meters?: ReadonlyArray<[string, number, number, string, string]>;
  detailCols: readonly string[];
  detailRows: ReadonlyArray<readonly string[]>;
}

export interface SubRoomBlueprint {
  title: string;
  brief: string;
  cards: readonly CompactCardSeed[];
}

const SUB_ROOMS_BY_ROLE: Record<
  Exclude<AudienceRoleKey, 'staff'>,
  Record<string, SubRoomBlueprint>
> = {
  corporate: CORPORATE_SUB_ROOMS,
  foundations: FOUNDATIONS_SUB_ROOMS,
  board: BOARD_SUB_ROOMS,
  donors_volunteers: DONORS_SUB_ROOMS,
  beneficiaries: BENEFICIARIES_SUB_ROOMS,
};

export function buildStakeholderSubRoom(
  role: AudienceRoleKey,
  railId: string,
  railAccent: string,
  baseRoom: CommunityRoomSpec,
): CommunityRoomSpec | null {
  if (role === 'staff') return null;
  const blueprint = SUB_ROOMS_BY_ROLE[role]?.[railId];
  if (!blueprint) return null;

  const targetPage = roomCardPageForAccent(railAccent, baseRoom.cardPage);
  const mods = blueprint.cards.map((seed) =>
    makeCommunityCard({
      key: seed.key,
      title: seed.title,
      page: targetPage,
      group: 'programs',
      icon: seed.icon,
      defaultSize: seed.size === '2x1' ? s(2, 1) : s(1, 1),
      presets: [seed.size === '2x1' ? s(2, 1) : s(1, 1)],
      pill: seed.pill,
      pillOk: seed.pillOk,
      approvable: seed.approvable,
      sub: seed.sub ?? blueprint.brief,
      sentence: seed.sub ?? blueprint.brief,
      source: seed.source ?? 'Oak Street Connected Record',
      agentNote: seed.agentNote,
      renderStat: () =>
        typeof seed.statNum === 'number' ? (
          <V8Number v={seed.statNum} f={seed.statFmt ?? 'int'} u={seed.statUnit} />
        ) : (
          <b>{seed.statText}</b>
        ),
      renderChart: () =>
        seed.chart ? (
          renderCompactCardChart(seed.chart)
        ) : seed.meters ? (
          <V8Meters tight rows={[...seed.meters]} />
        ) : null,
      detailCols: seed.detailCols,
      detailRows: seed.detailRows,
    }),
  );

  return {
    ...baseRoom,
    cardPage: targetPage,
    title: blueprint.title,
    accent: railAccent,
    softBg: `${railAccent}22`,
    brief: <>{blueprint.brief}</>,
    modules: mods,
    defaults: mods.map((m) => m.card.key),
    registry: cardRegistry(targetPage, mods),
  };
}
