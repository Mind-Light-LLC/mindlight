import React, { useMemo, useState } from 'react';
import { Building2, Plus, Search, ShieldCheck, Users } from 'lucide-react';
import { Badge } from '@components/ui';
import { GlassButton, GlassCard, GlassListRow } from '@components/ui/glass';
import Input from '@components/ui/Input';
import { SurfaceState } from '@components/ui/SurfaceState';
import type {
  CrmAffiliationRow,
  CrmOrganizationKind,
  CrmOrganizationRow,
} from '@api/domains/donors/crmUniversalApi';
import { DONORS_ACCENT } from '../donorsAccent';
import {
  AFFILIATION_KIND_LABELS,
  formatLocationOrNotRecorded,
  formatTextOrNotRecorded,
  ORGANIZATION_KIND_LABELS,
} from './crmUniversalFormat';
import styles from './crmUniversal.module.css';

export interface CrmOrganizationAccountsPanelProps {
  organizations: CrmOrganizationRow[];
  affiliations?: CrmAffiliationRow[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectOrganization?: (organization: CrmOrganizationRow) => void;
  onCreateOrganization?: () => void;
}

const KIND_FILTERS: Array<{ value: 'all' | CrmOrganizationKind; label: string }> = [
  { value: 'all', label: 'All accounts' },
  { value: 'foundation', label: 'Foundations' },
  { value: 'corporation', label: 'Corporations' },
  { value: 'daf_sponsor', label: 'Fund sponsors' },
  { value: 'government', label: 'Government' },
];

/**
 * Institutional donor accounts directory (foundations, corporations, DAF
 * sponsors, agencies) with contact affiliation counts and honest nulls.
 * Strictly isolated from program beneficiary records.
 */
export function CrmOrganizationAccountsPanel({
  organizations,
  affiliations = [],
  loading = false,
  error = null,
  onRetry,
  onSelectOrganization,
  onCreateOrganization,
}: CrmOrganizationAccountsPanelProps): JSX.Element {
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | CrmOrganizationKind>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const affiliationsByOrg = useMemo(() => {
    const map = new Map<string, CrmAffiliationRow[]>();
    for (const row of affiliations) {
      if (row.deleted_at) continue;
      const bucket = map.get(row.crm_organization_id);
      if (bucket) bucket.push(row);
      else map.set(row.crm_organization_id, [row]);
    }
    return map;
  }, [affiliations]);

  const filteredOrganizations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return organizations.filter((org) => {
      if (org.deleted_at) return false;
      if (kindFilter !== 'all' && org.organization_kind !== kindFilter) return false;
      if (!q) return true;
      return (
        org.name.toLowerCase().includes(q) ||
        (org.ein ?? '').toLowerCase().includes(q) ||
        (org.address_city ?? '').toLowerCase().includes(q)
      );
    });
  }, [organizations, searchQuery, kindFilter]);

  const selectedOrg = useMemo(
    () => organizations.find((org) => org.id === selectedId) ?? null,
    [organizations, selectedId],
  );

  const selectedAffiliations = selectedOrg ? (affiliationsByOrg.get(selectedOrg.id) ?? []) : [];

  const handleSelect = (org: CrmOrganizationRow) => {
    setSelectedId((prev) => (prev === org.id ? null : org.id));
    onSelectOrganization?.(org);
  };

  return (
    <GlassCard
      accent={DONORS_ACCENT}
      className={styles.panel}
      data-testid="crm-organizations-panel"
    >
      <div className={styles.headerRow}>
        <div className={styles.titleBlock}>
          <h2 className={styles.heading}>Institutional accounts</h2>
          <p className={styles.subtitle}>
            Foundations, corporations, and fund sponsors giving to your organization.
          </p>
        </div>
        {onCreateOrganization && (
          <GlassButton
            tone="accent"
            accentHex={DONORS_ACCENT}
            size="sm"
            onClick={onCreateOrganization}
          >
            <Plus size={14} aria-hidden />
            <span>Add institutional account</span>
          </GlassButton>
        )}
      </div>

      <div className={styles.isolationNote}>
        <ShieldCheck size={14} aria-hidden />
        <span>Donor institutional accounts only. Program participant records stay isolated.</span>
      </div>

      {loading ? (
        <SurfaceState
          state="loading"
          shape="rows"
          lines={4}
          label="Loading institutional accounts"
        />
      ) : error ? (
        <SurfaceState
          state="error"
          title="Could not load institutional accounts"
          message={error}
          retry={onRetry}
          retryLabel="Try again"
        />
      ) : organizations.length === 0 ? (
        <SurfaceState
          state="empty"
          icon={Building2}
          title="No institutional accounts yet"
          description="Add a foundation, corporate partner, or donor-advised fund sponsor to track institutional gifts and affiliations."
          action={
            onCreateOrganization
              ? { label: 'Add institutional account', icon: Plus, onClick: onCreateOrganization }
              : undefined
          }
          accent={DONORS_ACCENT}
        />
      ) : (
        <>
          <div className={styles.controlsRow}>
            <div className={styles.searchWrap}>
              <Input
                icon={Search}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by organization name, EIN, or city"
                aria-label="Search institutional accounts"
              />
            </div>
            <div className={styles.filterGroup} role="group" aria-label="Filter by account type">
              {KIND_FILTERS.map((filter) => (
                <GlassButton
                  key={filter.value}
                  size="sm"
                  tone={kindFilter === filter.value ? 'accent' : 'clear'}
                  accentHex={DONORS_ACCENT}
                  aria-pressed={kindFilter === filter.value}
                  onClick={() => setKindFilter(filter.value)}
                >
                  {filter.label}
                </GlassButton>
              ))}
            </div>
          </div>

          {filteredOrganizations.length === 0 ? (
            <SurfaceState
              state="empty"
              icon={Building2}
              title="No matching institutional accounts"
              description="Adjust your search or account type filter to see more organizations."
              size="card"
            />
          ) : (
            <div className={styles.listStack}>
              {filteredOrganizations.map((org) => {
                const orgAffiliations = affiliationsByOrg.get(org.id) ?? [];
                const activeCount = orgAffiliations.filter((a) => a.status === 'active').length;
                const einText = formatTextOrNotRecorded(org.ein);
                const locationText = formatLocationOrNotRecorded(
                  org.address_city,
                  org.address_state,
                );
                return (
                  <GlassListRow
                    key={org.id}
                    selected={selectedId === org.id}
                    onClick={() => handleSelect(org)}
                    leading={<Building2 size={16} aria-hidden />}
                    title={org.name}
                    subtitle={
                      <span className={styles.metaRow}>
                        <Badge variant="neutral" size="xs">
                          {ORGANIZATION_KIND_LABELS[org.organization_kind]}
                        </Badge>
                        <span className={styles.tabular}>EIN: {einText}</span>
                        <span>Location: {locationText}</span>
                      </span>
                    }
                    value={
                      <span className={styles.tabular}>
                        <Users size={13} aria-hidden /> {activeCount}{' '}
                        {activeCount === 1 ? 'contact' : 'contacts'}
                      </span>
                    }
                    data-testid={`crm-org-row-${org.id}`}
                  />
                );
              })}
            </div>
          )}

          {selectedOrg && (
            <div className={styles.detailDrawer} data-testid="crm-org-detail">
              <div className={styles.headerRow}>
                <div className={styles.titleBlock}>
                  <h3 className={styles.heading}>{selectedOrg.name}</h3>
                  <p className={styles.subtitle}>
                    Email: {formatTextOrNotRecorded(selectedOrg.email)} · Phone:{' '}
                    <span className={styles.tabular}>
                      {formatTextOrNotRecorded(selectedOrg.phone)}
                    </span>
                  </p>
                </div>
                <Badge variant="info" size="sm">
                  {ORGANIZATION_KIND_LABELS[selectedOrg.organization_kind]}
                </Badge>
              </div>

              {selectedAffiliations.length === 0 ? (
                <p className={styles.subtitle}>No affiliated donor contacts recorded yet.</p>
              ) : (
                <div className={styles.listStack}>
                  {selectedAffiliations.map((aff) => (
                    <GlassListRow
                      key={aff.id}
                      dense
                      title={formatTextOrNotRecorded(aff.role_title)}
                      subtitle={AFFILIATION_KIND_LABELS[aff.affiliation_kind]}
                      value={
                        <Badge variant={aff.status === 'active' ? 'success' : 'neutral'} size="xs">
                          {aff.status === 'active' ? 'Active' : 'Former'}
                        </Badge>
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </GlassCard>
  );
}
