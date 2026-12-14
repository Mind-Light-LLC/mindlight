import React from 'react';
import { Info } from 'lucide-react';
import { StoreCallout } from '@components/ui/StoreCallout';
import { SettingsToggle } from '../components/settingsUi/SettingsToggle';
import { SettingsGroup, SettingsRow } from '../shell/SettingsGroup';
import { STORE_SHARING_COPY } from './storeSharingCopy';
import type { StoreSharingSettings } from './storeSharingTypes';
import styles from './storeSharing.module.css';

export interface StoreSwitchRowsProps {
  settings: StoreSharingSettings;
  pending: Readonly<Record<keyof StoreSharingSettings, boolean>>;
  canManage: boolean;
  onChange: (key: keyof StoreSharingSettings, next: boolean) => void;
}

export const StoreSwitchRows: React.FC<StoreSwitchRowsProps> = ({
  settings,
  pending,
  canManage,
  onChange,
}) => (
  <SettingsGroup>
    <SettingsRow
      first
      align="start"
      label={STORE_SHARING_COPY.switchStaffLabel}
      description={STORE_SHARING_COPY.switchStaffDescription}
      control={
        <div className={styles.switchControlWrap}>
          <SettingsToggle
            checked={settings.staffMayStartFromStore}
            onChange={(next) => onChange('staffMayStartFromStore', next)}
            label={STORE_SHARING_COPY.switchStaffLabel}
            disabled={!canManage}
            loading={pending.staffMayStartFromStore}
          />
        </div>
      }
    />
    <SettingsRow
      align="start"
      label={STORE_SHARING_COPY.switchNeverListLabel}
      description={
        <>
          <span>{STORE_SHARING_COPY.switchNeverListDescription}</span>
          <span className={styles.calloutWrap}>
            <StoreCallout tone="neutral" icon={Info}>
              {STORE_SHARING_COPY.sensitiveCallout}
            </StoreCallout>
          </span>
        </>
      }
      control={
        <div className={styles.switchControlWrap}>
          <SettingsToggle
            checked={settings.neverListPublicly}
            onChange={(next) => onChange('neverListPublicly', next)}
            label={STORE_SHARING_COPY.switchNeverListLabel}
            disabled={!canManage}
            loading={pending.neverListPublicly}
          />
        </div>
      }
    />
  </SettingsGroup>
);
