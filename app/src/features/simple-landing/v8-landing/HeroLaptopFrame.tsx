import React, { Suspense, useCallback, useEffect, useState } from 'react';
import styles from './heroDevices.module.css';
import type { AudienceRoleKey } from './positionPersonasData';
import { COMMUNITY_ROOM_TABS, type V8RoomTabId } from './workspaceGridTypes';

/* eslint-disable no-restricted-syntax -- lazy-load full embedded workspace shell out of initial hero chunk */
const EmbeddedActualWorkspace = React.lazy(() =>
  import('./EmbeddedActualWorkspace').then((m) => ({ default: m.EmbeddedActualWorkspace })),
);
/* eslint-enable no-restricted-syntax */

export interface HeroLaptopFrameProps {
  roleKey: AudienceRoleKey;
  syncedRoomIdx?: number;
  reducedMotion?: boolean;
  demoActive?: boolean;
  closed?: boolean;
  reopening?: boolean;
  disciplineAccent?: string;
  disciplineSoftBg?: string;
  onActiveRoomChange?: (idx: number) => void;
}

export function HeroLaptopFrame({
  roleKey,
  syncedRoomIdx,
  reducedMotion = false,
  demoActive = true,
  closed = false,
  reopening = false,
  disciplineAccent,
  disciplineSoftBg,
  onActiveRoomChange,
}: HeroLaptopFrameProps): JSX.Element {
  // All user types share the same unified Mind Light workspace.
  const [activeRoomIdx, setActiveRoomIdx] = useState(syncedRoomIdx ?? 0);
  const [demoBeat, setDemoBeat] = useState(0);
  const [tookOver, setTookOver] = useState(false);
  const [approvedKeys, setApprovedKeys] = useState<Set<string>>(() => new Set());
  const [customPromptsByTab, setCustomPromptsByTab] = useState<Record<string, readonly string[]>>(
    {},
  );
  const [philReplyOpen, setPhilReplyOpen] = useState(false);

  // Sync the workspace room when an explicit room index is passed (e.g. from callout click or carousel).
  useEffect(() => {
    if (typeof syncedRoomIdx === 'number') {
      setActiveRoomIdx(syncedRoomIdx);
    }
  }, [syncedRoomIdx]);

  // Reset manual takeover when the user activates laptop focus so live work starts smoothly.
  useEffect(() => {
    if (demoActive) {
      setTookOver(false);
    }
  }, [demoActive, roleKey]);

  const isPlayingDemo = demoActive && !reducedMotion && !tookOver;

  const addCustomCard = useCallback((tabId: V8RoomTabId, label: string) => {
    setCustomPromptsByTab((prev) => {
      const cur = prev[tabId] ?? [];
      return cur.includes(label) ? prev : { ...prev, [tabId]: [...cur, label] };
    });
  }, []);

  // Keep live work moving through the workspace until the visitor clicks to take over.
  useEffect(() => {
    if (!isPlayingDemo) return undefined;
    const roomMeta = COMMUNITY_ROOM_TABS[activeRoomIdx] ?? COMMUNITY_ROOM_TABS[0];
    setDemoBeat(0);
    setPhilReplyOpen(false);

    const tBeat1 = window.setTimeout(() => setDemoBeat(1), 1600);
    const tBeat2 = window.setTimeout(() => {
      setDemoBeat(2);
      if (roomMeta.walkthrough.beat2Kind === 'approve') {
        setApprovedKeys((prev) => new Set(prev).add(roomMeta.walkthrough.targetCardKey));
      } else if (roomMeta.walkthrough.beat2Kind === 'phil-ask') {
        setPhilReplyOpen(true);
      } else {
        addCustomCard(roomMeta.tabId, 'Cold-Storage Temperature Check');
      }
    }, 4600);
    const tBeat3 = window.setTimeout(() => {
      setDemoBeat(3);
      setPhilReplyOpen(false);
    }, 8800);
    // Continue cycling through rooms so the Phil + computer walkthrough runs for 45s+
    const tNextRoom = window.setTimeout(() => {
      const nextIdx = (activeRoomIdx + 1) % 4;
      setActiveRoomIdx(nextIdx);
      onActiveRoomChange?.(nextIdx);
    }, 11500);

    return () => {
      window.clearTimeout(tBeat1);
      window.clearTimeout(tBeat2);
      window.clearTimeout(tBeat3);
      window.clearTimeout(tNextRoom);
    };
  }, [activeRoomIdx, addCustomCard, isPlayingDemo, onActiveRoomChange]);

  return (
    <div
      className={styles.laptopWrap}
      data-testid="hero-laptop"
      data-laptop-role={roleKey}
      data-laptop-closed={closed ? 'true' : 'false'}
    >
      <div
        className={`${styles.laptopBezel} ${closed ? styles.laptopBezelClosed : ''} ${
          reopening ? styles.laptopBezelReopening : ''
        }`}
      >
        <div className={styles.laptopLidBack} aria-hidden="true" />
        <div className={styles.laptopScreenViewport}>
          <div
            className={`${styles.laptopScreenSleepVeil} ${
              closed ? styles.laptopScreenSleepVeilOn : ''
            }`}
            aria-hidden="true"
          />
          <div className={styles.laptopScreenInner}>
            <div key={roleKey} className={styles.workspaceCrossfade}>
              <Suspense
                fallback={
                  <div
                    style={{
                      height: 680,
                      background: '#faf6ea',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#52525b',
                      fontSize: 14,
                      fontWeight: 600,
                    }}
                  >
                    Loading Mind Light workspace...
                  </div>
                }
              >
                <EmbeddedActualWorkspace
                  stakeholderRole={roleKey}
                  disciplineAccent={disciplineAccent}
                  disciplineSoftBg={disciplineSoftBg}
                  activeIdx={activeRoomIdx}
                  demoBeat={demoBeat}
                  demoPlaying={isPlayingDemo}
                  approvedKeys={approvedKeys}
                  customPromptsByTab={customPromptsByTab}
                  philReplyOpen={philReplyOpen}
                  onSelectRoomIdx={(idx) => {
                    setTookOver(true);
                    setPhilReplyOpen(false);
                    setActiveRoomIdx(idx);
                    onActiveRoomChange?.(idx);
                  }}
                  onTakeOver={() => setTookOver(true)}
                  onApproveCard={(key) => setApprovedKeys((prev) => new Set(prev).add(key))}
                  onBuildCustomCard={addCustomCard}
                  onTogglePhilReply={setPhilReplyOpen}
                />
              </Suspense>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.laptopBase} aria-hidden="true">
        <div className={styles.laptopThumbNotch} />
      </div>
    </div>
  );
}
