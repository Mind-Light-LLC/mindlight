import React, { useEffect, useState } from 'react';
import { PhilPillBar } from '@features/phil';
import type { CardModule } from '@features/widgets';
import { EmbeddedPhilReportPanel } from './EmbeddedPhilReportPanel';
import { EMBEDDED_INFO_MODALS, PHIL_LAYER_VARS } from './embeddedStageStyles';
import { InLaptopSheets } from './InLaptopSheets';
import { PHIL_QUICK_REPLIES_BY_ROLE, resolvePhilWorkspaceReply } from './philWorkspaceChatReplies';
import type { AudienceRoleKey } from './positionPersonasData';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export type InfoModalKind = 'memory' | 'settings' | 'new-workspace' | null;

const NOOP = () => undefined;

export interface EmbeddedStageOverlaysProps {
  stakeholderRole?: AudienceRoleKey;
  room: CommunityRoomSpec;
  demoBeat: number;
  demoPlaying: boolean;
  arranging: boolean;
  pendingCount: number;
  inspectedApproved: boolean;
  philReplyOpen: boolean;
  cursorPos: { x: number; y: number };
  infoModal: InfoModalKind;
  customMemory?: { title: string; rows: ReadonlyArray<[string, string]> } | null;
  openCardModule?: CardModule | null;
  onCloseCard?: () => void;
  onTakeOver: () => void;
  onApproveCard: (key: string) => void;
  onTogglePhilReply: (open: boolean) => void;
  onCloseInfoModal: () => void;
  hidePhilBar?: boolean;
}

export function EmbeddedStageOverlays({
  stakeholderRole = 'staff',
  room,
  demoBeat,
  demoPlaying,
  arranging,
  pendingCount,
  inspectedApproved,
  philReplyOpen,
  cursorPos,
  infoModal,
  customMemory,
  openCardModule,
  onCloseCard,
  onTakeOver,
  onApproveCard,
  onTogglePhilReply,
  onCloseInfoModal,
  hidePhilBar = false,
}: EmbeddedStageOverlaysProps): JSX.Element {
  const [activePrompt, setActivePrompt] = useState<string>('');
  useEffect(() => {
    setActivePrompt('');
  }, [stakeholderRole, room.tabId]);

  const quickReplies = PHIL_QUICK_REPLIES_BY_ROLE[stakeholderRole] ?? [];
  const activeReply = activePrompt
    ? resolvePhilWorkspaceReply(stakeholderRole, activePrompt, {
        answer: room.walkthrough.philAnswer,
        citations: room.walkthrough.philCitations,
      })
    : {
        answer: room.walkthrough.philAnswer,
        citations: room.walkthrough.philCitations,
      };
  const showPhilPanel = philReplyOpen || (demoPlaying && (demoBeat === 1 || demoBeat === 2));
  const resolvedPrompt =
    activePrompt ||
    quickReplies[0]?.prompt ||
    room.walkthrough.philPrompt ||
    'Draft our Q4 Board Finance Report with restricted grant balances.';
  const resolvedInfo =
    infoModal === 'memory' && customMemory
      ? customMemory
      : infoModal
        ? EMBEDDED_INFO_MODALS[infoModal]
        : null;

  return (
    <>
      <div
        data-isl-scene="morning"
        style={{
          ...PHIL_LAYER_VARS,
          ['--isl-workspace-accent' as string]: room.accent,
        }}
      >
        {showPhilPanel ? (
          <EmbeddedPhilReportPanel
            stakeholderRole={stakeholderRole}
            room={room}
            prompt={resolvedPrompt}
            answer={activeReply.answer}
            citations={activeReply.citations}
            reportExported={inspectedApproved || (demoPlaying && demoBeat === 2)}
            quickReplies={quickReplies}
            activePrompt={activePrompt}
            onSelectQuickReply={(nextPrompt) => {
              onTakeOver();
              setActivePrompt(nextPrompt);
            }}
            onExportReport={() => {
              onTakeOver();
              onApproveCard(room.walkthrough.targetCardKey);
            }}
            onClose={() => {
              onTakeOver();
              onTogglePhilReply(false);
            }}
          />
        ) : null}

        <PhilPillBar
          hidden={arranging || hidePhilBar}
          chip={
            pendingCount > 0
              ? { kind: 'attention', orbState: 'attention', label: `${pendingCount} waiting` }
              : null
          }
          reaction={null}
          placeholder={quickReplies[0]?.prompt ?? room.walkthrough.philPrompt}
          voice={{ available: false, isArmed: false, toggle: NOOP }}
          onOpen={() => {
            onTakeOver();
            onTogglePhilReply(true);
          }}
          onSend={(text) => {
            onTakeOver();
            setActivePrompt(text);
            onTogglePhilReply(true);
          }}
          onOrbReact={NOOP}
        />
      </div>

      {demoPlaying ? (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            zIndex: 96,
            pointerEvents: 'none',
            transform: `translate3d(${cursorPos.x}px, ${cursorPos.y}px, 0)`,
            transition: 'transform 620ms cubic-bezier(0.22, 1, 0.36, 1)',
            filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.28))',
          }}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="#18181b"
            stroke="#ffffff"
            strokeWidth="1.6"
          >
            <path d="M5 3l14 9-6 1.5L10 20 5 3z" />
          </svg>
        </div>
      ) : null}

      <InLaptopSheets
        openCardModule={openCardModule}
        onCloseCard={onCloseCard}
        resolvedInfo={resolvedInfo}
        onCloseInfo={onCloseInfoModal}
      />
    </>
  );
}
