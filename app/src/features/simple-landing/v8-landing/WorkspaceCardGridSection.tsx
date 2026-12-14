import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { WorkspaceStakeholderKind } from '@api';
import secStyles from './landingSections.module.css';
import shellStyles from './landingShell.module.css';
import {
  STAGE_FRAME_STYLE,
  STAGE_PLAY_BTN_STYLE,
  STAGE_TOP_BAR_STYLE,
} from './embeddedStageStyles';
import { StakeholderShowcaseBar } from './StakeholderShowcaseBar';
import { COMMUNITY_ROOM_TABS, type V8RoomTabId } from './workspaceGridTypes';

/* eslint-disable no-restricted-syntax -- lazy-load actual workspace shell & stakeholder showcase out of eager landing hero chunk */
const EmbeddedActualWorkspace = React.lazy(() =>
  import('./EmbeddedActualWorkspace').then((m) => ({ default: m.EmbeddedActualWorkspace })),
);
const StakeholderShowcaseStage = React.lazy(() =>
  import('./StakeholderShowcaseStage').then((m) => ({ default: m.StakeholderShowcaseStage })),
);
/* eslint-enable no-restricted-syntax */

export function WorkspaceCardGridSection({
  reducedMotion,
}: {
  reducedMotion: boolean;
}): JSX.Element {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  const [activeRole, setActiveRole] = useState<WorkspaceStakeholderKind>('nonprofit');
  const [activeIdx, setActiveIdx] = useState(0);
  const [cyclePlaying, setCyclePlaying] = useState(!reducedMotion);
  const [tookOver, setTookOver] = useState(false);
  const [demoBeat, setDemoBeat] = useState(0);
  const [approvedKeys, setApprovedKeys] = useState<Set<string>>(() => new Set());
  const [customPromptsByTab, setCustomPromptsByTab] = useState<Record<string, readonly string[]>>(
    {},
  );
  const [philReplyOpen, setPhilReplyOpen] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeTabMeta = COMMUNITY_ROOM_TABS[activeIdx] ?? COMMUNITY_ROOM_TABS[0];
  const isPlayingDemo =
    activeRole === 'nonprofit' && !reducedMotion && cyclePlaying && !tookOver && inView;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setInView(true);
      },
      { threshold: 0.12 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const takeOver = useCallback(() => {
    setTookOver(true);
    setCyclePlaying(false);
  }, []);

  const addCustomCard = useCallback((tabId: V8RoomTabId, label: string) => {
    setCustomPromptsByTab((prev) => {
      const cur = prev[tabId] ?? [];
      return cur.includes(label) ? prev : { ...prev, [tabId]: [...cur, label] };
    });
  }, []);

  useEffect(() => {
    if (!isPlayingDemo) return undefined;
    setDemoBeat(0);
    setPhilReplyOpen(false);
    const { walkthrough, tabId } = activeTabMeta;

    const tBeat1 = setTimeout(() => setDemoBeat(1), 1200);
    const tBeat2 = setTimeout(() => {
      setDemoBeat(2);
      if (walkthrough.beat2Kind === 'approve') {
        setApprovedKeys((prev) => new Set(prev).add(walkthrough.targetCardKey));
      } else if (walkthrough.beat2Kind === 'phil-ask') {
        setPhilReplyOpen(true);
      } else {
        addCustomCard(tabId, 'Cold-Storage Temperature Check');
      }
    }, 3400);
    const tBeat3 = setTimeout(() => {
      setDemoBeat(3);
      setPhilReplyOpen(false);
    }, 5500);
    const tAdvance = setTimeout(
      () => setActiveIdx((prev) => (prev + 1) % COMMUNITY_ROOM_TABS.length),
      6800,
    );

    return () => {
      clearTimeout(tBeat1);
      clearTimeout(tBeat2);
      clearTimeout(tBeat3);
      clearTimeout(tAdvance);
    };
  }, [activeIdx, activeTabMeta, addCustomCard, isPlayingDemo]);

  const selectRoom = (nextIdx: number, focusTab: boolean) => {
    const normalized = (nextIdx + COMMUNITY_ROOM_TABS.length) % COMMUNITY_ROOM_TABS.length;
    takeOver();
    setPhilReplyOpen(false);
    setActiveIdx(normalized);
    if (focusTab) window.requestAnimationFrame(() => tabRefs.current[normalized]?.focus());
  };

  const togglePlay = () => {
    if (tookOver || !cyclePlaying) {
      setTookOver(false);
      setCyclePlaying(true);
    } else {
      takeOver();
    }
  };

  const liveStatus = isPlayingDemo
    ? demoBeat === 1
      ? activeTabMeta.walkthrough.inspectLabel
      : demoBeat === 2
        ? activeTabMeta.walkthrough.actLabel
        : demoBeat >= 3
          ? 'Switching room'
          : `Viewing ${activeTabMeta.tabLabel}`
    : 'Interactive mode';

  return (
    <section
      ref={sectionRef}
      id="sec-workspace"
      tabIndex={-1}
      data-draw-section="true"
      className={`${shellStyles.sectionWrapCompact} ${secStyles.v8SurfaceMorning}`}
    >
      <div className={shellStyles.sectionContainerCompact}>
        <div style={STAGE_FRAME_STYLE}>
          <StakeholderShowcaseBar
            activeRole={activeRole}
            onSelectRole={(nextRole) => {
              if (nextRole !== 'nonprofit') takeOver();
              setActiveRole(nextRole);
            }}
          />

          {activeRole === 'nonprofit' ? (
            <>
              <div style={STAGE_TOP_BAR_STYLE}>
                <button
                  type="button"
                  aria-label={`${cyclePlaying && !tookOver ? 'Pause' : 'Resume'} ${activeTabMeta.tabLabel} walkthrough`}
                  style={STAGE_PLAY_BTN_STYLE}
                  onClick={togglePlay}
                >
                  {cyclePlaying && !tookOver ? (
                    <Pause size={12} aria-hidden="true" />
                  ) : (
                    <Play size={12} aria-hidden="true" />
                  )}
                  <span>{activeTabMeta.tabLabel}</span>
                </button>

                <div
                  role="tablist"
                  aria-label="Workspace rooms"
                  style={{
                    flex: 1,
                    minWidth: 140,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                    gap: 6,
                  }}
                >
                  {COMMUNITY_ROOM_TABS.map((room, idx) => {
                    const fillPct =
                      idx < activeIdx
                        ? 100
                        : idx > activeIdx
                          ? 0
                          : Math.min(100, (demoBeat + 1) * 25);
                    return (
                      <button
                        key={room.tabId}
                        ref={(el) => {
                          tabRefs.current[idx] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={idx === activeIdx}
                        aria-label={room.tabLabel}
                        onClick={() => selectRoom(idx, false)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowRight') {
                            e.preventDefault();
                            selectRoom(idx + 1, true);
                          } else if (e.key === 'ArrowLeft') {
                            e.preventDefault();
                            selectRoom(idx - 1, true);
                          }
                        }}
                        style={{
                          height: 4,
                          borderRadius: 999,
                          background: 'rgba(255, 255, 255, 0.16)',
                          overflow: 'hidden',
                          border: 0,
                          padding: 0,
                          cursor: 'pointer',
                        }}
                      >
                        <span className={shellStyles.srOnly}>{room.tabLabel}</span>
                        <span
                          style={{
                            display: 'block',
                            height: '100%',
                            borderRadius: 999,
                            width: `${fillPct}%`,
                            background: room.accent,
                            transition: 'width 220ms linear',
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: '#e4e4e7',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: activeTabMeta.accent,
                    }}
                    aria-hidden="true"
                  />
                  <span>{liveStatus}</span>
                </div>
              </div>

              <div role="tabpanel">
                <Suspense
                  fallback={
                    <div
                      style={{
                        height: 680,
                        borderRadius: 20,
                        background: '#faf6ea',
                        display: 'grid',
                        placeItems: 'center',
                        color: '#52525b',
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      Loading Oak Street Community Center workspace...
                    </div>
                  }
                >
                  <EmbeddedActualWorkspace
                    activeIdx={activeIdx}
                    demoBeat={demoBeat}
                    demoPlaying={isPlayingDemo}
                    approvedKeys={approvedKeys}
                    customPromptsByTab={customPromptsByTab}
                    philReplyOpen={philReplyOpen}
                    onSelectRoomIdx={(idx) => selectRoom(idx, false)}
                    onTakeOver={takeOver}
                    onApproveCard={(key) => setApprovedKeys((prev) => new Set(prev).add(key))}
                    onBuildCustomCard={addCustomCard}
                    onTogglePhilReply={setPhilReplyOpen}
                  />
                </Suspense>
              </div>
            </>
          ) : (
            <div role="tabpanel">
              <Suspense
                fallback={
                  <div
                    style={{
                      height: 640,
                      borderRadius: 20,
                      background: '#faf9f6',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#09090b',
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    Loading stakeholder workspace...
                  </div>
                }
              >
                <StakeholderShowcaseStage role={activeRole} />
              </Suspense>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
