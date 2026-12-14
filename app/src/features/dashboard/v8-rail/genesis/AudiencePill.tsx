import { Lock } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { GENESIS_AUDIENCES, type GenesisAudience } from './genesisTypes';
import { GENESIS_AUDIENCE_LABELS } from './genesisCopy';
import styles from './genesisTable.module.css';

export interface AudienceOption {
  value: GenesisAudience;
  label: string;
}

export const DEFAULT_AUDIENCE_OPTIONS: readonly AudienceOption[] = GENESIS_AUDIENCES.map(
  (value) => ({
    value,
    label: GENESIS_AUDIENCE_LABELS[value],
  }),
);

export interface AudiencePillProps {
  value: GenesisAudience;
  ariaLabel: string;
  options?: readonly AudienceOption[];
  onChange: (next: GenesisAudience) => void;
  disabled?: boolean;
}

export function AudiencePill({
  value,
  ariaLabel,
  options = DEFAULT_AUDIENCE_OPTIONS,
  onChange,
  disabled = false,
}: AudiencePillProps) {
  const locked = value !== 'all_allowed';

  return (
    <span
      className={locked ? `${styles.audienceWrap} ${styles.audienceLocked}` : styles.audienceWrap}
      data-locked={locked ? 'true' : 'false'}
    >
      {locked ? <Lock size={11} aria-hidden="true" /> : null}
      <CustomSelect
        variant="inline"
        value={value}
        aria-label={ariaLabel}
        disabled={disabled}
        className={styles.audienceSelect}
        options={options.map((opt) => ({ value: opt.value, label: opt.label }))}
        onChange={(e) => onChange(e.target.value as GenesisAudience)}
      />
    </span>
  );
}
