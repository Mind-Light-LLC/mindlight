import { TRAINING_DATA_FILES } from './philTrainingDataFiles';
import s from './adminTelemetry.module.css';

interface PhilTrainingDataFilesSectionProps {
  cardClass: string;
  subTextClass: string;
  mutedTextClass: string;
}

const PhilTrainingDataFilesSection = ({
  cardClass,
  subTextClass,
  mutedTextClass,
}: PhilTrainingDataFilesSectionProps) => (
  <section className={cardClass} data-testid="phil-provenance-attestations">
    <h3 className={s.eyebrow} style={{ margin: '0 0 0.65rem' }}>
      5. Training Data Files (sha256 read from the files)
    </h3>
    <p className={subTextClass} style={{ marginBottom: '0.65rem' }}>
      Held only on the training machine so far. The run&apos;s HMAC signatures used a key that ships
      in the source, so they are not shown as proof.
    </p>
    <div className={s.stackSm}>
      {TRAINING_DATA_FILES.map((f) => (
        <div key={f.file} className={s.subCard}>
          <div className={s.rowBetween} style={{ fontWeight: 700 }}>
            <code>{f.file}</code>
            <span className={mutedTextClass}>
              {f.stage} · {f.rows.toLocaleString()} rows
            </span>
          </div>
          <div
            className={mutedTextClass}
            style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            SHA256: {f.sha256}
          </div>
        </div>
      ))}
    </div>
  </section>
);

export default PhilTrainingDataFilesSection;
