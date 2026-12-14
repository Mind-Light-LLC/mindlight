import React from 'react';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, MapPin, Search } from 'lucide-react';
import { formatEin, type FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import styles from './createAccountDoors.module.css';

export interface NonprofitOrgSearchPanelProps {
  mode: 'claim' | 'join';
  onModeChange: (next: 'claim' | 'join') => void;
  query: string;
  onQueryChange: (next: string) => void;
  searching: boolean;
  results: FederatedNonprofit[];
  searchDone: boolean;
  errorMessage: string | null;
  onSearch: (event: React.FormEvent) => void;
  onSelectOrg: (org: FederatedNonprofit) => void;
  onEnterManual: () => void;
  onBack?: () => void;
}

const NonprofitOrgSearchPanel = ({
  mode,
  onModeChange,
  query,
  onQueryChange,
  searching,
  results,
  searchDone,
  errorMessage,
  onSearch,
  onSelectOrg,
  onEnterManual,
  onBack,
}: NonprofitOrgSearchPanelProps) => (
  <section
    className={styles.stepPanel}
    aria-label="Find your nonprofit organization"
    data-testid="nonprofit-ein-claim-step"
  >
    <div className={styles.stepHeader}>
      <div>
        <h2 className={styles.stepHeadline}>Find your nonprofit organization</h2>
        <p className={styles.stepSummary}>
          Search by organization name or EIN, then verify your address and relationship before
          opening your workspace.
        </p>
      </div>
    </div>

    <div
      className={styles.connectionChoiceGrid}
      role="radiogroup"
      aria-label="How do you want to connect your nonprofit workspace?"
    >
      <button
        type="button"
        role="radio"
        aria-checked={mode === 'claim'}
        data-testid="nonprofit-mode-claim"
        className={`${styles.connectionChoiceCard} ${mode === 'claim' ? styles.connectionChoiceSelected : ''}`}
        onClick={() => onModeChange('claim')}
      >
        <span className={styles.connectionChoiceTitle}>Claim my nonprofit by EIN</span>
        <span className={styles.connectionChoiceBlurb}>
          Look up your organization in the IRS registry and open its governed workspace.
        </span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={mode === 'join'}
        data-testid="nonprofit-mode-join"
        className={`${styles.connectionChoiceCard} ${mode === 'join' ? styles.connectionChoiceSelected : ''}`}
        onClick={() => onModeChange('join')}
      >
        <span className={styles.connectionChoiceTitle}>Join an existing team</span>
        <span className={styles.connectionChoiceBlurb}>
          Your nonprofit is already on Mind Light, or you have a teammate invite.
        </span>
      </button>
    </div>

    {errorMessage ? (
      <p className={styles.errorBanner} role="alert">
        {errorMessage}
      </p>
    ) : null}

    <form onSubmit={onSearch} className={styles.searchBarRow} noValidate>
      <input
        id="nonprofit-org-search"
        type="text"
        className={styles.fieldInput}
        placeholder="Search nonprofit name or EIN (e.g. Narika or 94-1234567)"
        aria-label="Search nonprofit name or EIN"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
      />
      <button
        type="submit"
        className={styles.secondaryBtn}
        disabled={searching}
        data-testid="nonprofit-org-search-btn"
      >
        <Search size={14} aria-hidden="true" />
        {searching ? 'Searching...' : 'Search'}
      </button>
    </form>

    {results.length > 0 ? (
      <ul className={styles.orgResultList} data-testid="nonprofit-search-results">
        {results.map((org) => (
          <li key={org.id} className={styles.orgResultCard}>
            <div className={styles.membershipMeta}>
              <span className={styles.tileIconBox} aria-hidden="true">
                <Building2 size={15} strokeWidth={2} />
              </span>
              <div className={styles.membershipText}>
                <span className={styles.membershipName}>{org.name}</span>
                <span className={styles.orgResultSub}>
                  {org.ein ? `EIN ${formatEin(org.ein)}` : 'EIN pending'}
                  {org.city || org.state ? (
                    <>
                      {' · '}
                      <MapPin size={11} aria-hidden="true" />{' '}
                      {[org.city, org.state].filter(Boolean).join(', ')}
                    </>
                  ) : null}
                  {org.is_verified ? (
                    <>
                      {' · '}
                      <CheckCircle2 size={11} aria-hidden="true" /> Verified
                    </>
                  ) : null}
                </span>
              </div>
            </div>
            <button
              type="button"
              className={styles.goldBtn}
              data-testid={`select-org-${org.id}`}
              onClick={() => onSelectOrg(org)}
            >
              Select
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    ) : searchDone ? (
      <p className={styles.participationHint}>
        No exact match found. You can enter your organization details manually on the next step.
      </p>
    ) : null}

    <div className={styles.actionRow}>
      {onBack ? (
        <button type="button" className={styles.secondaryBtn} onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back
        </button>
      ) : null}
      <button
        type="button"
        className={styles.goldBtn}
        data-testid="nonprofit-continue-ein-claim-btn"
        onClick={onEnterManual}
      >
        {results.length > 0 ? 'Enter organization manually' : 'Continue to verify organization'}
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
  </section>
);

export default NonprofitOrgSearchPanel;
