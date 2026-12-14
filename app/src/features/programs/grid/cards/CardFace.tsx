/**
 * Shared frame-state mapping and borrowed-page pop-up notice for Programs cards.
 */
import type { CSSProperties } from 'react';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { emptyCardState, tabDoor, v8Faces } from '@features/widgets';
import type { CardState } from '@features/widgets';
import type { FaceModel } from './faceModel';

const noticeStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '0.75rem',
  fontSize: '0.95rem',
  color: 'var(--ml-color-text-primary)',
};

/** A face model as the frame's state, so the frame draws loading, failed and empty. */
export function faceState(
  face: FaceModel<unknown>,
  retry: () => void,
  emptyAction?: { label: string; onClick: () => void },
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') {
    return emptyCardState({
      title: 'Nothing on record',
      message: face.sentence,
      action: emptyAction ?? tabDoor('programs', 'Open Programs'),
    });
  }
  return { status: 'ready' };
}

/**
 * What a pop-up shows on a page that borrowed the card, where there is no tab body to
 * open: one sentence and the door to the Programs page, on the tab the card came from.
 */
export function OpenProgramsNotice({ tab, sentence }: { tab: string; sentence: string }) {
  return (
    <div style={noticeStyle}>
      <p style={{ margin: 0 }}>{sentence}</p>
      <button
        type="button"
        className={v8Faces.v8Btn}
        onClick={() => dispatchDashboardTabNavigation(`programs:${tab}`, 'Open Programs')}
      >
        Open Programs
      </button>
    </div>
  );
}
