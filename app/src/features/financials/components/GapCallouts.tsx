import { AlertTriangle } from 'lucide-react';
import { colors } from '@styles/tokens';

type Props = {
  gaps: readonly string[];
};

/** Amber gap stack. Prefer stating what is missing over printing a guess. */
export default function GapCallouts({ gaps }: Props) {
  if (gaps.length === 0) return null;
  return (
    <>
      {gaps.map((g) => (
        <div
          key={g}
          style={{
            display: 'flex',
            gap: '0.6rem',
            padding: '0.85rem 1rem',
            borderRadius: '12px',
            fontSize: '0.8rem',
            lineHeight: 1.55,
            background: 'rgba(245,158,11,0.07)',
            border: '1px solid rgba(245,158,11,0.2)',
            color: colors.warningDark,
          }}
        >
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{g}</span>
        </div>
      ))}
    </>
  );
}
