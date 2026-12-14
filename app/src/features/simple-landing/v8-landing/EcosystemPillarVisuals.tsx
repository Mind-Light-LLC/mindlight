import React from 'react';
import styles from './landingEcosystemBento.module.css';

export function DataOwnershipVisual(): JSX.Element {
  return (
    <div className={styles.miniWell} aria-hidden="true" style={{ padding: '10px 12px' }}>
      <svg viewBox="0 0 260 88" width="100%" height="88" style={{ display: 'block' }}>
        <defs>
          <radialGradient id="mlVaultGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="52" cy="44" r="34" fill="url(#mlVaultGlow)" />
        <circle
          cx="52"
          cy="44"
          r="26"
          fill="none"
          stroke="#6ee7b7"
          strokeOpacity="0.45"
          strokeDasharray="4 3"
          className={styles.beamLine}
        />
        <circle cx="52" cy="44" r="15" fill="#0d2b22" stroke="#6ee7b7" strokeWidth="1.5" />
        <text x="52" y="47" textAnchor="middle" fill="#a7f3d0" fontSize="8" fontWeight="800">
          RLS
        </text>
        <line
          x1="78"
          y1="30"
          x2="132"
          y2="24"
          stroke="#6ee7b7"
          strokeOpacity="0.65"
          strokeDasharray="3 2"
          className={styles.beamLine}
        />
        <line
          x1="78"
          y1="58"
          x2="132"
          y2="64"
          stroke="#ebc969"
          strokeOpacity="0.55"
          strokeDasharray="3 2"
        />
        <rect
          x="132"
          y="12"
          width="116"
          height="24"
          rx="8"
          fill="rgba(110,231,183,0.12)"
          stroke="rgba(110,231,183,0.35)"
        />
        <text x="190" y="27" textAnchor="middle" fill="#a7f3d0" fontSize="9.5" fontWeight="700">
          CSV · PDF · 1-Click Export
        </text>
        <rect
          x="132"
          y="52"
          width="116"
          height="24"
          rx="8"
          fill="rgba(235,201,105,0.12)"
          stroke="rgba(235,201,105,0.35)"
        />
        <text x="190" y="67" textAnchor="middle" fill="#fde68a" fontSize="9.5" fontWeight="700">
          0% Public AI Training
        </text>
      </svg>
    </div>
  );
}

const ROLE_NODES = [
  { id: 'board', label: 'Board', x: 44, y: 18, color: '#6ee7b7' },
  { id: 'funders', label: 'Funders', x: 216, y: 18, color: '#c084fc' },
  { id: 'csr', label: 'Corporate', x: 44, y: 72, color: '#fb923c' },
  { id: 'donors', label: 'Donors', x: 216, y: 72, color: '#7dd3fc' },
];

export function RoleConnectionGraphVisual(): JSX.Element {
  return (
    <div className={styles.miniWell} aria-hidden="true" style={{ padding: '8px 10px' }}>
      <svg viewBox="0 0 260 90" width="100%" height="90" style={{ display: 'block' }}>
        {ROLE_NODES.map((n) => (
          <path
            key={n.id}
            d={`M 130 45 Q ${(130 + n.x) / 2} 45 ${n.x} ${n.y}`}
            fill="none"
            stroke={n.color}
            strokeOpacity="0.6"
            strokeWidth="1.4"
            strokeDasharray="3 2.5"
            className={styles.beamLine}
          />
        ))}
        <rect
          x="96"
          y="33"
          width="68"
          height="24"
          rx="12"
          fill="#26193f"
          stroke="#c084fc"
          strokeWidth="1.4"
        />
        <text x="130" y="48" textAnchor="middle" fill="#f3e8ff" fontSize="9.5" fontWeight="800">
          Nonprofit
        </text>
        {ROLE_NODES.map((n) => (
          <g key={n.id}>
            <rect
              x={n.x - 32}
              y={n.y - 11}
              width="64"
              height="22"
              rx="11"
              fill="rgba(14,17,24,0.94)"
              stroke={n.color}
              strokeOpacity="0.65"
            />
            <text
              x={n.x}
              y={n.y + 3}
              textAnchor="middle"
              fill="#f8f7f4"
              fontSize="9"
              fontWeight="700"
            >
              {n.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function CommunityGravityVisual(): JSX.Element {
  return (
    <div className={styles.miniWell} aria-hidden="true" style={{ padding: '8px 10px' }}>
      <svg viewBox="0 0 260 90" width="100%" height="90" style={{ display: 'block' }}>
        <ellipse
          cx="130"
          cy="45"
          rx="104"
          ry="34"
          fill="none"
          stroke="#5eead4"
          strokeOpacity="0.24"
          strokeDasharray="3 3"
          className={styles.beamLine}
        />
        <ellipse
          cx="130"
          cy="45"
          rx="66"
          ry="22"
          fill="none"
          stroke="#ebc969"
          strokeOpacity="0.34"
          strokeDasharray="2.5 2.5"
          className={styles.beamLine}
        />
        <circle cx="130" cy="45" r="16" fill="#0f3334" stroke="#5eead4" strokeWidth="1.5" />
        <text x="130" y="48" textAnchor="middle" fill="#ccfbf1" fontSize="8" fontWeight="800">
          Mission
        </text>
        {[
          { label: 'Neighbors', x: 34, y: 45, c: '#5eead4' },
          { label: 'Volunteers', x: 82, y: 18, c: '#7dd3fc' },
          { label: 'Funders', x: 184, y: 18, c: '#c084fc' },
          { label: 'Corporate', x: 226, y: 45, c: '#fb923c' },
          { label: 'Donors', x: 130, y: 78, c: '#f472b6' },
        ].map((p) => (
          <g key={p.label}>
            <circle cx={p.x} cy={p.y} r="4" fill={p.c} />
            <text
              x={p.x}
              y={p.y > 60 ? p.y - 8 : p.y + 13}
              textAnchor="middle"
              fill="#e4e4e7"
              fontSize="8.5"
              fontWeight="700"
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
