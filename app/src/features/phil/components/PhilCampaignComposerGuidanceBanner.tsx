import { neutralGlass } from '@styles/accentGlass';
/** Slim strip above Phil composer during campaign/fundraising intake — urges mission-aligned grounding. */
export function PhilCampaignComposerGuidanceBanner() {
  return (
    <div
      role="note"
      data-testid="phil-campaign-composer-guidance"
      style={{
        marginBottom: '0.55rem',
        padding: '0.45rem 0.62rem',
        borderRadius: '10px',
        border: '1px solid rgba(198, 159, 78, 0.28)',
        background: String(neutralGlass().background),
      }}
    >
      <div
        style={{
          fontSize: '0.65rem',
          fontWeight: 800,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: 'var(--ml-color-text-primary, #8b7344)',
          marginBottom: '0.22rem',
        }}
      >
        Campaign plan — grounding pass
      </div>
      <p
        style={{
          margin: 0,
          fontSize: '0.74rem',
          fontWeight: 550,
          lineHeight: 1.45,
          color: 'var(--ml-color-text-primary, #3f3a30)',
        }}
      >
        A few questions ahead: articulate goals and outcomes for this fundraiser, tie them to
        organizational priorities, and name how dollars advance your mission — that context helps
        Phil propose a sharper campaign frame.
      </p>
    </div>
  );
}
