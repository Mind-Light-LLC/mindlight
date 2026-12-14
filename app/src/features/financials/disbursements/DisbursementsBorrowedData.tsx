/**
 * Borrowed Disbursements data reader for custom workspaces (for example, LIHEAP
 * allocation and payment proof cards). Mounts `DisbursementsDataProvider` and
 * exposes `{ state, errorMessage, model, overview, retry }` through a render prop
 * so another feature never imports `useDisbursementsData` across feature boundaries.
 */
import type { ReactNode } from 'react';
import type { DisbursementsOverview } from '@api/domains/disbursements';
import type { FinancialsNonprofit } from '../financials-view/types';
import { DisbursementsDataProvider, useDisbursementsData } from './DisbursementsDataContext';
import type { DisbursementsSurfaceModel } from './disbursementsProjection';

export interface DisbursementsBorrowedSnapshot {
  state: 'loading' | 'error' | 'ready';
  errorMessage: string | null;
  model: DisbursementsSurfaceModel | null;
  overview: DisbursementsOverview | null;
  retry: () => Promise<void>;
}

export interface DisbursementsBorrowedDataProps {
  nonprofit: FinancialsNonprofit;
  actorUserId?: string | null;
  canApproveFinance?: boolean;
  assignedHouseholdIds?: ReadonlySet<string> | readonly string[];
  teamDisplayNamesById?: Readonly<Record<string, string>>;
  children: (snapshot: DisbursementsBorrowedSnapshot) => ReactNode;
}

function DisbursementsBorrowedReader({
  children,
}: {
  children: (snapshot: DisbursementsBorrowedSnapshot) => ReactNode;
}) {
  const { state, errorMessage, model, overview, retry } = useDisbursementsData();
  const ready = state === 'ready';

  return (
    <>
      {children({
        state,
        errorMessage,
        model: ready ? model : null,
        overview: ready ? overview : null,
        retry,
      })}
    </>
  );
}

/** Mounts Disbursements data for a borrowing workspace and hands a read-only snapshot to children. */
export function DisbursementsBorrowedData({
  nonprofit,
  actorUserId,
  canApproveFinance,
  assignedHouseholdIds,
  teamDisplayNamesById,
  children,
}: DisbursementsBorrowedDataProps) {
  return (
    <DisbursementsDataProvider
      nonprofit={nonprofit}
      actorUserId={actorUserId}
      canApproveFinance={canApproveFinance}
      assignedHouseholdIds={assignedHouseholdIds}
      teamDisplayNamesById={teamDisplayNamesById}
    >
      <DisbursementsBorrowedReader>{children}</DisbursementsBorrowedReader>
    </DisbursementsDataProvider>
  );
}
