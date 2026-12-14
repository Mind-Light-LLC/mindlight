import React from 'react';

const PhilLoader = ({ size = 24, color = '#222' }: { size?: number; color?: string }) => {
  return (
    <div
      style={{
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg viewBox="0 0 100 160" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <style>
          {`
            @keyframes filmSlide {
              0% { transform: translateY(0) translateX(0); }
              100% { transform: translateY(0) translateX(-36px); }
            }
            .animate-film {
              animation: filmSlide 1.5s linear infinite;
            }
            @keyframes lightPulse {
              0%, 100% { opacity: 0.3; }
              50% { opacity: 1; }
            }
            .animate-light {
              animation: lightPulse 1.5s ease-in-out infinite;
            }
          `}
        </style>

        <defs>
          <g id="filmStripInner">
            {/* White background block */}
            <rect x="0" y="0" width="300" height="15" fill="#ffffff" />

            {/* Sprockets & Frames */}
            {Array.from({ length: 40 }).map((_, i) => (
              <g key={i} transform={`translate(${i * 12}, 0)`}>
                {/* Top tracking dots */}
                <rect x="2" y="1.5" width="2.5" height="1.5" fill={color} />
                <rect x="7" y="1.5" width="2.5" height="1.5" fill={color} />
                {/* Bottom tracking dots */}
                <rect x="2" y="12" width="2.5" height="1.5" fill={color} />
                <rect x="7" y="12" width="2.5" height="1.5" fill={color} />
                {/* Main film frame */}
                <rect x="2" y="4" width="8" height="7" fill={color} />
              </g>
            ))}
          </g>

          {/* Film Strip rotated */}
          <g id="filmStripRow">
            <g transform="rotate(-9, 50, 80)">
              <g className="animate-film">
                <use href="#filmStripInner" x="-100" y="-7" />
              </g>
            </g>
          </g>

          <clipPath id="lighthouseSilhouette">
            {/* The main tapering body of the lighthouse */}
            <polygon points="36,43 64,43 76,140 24,140" />
          </clipPath>
        </defs>

        {/* 1) Base and Platform */}
        <path
          d="M 24 140 L 76 140 C 78 140 80 142 80 146 L 80 150 L 20 150 L 20 146 C 20 142 22 140 24 140 Z"
          fill={color}
        />

        {/* 2) Lantern Room Base */}
        <rect x="32" y="38" width="36" height="5" fill={color} />

        {/* 3) Lantern Room Glass (Glow space) */}
        <rect x="36" y="22" width="28" height="16" fill={color} />
        {/* Lights inside the lantern room */}
        <g className="animate-light">
          <rect x="39" y="24" width="8" height="12" fill="#F4EEE1" />
          <rect x="53" y="24" width="8" height="12" fill="#F4EEE1" />
        </g>

        {/* 4) Lantern Roof */}
        <polygon points="30,22 70,22 50,12" fill={color} />
        <circle cx="50" cy="10" r="2.5" fill={color} />

        {/* 5) Lighthouse Tower with Spiraling Film Strips */}
        <g clipPath="url(#lighthouseSilhouette)">
          {/* Base shape color in background */}
          <rect x="0" y="0" width="100" height="160" fill={color} />

          {/* Film bands overlaying the body */}
          <use href="#filmStripRow" y="22" />
          <use href="#filmStripRow" y="44" />
          <use href="#filmStripRow" y="66" />
          <use href="#filmStripRow" y="88" />
          <use href="#filmStripRow" y="110" />
          <use href="#filmStripRow" y="132" />
          <use href="#filmStripRow" y="154" />
        </g>
      </svg>
    </div>
  );
};

export default PhilLoader;
