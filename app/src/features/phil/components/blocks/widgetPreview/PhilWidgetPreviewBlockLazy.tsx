import React, { Suspense, lazy } from 'react';
import type { PhilWidgetPreviewClientBlock } from './widgetPreviewModel';

// The card face and its record readers stay out of the chat bundle until a preview arrives.
const loadPreviewBlock = () =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so the widget grid stays out of the chat bundle
  import('./PhilWidgetPreviewBlock').then((module) => ({
    default: module.PhilWidgetPreviewBlock,
  }));
const PhilWidgetPreviewBlock = lazy(loadPreviewBlock);

/**
 * The core block registry's entry for `widget_preview`. The preview loads the
 * first time Phil stages a card in an answer, so a chat that never sees one
 * never pays for the grid. While it loads the slot renders nothing.
 */
export function PhilWidgetPreviewBlockLazy(props: {
  block: PhilWidgetPreviewClientBlock;
  allowApply?: boolean;
  'data-testid'?: string;
}): React.ReactElement {
  return (
    <Suspense fallback={null}>
      <PhilWidgetPreviewBlock {...props} />
    </Suspense>
  );
}
