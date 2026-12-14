import React, { Suspense, lazy } from 'react';
import type { FinancesBlockActions } from './blockRegistry';

// The Finances views stay out of the chat bundle until a finances block arrives.
const loadFinancesBlock = () =>
  // eslint-disable-next-line no-restricted-syntax -- lazy on purpose so the Finances views stay out of the chat bundle
  import('./blockRegistry').then((module) => ({ default: module.PhilFinancesBlock }));
const PhilFinancesBlock = lazy(loadFinancesBlock);

/**
 * The core block registry's entry for every `finances.*` kind. The views load
 * the first time a Finances block reaches an answer, so a chat that never sees
 * one never pays for them. While they load the slot renders nothing.
 */
export function PhilFinancesBlockLazy(props: {
  block: unknown;
  financesActions?: FinancesBlockActions;
}): React.ReactElement {
  return (
    <Suspense fallback={null}>
      <PhilFinancesBlock {...props} />
    </Suspense>
  );
}
