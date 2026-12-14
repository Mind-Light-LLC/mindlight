/**
 * Memory as one page of workspace cards, behind `memory.card_grid`: one card per thing a
 * nonprofit must keep over time, each saying when it was true and where it came from.
 * It draws on the same `WorkspaceCardPage`, `CardFrame` and `CardPopup` as every card
 * page, in Home's gold. The layout is fixed in code: there is no Arrange and nothing is
 * saved, because the saved layout table has no Memory page.
 */
import { useMemo, useState, type CSSProperties } from 'react';
import { Download, Upload } from 'lucide-react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { workspaceAccentVars } from '@features/phil';
import { WorkspaceCardPage, cardRegistry, v8Faces } from '@features/widgets';
import type {
  CardLayoutStore,
  CardModule,
  CardRegistry,
  CardViewer,
  LayoutSeed,
} from '@features/widgets';
import { useMlScene } from '@hooks/useMlScene';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import {
  BOARD_AND_TEAM_CARD,
  PROGRAMS_CARD,
  WHO_WE_ARE_CARD,
  YEARLY_NUMBERS_CARD,
} from './cards/core/coreCards';
import {
  FILES_AND_UPLOADS_CARD,
  FUNDERS_AND_GRANTS_CARD,
  RESULTS_AND_STORIES_CARD,
} from './cards/evidence';
import { HOUSE_RULES_CARD, PHIL_WANTS_TO_SAVE_CARD } from './cards/governance';
import { plural, programsFace, teamFace, whoFace, yearlyFace } from './memoryFaces';
import {
  MemoryPageDataProvider,
  useMemoryPageData,
  useMemoryPageReads,
  type MemoryPageData,
} from './memoryPageData';
import {
  buildModuleAskPhilDraft,
  openMemorySidePortalDraft,
} from './workbench/memorySidePortalBridge';
import titledStyles from './memoryTitledPage.module.css';

export const MEMORY_CARD_MODULES: readonly CardModule[] = [
  PHIL_WANTS_TO_SAVE_CARD,
  FILES_AND_UPLOADS_CARD,
  WHO_WE_ARE_CARD,
  YEARLY_NUMBERS_CARD,
  PROGRAMS_CARD,
  BOARD_AND_TEAM_CARD,
  FUNDERS_AND_GRANTS_CARD,
  RESULTS_AND_STORIES_CARD,
  HOUSE_RULES_CARD,
];

/** Every card, in the order above, at its one fixed size. */
export const MEMORY_SEEDS: readonly LayoutSeed[] = MEMORY_CARD_MODULES.map(
  (module) => module.card.key,
);

/** Memory carries Home's card chrome without persisting anything under Home. */
export function memoryCardRegistry(): CardRegistry {
  return cardRegistry('home', MEMORY_CARD_MODULES);
}

export interface MemoryCardPageProps {
  nonprofitId: string;
  /** Opens a workspace page. Memory closes when another page opens. */
  setActiveTab: (tabId: string) => void;
  /** Opens the Files window to add a file. */
  onAddFile: () => void;
}

/** The layout is the order in code. Nothing is read back and nothing is stored. */
const FIXED_LAYOUT: CardLayoutStore = {
  load: () => Promise.resolve([]),
  save: () => Promise.resolve(),
};

/**
 * Set, it turns off the custom card views a titled page loads, which belong to the real
 * Home page. The Build with Phil tray it feeds is drawn only while arranging, never here.
 */
const NO_CUSTOM_VIEWS = (): void => undefined;

export function askPhilAbout(
  module: CardModule,
  data?: Pick<MemoryPageData, 'org' | 'programs' | 'team' | 'now'>,
): void {
  const prompt = `What do we have on record for ${module.card.title}, and is anything out of date or missing?`;
  window.dispatchEvent(new CustomEvent('open-phil', { detail: { prompt } }));
  const draft = buildModuleAskPhilDraft({
    cardKey: module.card.key,
    cardTitle: module.card.title,
    org: data?.org.value ?? null,
    programs: data?.programs.value ?? [],
    team: data?.team.value ?? [],
    now: data?.now,
  });
  openMemorySidePortalDraft(draft);
}

/** The one-line summary under the title, in the lit-orb brief. */
function MemoryBrief() {
  const data = useMemoryPageData();
  const reads = [data.org, data.programs, data.team];
  if (reads.some((read) => read.state === 'loading')) {
    return <span data-testid="memory-brief">Reading what your organization knows.</span>;
  }
  const who = whoFace(data.org.value, data.now);
  const yearly = yearlyFace(data.org.value, data.now);
  const built = [who, yearly, programsFace(data.programs.value), teamFace(data.team.value)];
  const filled = built.filter((face) => face !== null).length;
  const due = [who?.chip, yearly?.chip].filter(Boolean).length;
  const failed = reads.some((read) => read.state === 'failed');
  return (
    <span data-testid="memory-brief">
      {due > 0 ? (
        <>
          <b>{`${due} ${plural(due, 'thing needs', 'things need')} a look.`}</b>{' '}
        </>
      ) : null}
      <b>{`${filled} of ${MEMORY_CARD_MODULES.length}`}</b> parts of your record are filled in.
      {failed ? ' Part of it could not load right now.' : ''}
    </span>
  );
}

function MemoryTools({ onUpload }: { onUpload: () => void }) {
  const { download } = useMemoryPageData();
  return (
    <>
      <button
        type="button"
        className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
        data-testid="memory-add-file"
        onClick={onUpload}
      >
        <Upload size={15} aria-hidden="true" /> Upload
      </button>
      <button
        type="button"
        className={v8Faces.v8Btn}
        data-testid="memory-download"
        disabled={download.busy}
        onClick={download.run}
      >
        <Download size={15} aria-hidden="true" /> {download.busy ? 'Preparing' : 'Download'}
      </button>
      {download.error ? (
        <span role="alert" className={v8Faces.s}>
          {download.error}
        </span>
      ) : null}
    </>
  );
}

export default function MemoryCardPage(p: MemoryCardPageProps) {
  const { userRole, expandedStencilV8Enabled } = useWorkspace() as {
    userRole?: unknown;
    expandedStencilV8Enabled?: boolean;
  };
  const role = typeof userRole === 'string' ? userRole : null;
  const viewer = useMemo<CardViewer>(() => ({ tier: getTeamRoleTier(role), role }), [role]);
  const registry = useMemo(() => memoryCardRegistry(), []);
  const [openCard, setOpenCard] = useState<string | null>(null);
  const data = useMemoryPageReads(p.nonprofitId, p.setActiveTab, p.onAddFile);
  const scene = useMlScene();
  return (
    <div
      className={titledStyles.titledGold}
      data-testid="memory-card-page"
      data-titled-gold-page="true"
      style={workspaceAccentVars('home', scene) as unknown as CSSProperties}
    >
      <MemoryPageDataProvider value={data}>
        <WorkspaceCardPage
          registry={registry}
          defaults={MEMORY_SEEDS}
          store={FIXED_LAYOUT}
          orgKey={p.nonprofitId}
          viewer={viewer}
          label="Memory cards"
          openCard={openCard}
          onOpenCardChange={setOpenCard}
          onAskPhil={(mod) => askPhilAbout(mod, data)}
          arranging={false}
          onBuildWithPhil={NO_CUSTOM_VIEWS}
          expandedStencil={expandedStencilV8Enabled}
          title="Memory"
          subtitle="What your organization knows, your stored files and connections, and when each fact was true."
          headerTools={<MemoryTools onUpload={p.onAddFile} />}
          brief={<MemoryBrief />}
        />
      </MemoryPageDataProvider>
    </div>
  );
}
