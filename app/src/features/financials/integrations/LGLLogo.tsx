import React from 'react';

// This tile sits in the header of the connect card, which is white in every
// theme. The glass fill it used resolves to a dark translucent brown in the
// evening arm, so it was a dark plate on a white card. See `connectFieldTheme.ts`.
import { LIGHT_CARD } from './connectFieldTheme';
interface LGLLogoProps {
  size?: number;
}

// Little Green Light logo SVG
const LGLLogo = ({ size = 24 }: LGLLogoProps) => (
  <div
    style={{
      width: size,
      height: size,
      background: LIGHT_CARD.pathFill,
      borderRadius: '25%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      border: `1px solid ${LIGHT_CARD.cardBorder}`,
    }}
  >
    <img
      src="/images/crm-logos/littlegreenlight.png"
      alt="LGL"
      style={{ width: '80%', height: '80%', objectFit: 'contain' }}
      onError={(e) => {
        (e.target as HTMLElement).style.display = 'none';
        (e.target as HTMLElement).parentElement.style.background = LIGHT_CARD.successInk;
        const span = document.createElement('span');
        span.textContent = 'LG';
        span.style.cssText = 'color:#fff;font-weight:900;font-size:12px';
        (e.target as HTMLElement).parentElement.appendChild(span);
      }}
    />
  </div>
);

export default LGLLogo;
