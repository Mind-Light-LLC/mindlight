import React, { useCallback, useMemo, useState } from 'react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { orgLocalDate } from '@lib/orgLocalDate';
import { typography } from '@styles/tokens';
import { AboutNarrativeCard } from './AboutNarrativeCard';
import { BokEntityPane } from './BokEntityPane';
import { BokEntitySection } from './BokEntitySection';
import { BokCitedFactsGrid } from './BokFactSection';
import { findBokEntity } from './bokEntities';
import { OrgInfobox } from './OrgInfobox';
import { useBodyOfKnowledge } from './useBodyOfKnowledge';
import type { BokFact } from './bokSections';
import { buildBokMarkdown, bokMarkdownFilename } from './export/bokMarkdown';
import { downloadBokPdf } from './export/bokPdf';
import { ExportMenu } from './export/ExportMenu';
import { triggerDownload } from '@lib/export/pdfHelpers';
import { hubForgetMemory, hubSaveMemoryCorrection } from '../hubMutations';
import { HUB_TOKENS, hubKickerStyle, hubPanelStyle } from '../knowledgeHubTokens';
import type { KnowledgeHubWorkspaceFilter } from '../useKnowledgeHubController';
import type { MemoryEntry, TeamMember } from '../types';
import { mediaUp } from '@styles/breakpoints';

export interface BodyOfKnowledgeTabProps {
  isOpen: boolean;
  nonprofitId: string;
  canManage: boolean;
  team: TeamMember[];
  currentUserId: string | null;
  currentMember: TeamMember | null;
  onExportJsonLd?: () => void;
  workspaceFilter?: KnowledgeHubWorkspaceFilter | null;
}

const SOURCE_LABELS: Partial<Record<BokFact['source'], string>> = {
  funding: 'Finances workspace',
  mission_ledger: 'Organization profile',
  programs: 'Programs workspace',
  team: 'Team roster',
  grants: 'Grants workspace',
};

const USED_IN_BY_SECTION: Record<string, string> = {
  programs: 'Grant narratives, program summaries, and impact reports',
  people: 'Routing, sign-offs, and staff introductions',
  funding: 'Funder packets, budgets, and financial summaries',
};

function matchesBokWorkspace(
  sectionId: string,
  filter: KnowledgeHubWorkspaceFilter | null | undefined,
): boolean {
  if (!filter) return true;
  if (filter === 'programs') return sectionId === 'programs';
  if (filter === 'grants' || filter === 'finances' || filter === 'donors')
    return sectionId === 'funding' || sectionId === 'identity';
  if (filter === 'unfiled') return sectionId === 'working' || sectionId === 'people';
  return true;
}

const WIDE_QUERY = mediaUp('md');

function mediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(WIDE_QUERY);
}

function useIsWide(): boolean {
  const [wide, setWide] = React.useState(() => mediaQuery()?.matches ?? true);
  React.useEffect(() => {
    const mql = mediaQuery();
    if (!mql) return () => {};
    const onChange = (event: MediaQueryListEvent) => setWide(event.matches);
    setWide(mql.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, []);
  return wide;
}

function memoriesForEntity(memoryIds: string[], entries: MemoryEntry[]): MemoryEntry[] {
  const want = new Set(memoryIds);
  return entries.filter((entry) => want.has(entry.id));
}

export function BodyOfKnowledgeTab({
  isOpen,
  nonprofitId,
  canManage,
  team,
  currentUserId,
  currentMember,
  onExportJsonLd,
  workspaceFilter = null,
}: BodyOfKnowledgeTabProps) {
  const model = useBodyOfKnowledge({ isOpen, nonprofitId, team });
  const wide = useIsWide();
  const { profile, entitySections } = model;
  const orgName = profile.name;
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visibleSections = useMemo(
    () => model.sections.filter((s) => matchesBokWorkspace(s.id, workspaceFilter)),
    [model.sections, workspaceFilter],
  );
  const visibleEntitySections = useMemo(
    () => entitySections.filter((s) => matchesBokWorkspace(s.id, workspaceFilter)),
    [entitySections, workspaceFilter],
  );
  const citedFacts = useMemo(() => {
    const liveLabels = new Set(
      visibleSections
        .flatMap((s) => s.facts)
        .filter((f) => f.source !== 'memory' && f.label)
        .map((f) => f.label!.toLowerCase().trim()),
    );
    return visibleSections
      .flatMap((section) =>
        section.facts
          .filter((fact) => {
            if (fact.source !== 'memory') return true;
            const createdMatch =
              /^The program ["“](.+?)["”] was created on \d{4}-\d{2}-\d{2}\.?$/i.exec(
                fact.value.trim(),
              );
            if (createdMatch && liveLabels.has(createdMatch[1].toLowerCase().trim())) {
              return false;
            }
            return true;
          })
          .map((fact) => {
            const baseSource = SOURCE_LABELS[fact.source] ?? 'Organization profile';
            const attrParts = [
              fact.updatedByName ? `Updated by ${fact.updatedByName}` : null,
              fact.channelLabel ?? null,
            ].filter(Boolean);
            return {
              key: `${section.id}-${fact.label}`,
              domainKey:
                fact.source === 'mission_ledger' || fact.source === 'memory'
                  ? section.id
                  : fact.source,
              label: fact.label || section.heading,
              value: fact.value,
              usedIn:
                USED_IN_BY_SECTION[section.id] ??
                'Grant applications, board packets, and answers in chat',
              sourceLabel: attrParts.length > 0 ? attrParts.join(' ') : baseSource,
              isLive: Boolean(SOURCE_LABELS[fact.source]),
            };
          }),
      )
      .slice(0, 8);
  }, [visibleSections]);
  const totalFactCount = useMemo(
    () => visibleSections.reduce((sum, s) => sum + s.facts.length, 0),
    [visibleSections],
  );

  const selected = findBokEntity(entitySections, selectedId);
  const selectedMemories = selected
    ? memoriesForEntity(selected.memoryIds, model.approvedEntries)
    : [];

  const handleCorrectFact = useCallback(
    async (memoryId: string, _entityVersion: number | null, nextContent: string) => {
      const entry = model.approvedEntries.find((candidate) => candidate.id === memoryId);
      if (!entry) return;
      await hubSaveMemoryCorrection({
        entry,
        nextContent,
        nonprofitId,
        currentUserId,
        currentMember,
        canManage,
        reload: model.reload,
        resetEditing: () => {},
      });
    },
    [model.approvedEntries, model.reload, nonprofitId, currentUserId, currentMember, canManage],
  );

  const handleForgetFact = useCallback(
    async (memoryId: string) => {
      await hubForgetMemory({ id: memoryId, entries: model.approvedEntries, reload: model.reload });
      setSelectedId((current) => (current === `note:${memoryId}` ? null : current));
    },
    [model.approvedEntries, model.reload],
  );

  const exportInput = () => ({
    orgName,
    aboutContent: model.document?.content ?? null,
    sections: model.sections,
    generatedAt: orgLocalDate(),
  });

  const hasAnyEntity = visibleEntitySections.some((section) => section.entities.length > 0);
  const hasInfobox = Boolean(profile.name) || profile.infobox.length > 0;
  const showRoster = wide || !selected;
  const paneOnNarrow = Boolean(selected) && !wide;

  if (model.error) {
    return <SurfaceState state="error" message={model.error} retry={() => void model.reload()} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={hubKickerStyle}>The story you share · {totalFactCount} facts</span>
          <span style={{ fontSize: typography.xs, color: HUB_TOKENS.muted }}>
            every answer Phil gives cites one of these
          </span>
        </div>
        <ExportMenu
          disabled={model.loading || model.documentLoading || Boolean(model.documentError)}
          onExportMarkdown={() => {
            const input = exportInput();
            triggerDownload(buildBokMarkdown(input), bokMarkdownFilename(orgName), 'text/markdown');
          }}
          onExportPdf={() => downloadBokPdf(exportInput())}
          onExportJsonLd={onExportJsonLd ?? (() => {})}
        />
      </div>

      {!paneOnNarrow ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: wide && hasInfobox ? 'minmax(0, 1fr) minmax(0, 16rem)' : '1fr',
            gap: '1rem',
            alignItems: 'start',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
              order: wide ? 0 : 1,
              minWidth: 0,
            }}
          >
            {orgName ? (
              <header style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: typography.serif,
                    fontSize: typography.xl,
                    fontWeight: typography.bold,
                    color: HUB_TOKENS.ink,
                    lineHeight: 1.15,
                    letterSpacing: '-0.01em',
                  }}
                >
                  {orgName}
                </h2>
                {profile.lede ? (
                  <p
                    style={{
                      margin: 0,
                      fontSize: typography.base,
                      color: HUB_TOKENS.ink,
                      lineHeight: typography.loose,
                    }}
                  >
                    {profile.lede}
                  </p>
                ) : null}
              </header>
            ) : null}

            {model.documentError ? (
              <SurfaceState
                state="error"
                message={model.documentError}
                retry={() => void model.reloadDocument()}
              />
            ) : (
              <AboutNarrativeCard
                nonprofitId={nonprofitId}
                canManage={canManage && !model.documentLoading}
                document={model.document}
                loading={model.documentLoading}
                onReload={model.reloadDocument}
              />
            )}
          </div>
          <div style={{ order: wide ? 1 : 0, minWidth: 0 }}>
            <OrgInfobox profile={profile} />
          </div>
        </div>
      ) : null}

      {!model.loading && citedFacts.length > 0 ? (
        <BokCitedFactsGrid facts={citedFacts} wide={wide} />
      ) : null}

      {model.loading ? (
        <div style={{ padding: '2.5rem 0', textAlign: 'center', color: HUB_TOKENS.muted }}>
          Gathering your organizational knowledge.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(17rem, 21rem)' : '1fr',
            gap: '1rem',
            alignItems: 'start',
          }}
        >
          {showRoster ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', minWidth: 0 }}>
              {visibleEntitySections.map((section) => (
                <BokEntitySection
                  key={section.id}
                  section={section}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                />
              ))}
            </div>
          ) : null}

          <div style={{ minWidth: 0, position: wide ? 'sticky' : 'static', top: 0 }}>
            {selected ? (
              <BokEntityPane
                entity={selected}
                memories={selectedMemories}
                canManage={canManage}
                onBack={wide ? undefined : () => setSelectedId(null)}
                onCorrectFact={handleCorrectFact}
                onForgetFact={handleForgetFact}
              />
            ) : wide ? (
              <aside aria-label="Organizational memory" style={hubPanelStyle}>
                <p style={hubKickerStyle}>Organizational memory</p>
                <p
                  style={{
                    margin: 0,
                    fontFamily: typography.serif,
                    fontSize: typography.lg,
                    fontWeight: typography.bold,
                    color: HUB_TOKENS.ink,
                    lineHeight: 1.25,
                  }}
                >
                  Pick a person, a program, or a note.
                </p>
                <p
                  style={{
                    margin: 0,
                    fontSize: typography.sm,
                    color: HUB_TOKENS.muted,
                    lineHeight: 1.5,
                  }}
                >
                  What we remember about them shows here.
                </p>
              </aside>
            ) : null}
          </div>
        </div>
      )}

      {!model.loading && !hasAnyEntity ? (
        <div style={{ padding: '1rem 0', textAlign: 'center', color: HUB_TOKENS.muted }}>
          As you record programs, funding, and conversations with Phil, this page fills in on its
          own.
        </div>
      ) : null}
    </div>
  );
}
