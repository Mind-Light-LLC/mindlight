import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { WorkspaceDataProvider } from '@contexts/WorkspaceDataContext';
import { V8SceneRail } from '@features/dashboard';
import { WorkspacePhilSignalsProvider, workspaceAccentVars } from '@features/phil';
import {
  WorkspaceCardPage,
  cardRegistry,
  cardSize as s,
  createLocalCardLayoutStore,
} from '@features/widgets';
import type { CardModule, LayoutSeed } from '@features/widgets';
import { DemoApprovalProvider, makeCommunityCard } from './communityCenterCardFactory';
import { FINANCES_ROOM_SPEC } from './communityCenterFinances';
import { DONORS_ROOM_SPEC, GRANTS_ROOM_SPEC } from './communityCenterGrantsDonors';
import { HOME_ROOM_SPEC } from './communityCenterHomeFinances';
import { COMPLIANCE_ROOM_SPEC, EVENTS_ROOM_SPEC } from './communityCenterEventsCompliance';
import { PROGRAMS_ROOM_SPEC } from './communityCenterProgramsOps';
import {
  EMBEDDED_CLEAN_PREVIEW_CSS,
  EMBEDDED_MAIN_SCROLL_STYLE,
  EMBEDDED_SHELL_STYLE,
  EMBEDDED_WORKSPACE_BASE_CSS,
} from './embeddedStageStyles';
import { EmbeddedAgentActivityStrip } from './EmbeddedAgentActivityStrip';
import { EmbeddedStageOverlays, type InfoModalKind } from './EmbeddedStageOverlays';
import type { AudienceRoleKey } from './positionPersonasData';
import { resolveRoomAgentWorker } from './stakeholderAgentActivity';
import { StakeholderWorkspaceRail } from './StakeholderWorkspaceRail';
import { buildStakeholderSubRoom } from './stakeholderSubRooms';
import { getStakeholderWorkspaceProfile } from './stakeholderWorkspacesData';
import type { CommunityRoomSpec, V8RoomTabId } from './workspaceGridTypes';

const ROOM_SPECS: ReadonlyArray<CommunityRoomSpec> = [
  HOME_ROOM_SPEC,
  FINANCES_ROOM_SPEC,
  GRANTS_ROOM_SPEC,
  DONORS_ROOM_SPEC,
  PROGRAMS_ROOM_SPEC,
  EVENTS_ROOM_SPEC,
  COMPLIANCE_ROOM_SPEC,
];

const OAK_STREET_NONPROFIT = {
  id: '',
  name: 'Oak Street Community Center',
  city: 'Oakland',
  state: 'CA',
  logo_url: '/images/mind-light-mark-black.png',
};

const EMPTY_ROWS: never[] = [];
const OWNER_VIEWER = { tier: 0, role: 'owner' } as const;
const NOOP = () => undefined;

function createEmbeddedCardStore() {
  const base = createLocalCardLayoutStore(memoryStorage);
  return {
    ...base,
    peek: (scope: Parameters<NonNullable<typeof base.peek>>[0]) => base.peek?.(scope) ?? [],
  };
}

function buildCustomPhilCard(room: CommunityRoomSpec, label: string, idx: number): CardModule {
  return makeCommunityCard({
    key: `custom-phil-${idx + 1}`,
    title: label,
    page: room.cardPage,
    group: 'programs',
    icon: Sparkles,
    defaultSize: s(2, 1),
    presets: [s(1, 1), s(2, 1)],
    pill: 'Staged preview',
    approvable: true,
    sub: 'Custom widget composed by Phil from closed V8 parts.',
    sentence: `${label} staged for human sign-off.`,
    source: 'Composed by Phil from closed V8 parts',
    stencil: {
      kind: 'chart',
      useModel: () => ({
        headline: { display: 'Ready', unit: 'weekly check' },
        status: { label: 'Staged preview', tone: 'warn' as const },
        line: 'Composed by Phil from closed V8 parts.',
        plot: {
          variant: 'meters' as const,
          rows: [
            { id: 'cadence', label: 'Cadence', display: 'Weekly check', value: 100, max: 100 },
            { id: 'autonomy', label: 'Autonomy', display: 'Approve', value: 100, max: 100 },
          ],
        },
        plotLabel: `${label} readiness meters`,
        zeroLine: 'No checks configured yet.',
      }),
    },
    detailCols: ['Component', 'Binding', 'State'],
    detailRows: [['Custom V8 Card', label, 'Staged for approval']],
  });
}

function memoryStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  } as unknown as Storage;
}

export interface EmbeddedActualWorkspaceProps {
  stakeholderRole?: AudienceRoleKey;
  disciplineAccent?: string;
  disciplineSoftBg?: string;
  activeIdx: number;
  demoBeat: number;
  demoPlaying: boolean;
  approvedKeys: ReadonlySet<string>;
  customPromptsByTab: Readonly<Record<string, readonly string[]>>;
  philReplyOpen: boolean;
  hideActivityStrip?: boolean;
  hidePreviewChrome?: boolean;
  onSelectRoomIdx: (idx: number) => void;
  onTakeOver: () => void;
  onApproveCard: (key: string) => void;
  onBuildCustomCard: (tabId: V8RoomTabId, prompt: string) => void;
  onTogglePhilReply: (open: boolean) => void;
}

export function EmbeddedActualWorkspace({
  stakeholderRole = 'staff',
  disciplineAccent,
  disciplineSoftBg,
  activeIdx,
  demoBeat,
  demoPlaying,
  approvedKeys,
  customPromptsByTab,
  philReplyOpen,
  hideActivityStrip = false,
  hidePreviewChrome = false,
  onSelectRoomIdx,
  onTakeOver,
  onApproveCard,
  onBuildCustomCard,
  onTogglePhilReply,
}: EmbeddedActualWorkspaceProps): JSX.Element {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const queryClient = useMemo(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } }),
    [],
  );
  const cardStore = useMemo(() => createEmbeddedCardStore(), []);
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [arranging, setArranging] = useState(false);
  const [infoModal, setInfoModal] = useState<InfoModalKind>(null);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({ x: 340, y: 220 });

  const customProfile =
    stakeholderRole === 'staff' ? null : getStakeholderWorkspaceProfile(stakeholderRole);
  const activeRooms = customProfile ? customProfile.rooms : ROOM_SPECS;
  const baseRoom = activeRooms[activeIdx % activeRooms.length] ?? activeRooms[0];
  const activeRailItem = customProfile
    ? customProfile.railItems[activeIdx % customProfile.railItems.length]
    : null;
  const room = useMemo(() => {
    if (!customProfile || !activeRailItem || activeIdx % customProfile.railItems.length === 0) {
      return baseRoom;
    }
    const subRoom = buildStakeholderSubRoom(
      stakeholderRole,
      activeRailItem.id,
      activeRailItem.accent,
      baseRoom,
    );
    return subRoom ?? baseRoom;
  }, [activeIdx, activeRailItem, baseRoom, customProfile, stakeholderRole]);

  const { mergedRegistry, mergedDefaults } = useMemo(() => {
    const customPrompts = customPromptsByTab[room.tabId] ?? [];
    if (customPrompts.length === 0) {
      return { mergedRegistry: room.registry, mergedDefaults: room.defaults };
    }
    const extraModules = customPrompts.map((label, idx) => buildCustomPhilCard(room, label, idx));
    return {
      mergedRegistry: cardRegistry(room.cardPage, [...room.modules, ...extraModules]),
      mergedDefaults: [...room.defaults, ...extraModules.map((m) => m.card.key)] as LayoutSeed[],
    };
  }, [customPromptsByTab, room]);

  useEffect(() => {
    if (!demoPlaying || !shellRef.current) return;
    let selector = '[data-isl-scene="morning"] input, [data-isl-scene="morning"] button';
    if (demoBeat === 1) selector = '[data-testid="embedded-phil-report-panel"]';
    else if (demoBeat === 2) selector = '[data-demo-report-export="true"]';
    else if (demoBeat >= 3) {
      const nextAnchor = customProfile
        ? customProfile.railItems[(activeIdx + 1) % customProfile.railItems.length]?.id
        : ROOM_SPECS[(activeIdx + 1) % ROOM_SPECS.length]?.tabId;
      if (nextAnchor) selector = `[data-walkthrough-anchor="${nextAnchor}"]`;
    }
    const el = shellRef.current.querySelector<HTMLElement>(selector);
    if (!el) return;
    const hostRect = shellRef.current.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const scaleX =
      shellRef.current.offsetWidth > 0 ? hostRect.width / shellRef.current.offsetWidth : 1;
    const scaleY =
      shellRef.current.offsetHeight > 0 ? hostRect.height / shellRef.current.offsetHeight : 1;
    if (hostRect.width > 0 && elRect.width > 0 && scaleX > 0 && scaleY > 0) {
      setCursorPos({
        x: Math.max(20, Math.round((elRect.left - hostRect.left + elRect.width * 0.55) / scaleX)),
        y: Math.max(20, Math.round((elRect.top - hostRect.top + elRect.height * 0.5) / scaleY)),
      });
    }
  }, [activeIdx, customProfile, demoBeat, demoPlaying, room]);

  const handleRailSelect = (nextTab: string) => {
    const root = nextTab.split(':')[0];
    onTakeOver();
    setOpenCard(null);
    const foundIdx = ROOM_SPECS.findIndex((r) => r.tabId === root);
    if (foundIdx >= 0) onSelectRoomIdx(foundIdx);
  };

  const pendingCount = Math.max(0, 2 - (approvedKeys.has('waiting') ? 1 : 0));
  const inspectedApproved = approvedKeys.has(room.walkthrough.targetCardKey);
  const resolvedAccent = activeRailItem?.accent || room.accent || disciplineAccent || '#059669';
  const resolvedSoftBg = activeRailItem?.accent
    ? `${activeRailItem.accent}22`
    : room.softBg || disciplineSoftBg || 'rgba(5, 150, 105, 0.14)';
  const roomWorker = useMemo(
    () => resolveRoomAgentWorker(stakeholderRole, activeRailItem?.id ?? room.tabId),
    [activeRailItem?.id, room.tabId, stakeholderRole],
  );
  const approvalContext = useMemo(
    () => ({ approvedKeys, onApprove: onApproveCard }),
    [approvedKeys, onApproveCard],
  );
  const railBadges = useMemo(() => ({ donors: 2, grants: pendingCount }), [pendingCount]);

  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceDataProvider
        nonprofit={OAK_STREET_NONPROFIT}
        user={null}
        profile={null}
        team={EMPTY_ROWS}
        events={EMPTY_ROWS}
        donations={EMPTY_ROWS}
        volunteers={EMPTY_ROWS}
        invitations={EMPTY_ROWS}
        rsvps={EMPTY_ROWS}
        tickets={EMPTY_ROWS}
        refresh={NOOP}
      >
        <WorkspacePhilSignalsProvider nonprofitId={null}>
          <DemoApprovalProvider value={approvalContext}>
            <div
              ref={shellRef}
              data-ml-scene="morning"
              data-v8-shell="true"
              data-embedded-preview="true"
              data-preview-clean={hidePreviewChrome ? 'true' : undefined}
              style={{
                ...EMBEDDED_SHELL_STYLE,
                ...workspaceAccentVars(room.tabId, 'morning'),
                ['--ml-color-accent-gold' as string]: resolvedAccent,
                ['--ml-color-accent-gold-soft' as string]: resolvedSoftBg,
                ['--ml-workspace-accent' as string]: resolvedAccent,
                ['--ml-workspace-accent-ink' as string]: resolvedAccent,
                ['--ws-accent' as string]: resolvedAccent,
                ['--ws-accent-soft' as string]: resolvedSoftBg,
                ['--wg-accent' as string]: resolvedAccent,
                ['--wg-accent-ink' as string]: resolvedAccent,
                ['--wg-accent-soft' as string]: resolvedSoftBg,
              }}
            >
              <style>{EMBEDDED_WORKSPACE_BASE_CSS}</style>
              {hidePreviewChrome ? <style>{EMBEDDED_CLEAN_PREVIEW_CSS}</style> : null}
              {customProfile ? (
                <StakeholderWorkspaceRail
                  orgName={customProfile.orgName}
                  orgLocation={customProfile.orgLocation}
                  items={customProfile.railItems}
                  moreItems={customProfile.moreItems}
                  activeIdx={activeIdx % customProfile.railItems.length}
                  onSelectIdx={(idx) => {
                    onTakeOver();
                    setOpenCard(null);
                    onSelectRoomIdx(idx);
                  }}
                  onSelectMore={(moreIdx) => {
                    onTakeOver();
                    const targetMod = room.modules[moreIdx % room.modules.length];
                    if (targetMod) setOpenCard(targetMod.card.key);
                  }}
                  onNewWorkspace={() => {
                    onTakeOver();
                    setInfoModal('new-workspace');
                  }}
                  onOpenMemory={() => {
                    onTakeOver();
                    setInfoModal('memory');
                  }}
                />
              ) : (
                <V8SceneRail
                  activeTab={room.tabId}
                  setActiveTab={handleRailSelect}
                  allowedTabs={null}
                  badges={railBadges}
                  orgId={null}
                  nonprofit={OAK_STREET_NONPROFIT}
                  orgLogoUrl="/images/mind-light-mark-black.png"
                  orgName="Oak Street Community Center"
                  orgLocation="Oakland, CA"
                  onOpenMemory={() => (onTakeOver(), setInfoModal('memory'))}
                  onOpenSettings={() => (onTakeOver(), setInfoModal('settings'))}
                  account={null}
                />
              )}

              <div
                style={
                  hidePreviewChrome
                    ? { ...EMBEDDED_MAIN_SCROLL_STYLE, overflowY: 'hidden', paddingBottom: 24 }
                    : EMBEDDED_MAIN_SCROLL_STYLE
                }
              >
                {!hideActivityStrip && (
                  <EmbeddedAgentActivityStrip
                    worker={roomWorker}
                    accent={resolvedAccent}
                    onJumpToSiblingRoom={(nextIdx) => (
                      onTakeOver(),
                      setOpenCard(null),
                      onSelectRoomIdx(nextIdx)
                    )}
                  />
                )}
                <WorkspaceCardPage
                  embeddedPreview
                  registry={mergedRegistry}
                  defaults={mergedDefaults}
                  store={cardStore}
                  orgKey={`oak-street-${stakeholderRole}-${room.tabId}-${activeIdx}`}
                  viewer={OWNER_VIEWER}
                  label={`${room.title} cards`}
                  title={room.title}
                  subtitle={room.subtitle}
                  freshnessLabel={hidePreviewChrome ? undefined : room.freshnessLabel}
                  brief={room.brief}
                  arranging={arranging}
                  onArrangingChange={(next) => (onTakeOver(), setArranging(next))}
                  openCard={null}
                  onOpenCardChange={(nextKey) => (onTakeOver(), setOpenCard(nextKey))}
                  onBuildWithPhil={(promptText) => {
                    onTakeOver();
                    onBuildCustomCard(room.tabId, promptText.trim() || 'Cold-Storage Check');
                    setArranging(false);
                  }}
                />
              </div>

              <EmbeddedStageOverlays
                stakeholderRole={stakeholderRole}
                room={room}
                demoBeat={demoBeat}
                demoPlaying={demoPlaying}
                arranging={arranging}
                pendingCount={pendingCount}
                inspectedApproved={inspectedApproved}
                philReplyOpen={philReplyOpen}
                cursorPos={cursorPos}
                infoModal={infoModal}
                customMemory={
                  customProfile
                    ? { title: customProfile.memoryTitle, rows: customProfile.memoryRows }
                    : null
                }
                openCardModule={openCard ? (mergedRegistry.modules.get(openCard) ?? null) : null}
                onCloseCard={() => setOpenCard(null)}
                onTakeOver={onTakeOver}
                onApproveCard={onApproveCard}
                onTogglePhilReply={onTogglePhilReply}
                onCloseInfoModal={() => setInfoModal(null)}
                hidePhilBar={false}
              />
            </div>
          </DemoApprovalProvider>
        </WorkspacePhilSignalsProvider>
      </WorkspaceDataProvider>
    </QueryClientProvider>
  );
}
