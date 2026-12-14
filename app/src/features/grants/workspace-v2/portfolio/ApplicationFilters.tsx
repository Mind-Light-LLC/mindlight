import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import { GRANT_WORKSPACE_TOKENS as T } from '../grantWorkspaceTokens';
import type { RosterRow } from '../hooks/usePortfolioData';
import {
  DEFAULT_APPLICATION_FILTERS,
  type ApplicationFilterState,
  type ApplicationSortOrder,
  type ApplicationStatusFilter,
  rosterAssigneeOptions,
} from './filterApplications';

/**
 * The value words are short because the CHIP carries the noun.
 *
 * "All statuses" inside a control already labelled Status is the noun twice, and
 * it made the resting bar read as three sentences competing for attention. The
 * chip renders `Status  All`, so the option only has to say `All`.
 */
const STATUS_OPTIONS: Array<{ value: ApplicationStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Still open' },
  { value: 'researching', label: 'Researching' },
  { value: 'drafting', label: 'Drafting' },
  { value: 'in_review', label: 'In review' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'awarded', label: 'Awarded' },
  { value: 'declined', label: 'Declined' },
];

const SORT_OPTIONS: Array<{ value: ApplicationSortOrder; label: string }> = [
  { value: 'default', label: 'Default' },
  { value: 'deadline', label: 'Deadline' },
];

export interface ApplicationFiltersProps {
  filters: ApplicationFilterState;
  roster: RosterRow[];
  resultCount: number;
  totalCount: number;
  onChange: (next: ApplicationFilterState) => void;
}

/**
 * The portfolio filter bar.
 *
 * WHY CHIPS RATHER THAN THREE BOXES. The bar spends most of its life with nothing
 * filtered, and it was rendering three equal-weight bordered selects inside a
 * glass panel at that moment: the loudest element on a board whose whole job is
 * to show the grants. Weight now follows STATE. A chip that is not narrowing
 * anything has no border and no fill and sits in muted text; a chip that is gets
 * the workspace accent, so "am I looking at everything?" is answerable from
 * across the room instead of by reading three values.
 */
const ApplicationFilters: React.FC<ApplicationFiltersProps> = ({
  filters,
  roster,
  resultCount,
  totalCount,
  onChange,
}) => {
  const assignees = rosterAssigneeOptions(roster);

  const statusActive = filters.statusFilter !== DEFAULT_APPLICATION_FILTERS.statusFilter;
  const assigneeActive = filters.assigneeFilter !== DEFAULT_APPLICATION_FILTERS.assigneeFilter;
  const sortActive = filters.sortBy !== DEFAULT_APPLICATION_FILTERS.sortBy;
  const anyActive = statusActive || assigneeActive || sortActive;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.35rem',
        alignItems: 'center',
        fontFamily: T.font,
      }}
    >
      {/*
        The free-text search was removed 2026-08-05: at current portfolio sizes
        the status and assignee selects already narrow the list, and the input
        took the widest slot in the bar for the least use. `searchQuery` stays on
        the filter state and in `filterApplications`, so restoring the control is
        a UI-only change.
      */}
      <CustomSelect
        variant="chip"
        label="Status"
        active={statusActive}
        aria-label="Filter by status"
        value={filters.statusFilter}
        onChange={(e) =>
          onChange({ ...filters, statusFilter: e.target.value as ApplicationStatusFilter })
        }
        options={STATUS_OPTIONS}
      />

      <CustomSelect
        variant="chip"
        label="Assignee"
        active={assigneeActive}
        aria-label="Filter by assignee"
        value={filters.assigneeFilter}
        onChange={(e) => onChange({ ...filters, assigneeFilter: e.target.value })}
        options={[
          { value: 'all', label: 'All' },
          { value: 'unassigned', label: 'Unassigned' },
          ...assignees.map((member) => ({ value: member.id, label: member.label })),
        ]}
      />

      <CustomSelect
        variant="chip"
        label="Sort"
        active={sortActive}
        aria-label="Sort applications"
        value={filters.sortBy}
        onChange={(e) =>
          onChange({ ...filters, sortBy: e.target.value as ApplicationFilterState['sortBy'] })
        }
        options={SORT_OPTIONS}
      />

      {anyActive ? (
        <button
          type="button"
          onClick={() => onChange({ ...filters, ...DEFAULT_APPLICATION_FILTERS })}
          style={{
            padding: '0.4rem 0.55rem',
            border: 'none',
            background: 'transparent',
            color: T.muted,
            fontFamily: T.font,
            fontSize: '0.76rem',
            fontWeight: 500,
            cursor: 'pointer',
            textDecoration: 'underline',
            textUnderlineOffset: '0.2em',
          }}
        >
          Clear
        </button>
      ) : null}

      {/*
        The standing "N applications" tally was removed 2026-08-05 by the board
        declutter cell: the cards below already answer it, so the bar only speaks
        when a filter is actually narrowing the list. Kept on this side of the
        merge, because it is the same instinct as the resting chips above: the
        bar should be quiet until it has something to say.
      */}
      {resultCount !== totalCount ? (
        <span
          style={{
            fontSize: '0.76rem',
            color: T.muted,
            marginLeft: 'auto',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {`${resultCount} of ${totalCount} shown`}
        </span>
      ) : null}
    </div>
  );
};

export default ApplicationFilters;
