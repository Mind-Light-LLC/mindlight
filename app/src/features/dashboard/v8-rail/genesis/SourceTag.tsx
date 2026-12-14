import { Database, FileSpreadsheet, ListPlus } from 'lucide-react';
import styles from './genesisTable.module.css';

export type SourceTagIcon = 'record' | 'list' | 'sheet';

export interface SourceTagProps {
  label: string;
  icon: SourceTagIcon;
}

export function SourceTag({ label, icon }: SourceTagProps) {
  const Icon = icon === 'record' ? Database : icon === 'sheet' ? FileSpreadsheet : ListPlus;

  return (
    <span className={styles.sourceTag}>
      <Icon size={11} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
