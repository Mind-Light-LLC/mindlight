import React from 'react';
import { connectorLogo } from '@config/integrations/logos';
import type { ConnectorSpec } from '@config/integrations/catalog';

/**
 * A connector's brand mark: the real logo where one exists on disk, a tinted
 * monogram where one does not.
 *
 * Lives in `components/ui` rather than inside the financials feature because two
 * surfaces render it: the workspace Integrations tab and the public
 * `/integrations` marketing page. The marketing page previously drew its own,
 * from a hardcoded list of eleven tools, with each mark fetched live from
 * Google's favicon service. Two renderers over one catalog is how the public
 * page came to disagree with the product about what we integrate with.
 *
 * The monogram is deliberately quiet (brand hue at low alpha, hairline border,
 * brand-colored letters) rather than a saturated brand-colored square. Eighty
 * saturated squares in a grid read as noise and drown the dozen real logos
 * sitting between them; a tinted tile sits at roughly the visual weight of a
 * logo, so a mixed grid still reads as one surface.
 *
 * `onError` matters: two of the mapped assets are PNGs from an older import and
 * a missing file would otherwise leave a blank hole where the mark should be.
 * Falling back to the monogram means a deleted asset degrades instead of
 * breaking.
 *
 * `plate` exists for dark grounds. Six of the bundled marks are near-black by
 * brand (Notion, Squarespace, Typeform #262627, Brex #212121, Square #3E4348),
 * so on the marketing page's #0a0a0a they render as an invisible smudge. A white
 * plate behind the mark is also what the connect surfaces already decided: every
 * credential card is white in every theme, so the brand marks sitting on them do
 * not have to survive a theme flip. Default is off, so the workspace tab's
 * appearance is unchanged by the move.
 */
export interface ConnectorMarkProps {
  spec: ConnectorSpec;
  size?: number;
  /** Paint a white plate behind the mark, for dark grounds. See the header. */
  plate?: boolean;
}

export const ConnectorMark = ({ spec, size = 34, plate = false }: ConnectorMarkProps) => {
  const src = connectorLogo(spec.key);
  const [failed, setFailed] = React.useState(false);
  const radius = Math.round(size * 0.3);

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: plate ? '#ffffff' : `color-mix(in srgb, ${spec.color} 14%, transparent)`,
          border: plate
            ? '1px solid rgba(0,0,0,0.08)'
            : `1px solid color-mix(in srgb, ${spec.color} 34%, transparent)`,
          color: spec.color,
          fontSize: size * 0.34,
          fontWeight: 800,
          letterSpacing: '-0.03em',
        }}
      >
        {spec.abbr}
      </span>
    );
  }

  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        background: plate ? '#ffffff' : undefined,
        border: plate ? '1px solid rgba(0,0,0,0.08)' : undefined,
      }}
    >
      <img
        src={src}
        alt=""
        aria-hidden="true"
        onError={() => setFailed(true)}
        style={{ width: size * 0.76, height: size * 0.76, objectFit: 'contain' }}
      />
    </span>
  );
};
