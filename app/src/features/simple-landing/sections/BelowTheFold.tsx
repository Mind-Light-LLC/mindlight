/**
 * The below-fold landing arc, in reading order:
 *
 *   surface (hero) → your workspace (the full-screen demo) → the machine
 *   (vignettes) → receipts (provenance) → the night watch (ledger) → come in
 *   from the dark (closing).
 *
 * Each section answers the ED's next objection in sequence: prove it → it
 * works → I can trust it → it carries real load → fine, I'll look.
 *
 * The interactive workspace demo leads because the hero claims the workspace
 * is already built. The proof has to sit directly against that claim rather
 * than five screens below it.
 *
 * "What it costs" and "Our refusals" came off the homepage on 2026-09-14 at
 * Dishant's call: pricing lives on /pricing, and the refusals belong on the
 * trust pages, not between the night watch and the door.
 *
 * KeepersLog (testimonials-as-log-entries) is built but deliberately not
 * mounted until real founding-pilot quotes exist, see KeepersLog.tsx.
 */
import React from 'react';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';

import ClosingScene from './ClosingScene';
import NightLedger from './NightLedger';
import ReceiptsSection from './ReceiptsSection';
import WorkflowVignettes from './WorkflowVignettes';
import HomepageFinanceDemo from './HomepageFinanceDemo';

interface BelowTheFoldProps {
  /** Same handler as the hero picker: navigate into onboarding with the org. */
  onPick: (row: FederatedNonprofit) => void;
}

export default function BelowTheFold({ onPick }: BelowTheFoldProps): JSX.Element {
  return (
    <>
      <HomepageFinanceDemo />
      <WorkflowVignettes />
      <ReceiptsSection />
      <NightLedger />
      <ClosingScene onPick={onPick} />
    </>
  );
}
