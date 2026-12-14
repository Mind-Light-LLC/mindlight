import type { PhilFirstTurnPayload } from '../contexts/PhilFirstTurnContext';

/**
 * The first Phil bubble on Org Record Home: restates the five objects, names
 * remaining gaps, then one ask. Not "how can I help."
 */
export function PhilFirstTurnEmpty({
  record,
  accent,
}: {
  record: PhilFirstTurnPayload;
  accent: string;
}) {
  return (
    <section
      aria-label="Phil first turn"
      data-testid="phil-first-turn"
      style={{
        width: '100%',
        boxSizing: 'border-box',
        padding: '1.6rem 1.2rem 1.2rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: '0.55rem',
        textAlign: 'left',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: '1.6rem',
          height: '2px',
          borderRadius: '999px',
          background: accent,
        }}
      />
      <h2
        style={{
          margin: 0,
          fontFamily: '"Fraunces", Georgia, "Times New Roman", serif',
          fontOpticalSizing: 'auto',
          fontSize: '1.02rem',
          fontWeight: 500,
          lineHeight: 1.35,
          color: 'var(--ml-color-text-primary, #1a1a17)',
        }}
      >
        {record.heading}
      </h2>
      <ul
        style={{
          margin: 0,
          padding: 0,
          listStyle: 'none',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.28rem',
        }}
      >
        {record.lines.map((line) => (
          <li
            key={line}
            style={{
              margin: 0,
              fontSize: '0.76rem',
              lineHeight: 1.5,
              color: 'var(--ml-color-text-muted, #6b6a64)',
            }}
          >
            {line}
          </li>
        ))}
      </ul>
      <p
        style={{
          margin: '0.2rem 0 0',
          fontSize: '0.8rem',
          lineHeight: 1.5,
          color: 'var(--ml-color-text-primary, #1a1a17)',
        }}
      >
        {record.ask}
      </p>
    </section>
  );
}
