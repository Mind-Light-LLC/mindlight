import CustomSelect from '@components/ui/CustomSelect';
import { GENESIS_COLUMN_TYPES, type GenesisColumnType, type SheetColumn } from './genesisTypes';
import {
  GENESIS_COLUMN_TYPE_LABELS,
  GENESIS_COPY,
  columnAudienceAria,
  columnNameAria,
  columnTypeAria,
  columnsGroupLabel,
  columnsHeadDetail,
  moreChoicesLabel,
  moreColumnsLabel,
} from './genesisCopy';
import { AudiencePill, DEFAULT_AUDIENCE_OPTIONS, type AudienceOption } from './AudiencePill';
import styles from './genesisTable.module.css';

export const MAX_GENESIS_COLUMNS_SHOWN = 40;
export const MAX_CHOICE_PILLS_SHOWN = 3;

export interface ColumnsTableProps {
  columns: readonly SheetColumn[];
  onChange: (index: number, next: SheetColumn) => void;
  fileName: string;
  sheetName: string;
  totalColumnCount?: number;
  visibilityOptions?: readonly AudienceOption[];
  disabled?: boolean;
}

const CHOICE_TONE_CLASSES = [styles.choiceTone0, styles.choiceTone1, styles.choiceTone2] as const;

const COLUMN_TYPE_OPTIONS = GENESIS_COLUMN_TYPES.map((typeKey) => ({
  value: typeKey,
  label: GENESIS_COLUMN_TYPE_LABELS[typeKey],
}));

export function ColumnsTable({
  columns,
  onChange,
  fileName,
  sheetName,
  totalColumnCount,
  visibilityOptions = DEFAULT_AUDIENCE_OPTIONS,
  disabled = false,
}: ColumnsTableProps) {
  if (columns.length === 0) return null;

  const visibleColumns = columns.slice(0, MAX_GENESIS_COLUMNS_SHOWN);
  const totalCount = Math.max(columns.length, totalColumnCount ?? columns.length);
  const hiddenColumns = Math.max(0, totalCount - visibleColumns.length);

  return (
    <div
      className={styles.colsCard}
      role="group"
      aria-label={columnsGroupLabel(fileName)}
      data-testid="genesis-columns-table"
    >
      <div className={styles.colsHead}>
        <span className={styles.colsTitle}>{GENESIS_COPY.columns.head}</span>
        <span className={styles.colsDetail}>{columnsHeadDetail(sheetName)}</span>
      </div>
      <div className={styles.colsGrid}>
        <span className={styles.colsColHead}>{GENESIS_COPY.columns.colHeader}</span>
        <span className={styles.colsColHead}>{GENESIS_COPY.columns.typeHeader}</span>
        <span className={styles.colsColHead}>{GENESIS_COPY.columns.audienceHeader}</span>

        {visibleColumns.map((col, idx) => {
          const choices = col.type === 'choice' ? (col.choiceOptions ?? []) : [];
          const shownChoices = choices.slice(0, MAX_CHOICE_PILLS_SHOWN);
          const hiddenChoices = Math.max(0, choices.length - shownChoices.length);

          return (
            <div key={`${idx}-${col.header}`} className={styles.colRow}>
              <input
                type="text"
                className={styles.colNameInput}
                value={col.header}
                aria-label={columnNameAria(col.header || `Column ${idx + 1}`)}
                disabled={disabled}
                onChange={(e) => onChange(idx, { ...col, header: e.target.value })}
              />
              <div className={styles.colTypeCell}>
                <CustomSelect
                  variant="chip"
                  className={styles.colSelect}
                  value={col.type}
                  aria-label={columnTypeAria(col.header || `Column ${idx + 1}`)}
                  disabled={disabled}
                  options={COLUMN_TYPE_OPTIONS}
                  onChange={(e) =>
                    onChange(idx, { ...col, type: e.target.value as GenesisColumnType })
                  }
                />
                {shownChoices.length > 0 ? (
                  <div className={styles.choicePills}>
                    {shownChoices.map((choice, cIdx) => (
                      <span
                        key={choice}
                        className={`${styles.choicePill} ${CHOICE_TONE_CLASSES[cIdx % CHOICE_TONE_CLASSES.length]}`}
                      >
                        {choice}
                      </span>
                    ))}
                    {hiddenChoices > 0 ? (
                      <span className={`${styles.choicePill} ${styles.choiceTone2}`}>
                        {moreChoicesLabel(hiddenChoices)}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <AudiencePill
                value={col.audience}
                ariaLabel={columnAudienceAria(col.header || `Column ${idx + 1}`)}
                options={visibilityOptions}
                disabled={disabled}
                onChange={(audience) => onChange(idx, { ...col, audience })}
              />
            </div>
          );
        })}
      </div>
      {hiddenColumns > 0 ? (
        <p className={styles.colsMore} data-testid="genesis-columns-more">
          {moreColumnsLabel(hiddenColumns)}
        </p>
      ) : null}
    </div>
  );
}
