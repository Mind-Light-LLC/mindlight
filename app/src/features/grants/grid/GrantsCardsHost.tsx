/**
 * The host every Grants card sits under: it mounts the page data provider and the open
 * link, and hands its child the modules a page may place. The Grants page mounts it around
 * the shell; a page that borrows a card (Home places `grants.deadlines`, cells.md) mounts
 * the same host through the feature barrel's lazy entry, so a borrowed card is the same
 * module reading the same data, and the borrowing page loads it with its own grid.
 */
import React from 'react';
import type { ReactNode } from 'react';
import type { CardModule } from '@features/widgets';
import { deadlinesCard } from './cards/deadlines';
import { GrantsPageDataProvider } from './data/GrantsPageDataProvider';
import type { GrantsCardLink } from './deepLinks';
import { GrantsOpenLinkProvider, type OpenGrantWorkspaceFn } from './openLink';

/** The cards a page may borrow, by their Grants key. Placed as `grants.<key>` there. */
export interface BorrowedGrantsCards {
  deadlines: CardModule;
}

export const BORROWED_GRANTS_CARDS: BorrowedGrantsCards = { deadlines: deadlinesCard };

export interface GrantsCardsHostProps {
  /** The open organization. Mount the host only when there is one. */
  nonprofitId: string;
  /** The application a deep link named, for the Grants page. A borrowing page has none. */
  link?: GrantsCardLink | null;
  /** Optional page-scoped handler to open the 7-stage `GrantScreen` (`grants:<id>`). */
  onOpenGrant?: OpenGrantWorkspaceFn;
  /** Draws the page with the modules it places. Keep its registry memoized on them. */
  children: (cards: BorrowedGrantsCards) => ReactNode;
}

export function GrantsCardsHost({
  nonprofitId,
  link = null,
  onOpenGrant,
  children,
}: GrantsCardsHostProps) {
  return (
    <GrantsPageDataProvider nonprofitId={nonprofitId}>
      <GrantsOpenLinkProvider link={link} onOpenGrant={onOpenGrant}>
        {children(BORROWED_GRANTS_CARDS)}
      </GrantsOpenLinkProvider>
    </GrantsPageDataProvider>
  );
}
