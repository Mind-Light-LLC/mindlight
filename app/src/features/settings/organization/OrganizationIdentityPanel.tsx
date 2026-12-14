import { Suspense, lazy, type CSSProperties } from 'react';
import { Building2, Mail, Phone, User } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useWorkspace } from '@contexts/WorkspaceContext';
import {
  SettingsField,
  SettingsGroup,
  SettingsPanelHeader,
  SettingsSaveBar,
  SETTINGS_THEME as T,
  SETTINGS_TYPE as TY,
} from '../shell';
import { WorkspaceLogoField } from './WorkspaceLogoField';
import { useOrganizationIdentityForm } from './useOrganizationIdentityForm';

const OrgRecordExportSection = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- Keep portable org record export out of the baseline Settings chunk.
  import('./OrgRecordExportSection').then((module) => ({ default: module.OrgRecordExportSection })),
);

const FiscalYearField = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- Keep fiscal year math out of the baseline Settings payload.
  import('./FiscalYearField').then((module) => ({ default: module.FiscalYearField })),
);

const ReportStandardsPanel = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- Keep the letterhead editor out of the baseline Settings payload.
  import('../report-standards').then((module) => ({ default: module.ReportStandardsPanel })),
);

const OrgRecordModelSection = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- Keep dark-gated v2 org record UI out of the baseline Settings chunk.
  import('./OrgRecordModelSection').then((module) => ({ default: module.OrgRecordModelSection })),
);

export type OrganizationIdentityPanelProps = {
  nonprofit?: Record<string, unknown> | null;
  /** False for members without org-manage rights: fields render read-only. */
  canManage?: boolean;
  onBack?: () => void;
  onRefresh?: (() => void) | null;
  onOpenPanel?: ((panel: string) => void) | null;
};

/** Two columns at comfortable width, one column when the pane narrows. */
const FIELD_GRID: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
  gap: '1.1rem',
  padding: '1.1rem 0',
};

export const OrganizationIdentityPanel = ({
  nonprofit,
  canManage = true,
  onRefresh,
  onOpenPanel,
}: OrganizationIdentityPanelProps) => {
  const form = useOrganizationIdentityForm(nonprofit, { onRefresh });
  const { draft, setField, dirty, saving, saved, nameError } = form;
  const orgRecordModelV2Enabled = useWorkspace()?.orgRecordModelV2Enabled === true;

  const editable = canManage && Boolean(nonprofit?.id);
  const change = (key: Parameters<typeof setField>[0]) => (value: string) => {
    if (editable) setField(key, value);
  };

  return (
    <div style={{ width: '100%', paddingBottom: '2rem', fontFamily: T.font }}>
      <SettingsPanelHeader
        title="Organization"
        note={canManage ? undefined : 'Only an administrator can change these.'}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <SettingsGroup title="Identity">
          <div style={{ padding: '1.1rem 0' }}>
            <WorkspaceLogoField
              nonprofit={
                nonprofit as { id?: string; name?: string | null; logo_url?: string | null } | null
              }
              canManage={canManage}
              onRefresh={onRefresh}
            />
            <div style={{ ...FIELD_GRID, paddingBottom: 0 }}>
              <SettingsField
                label="Organization name"
                icon={<Building2 size={13} aria-hidden />}
                value={draft.name}
                onChange={change('name')}
                placeholder="Organization name"
                error={dirty && nameError ? nameError : null}
                readOnly={!editable}
                fullWidth
              />
            </div>
          </div>
          <div style={{ borderTop: `1px solid ${T.divider}` }}>
            <Suspense fallback={null}>
              <FiscalYearField nonprofit={nonprofit} canManage={canManage} onRefresh={onRefresh} />
            </Suspense>
          </div>
        </SettingsGroup>

        <SettingsGroup title="Primary contact">
          <div style={FIELD_GRID}>
            <SettingsField
              label="Executive director"
              icon={<User size={13} aria-hidden />}
              value={draft.executive_director_name}
              onChange={change('executive_director_name')}
              placeholder="Jane Rivera"
              autoComplete="off"
              readOnly={!editable}
            />
            <SettingsField
              label="Executive director email"
              icon={<Mail size={13} aria-hidden />}
              type="email"
              value={draft.executive_director_email}
              onChange={change('executive_director_email')}
              placeholder="jane@example.org"
              readOnly={!editable}
            />
            <SettingsField
              label="Organization email"
              icon={<Mail size={13} aria-hidden />}
              type="email"
              value={draft.contact_email}
              onChange={change('contact_email')}
              placeholder="hello@example.org"
              readOnly={!editable}
            />
            <SettingsField
              label="Organization phone"
              icon={<Phone size={13} aria-hidden />}
              type="tel"
              value={draft.contact_phone}
              onChange={change('contact_phone')}
              placeholder="(555) 123-4567"
              readOnly={!editable}
            />
          </div>
        </SettingsGroup>

        <section
          aria-labelledby="on-every-report-heading"
          style={{
            marginTop: '0.5rem',
            paddingTop: '1.5rem',
            borderTop: `1px solid ${T.divider}`,
          }}
        >
          <div style={{ marginBottom: '0.75rem' }}>
            <h3 id="on-every-report-heading" style={{ margin: 0, ...TY.group, color: T.ink }}>
              On every report
            </h3>
          </div>
          <Suspense
            fallback={
              <SurfaceState
                state="loading"
                shape="rows"
                lines={4}
                label="Loading report standards"
              />
            }
          >
            <ReportStandardsPanel
              nonprofit={nonprofit}
              canManage={canManage}
              onRefresh={onRefresh}
              onOpenPanel={onOpenPanel}
            />
          </Suspense>
        </section>

        <Suspense fallback={null}>
          <OrgRecordExportSection nonprofit={nonprofit} canManage={canManage} />
        </Suspense>

        {orgRecordModelV2Enabled && (
          <Suspense
            fallback={
              <SurfaceState
                state="loading"
                shape="rows"
                lines={4}
                label="Loading organizational record"
              />
            }
          >
            <OrgRecordModelSection nonprofit={nonprofit} editable={editable} />
          </Suspense>
        )}
      </div>

      <SettingsSaveBar
        dirty={dirty}
        saving={saving}
        saved={saved}
        onSave={() => void form.save()}
        onDiscard={form.reset}
        saveLabel="Save organization profile"
        blockedReason={dirty && nameError ? nameError : null}
        disabled={!editable}
      />
    </div>
  );
};

export default OrganizationIdentityPanel;
