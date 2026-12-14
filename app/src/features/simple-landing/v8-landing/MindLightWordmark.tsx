import React from 'react';

export interface MindLightWordmarkProps {
  /** Rendered height of the stacked MIND / LIGHT wordmark (px or CSS length). */
  height?: number | string;
  /** Screen-reader text paired with the vector wordmark. */
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}

const VIEWBOX_WIDTH = 676;
const VIEWBOX_HEIGHT = 491;

/**
 * 1024pt stacked MIND / LIGHT wordmark vector (from public/images/mind-light-logo-white.svg),
 * tightly framed to the glyph bounds so layout spacing next to the lighthouse mark is exact.
 */
const MIND_LIGHT_WORDMARK_PATH =
  'M2380 7973 c-148 -25 -307 -130 -393 -261 -53 -80 -78 -136 -103 -228 -18 -65 -19 -118 -19 -849 ' +
  '0 -429 4 -797 8 -818 6 -27 17 -43 40 -57 28 -17 51 -20 184 -20 146 0 153 1 180 24 l28 24 5 819 ' +
  'c4 614 8 823 17 839 23 40 81 82 122 89 64 11 129 -25 160 -89 l24 -49 1 -804 1 -805 28 -24 ' +
  'c27 -23 34 -24 183 -24 161 0 204 9 218 45 3 9 6 369 6 800 0 863 -2 836 63 903 58 60 149 62 210 4 ' +
  '57 -54 57 -53 57 -914 l0 -789 25 -25 25 -25 170 3 c161 3 171 4 192 26 l23 23 0 822 ' +
  'c0 917 3 869 -72 1026 -95 198 -278 324 -493 338 -122 8 -217 -15 -322 -78 -45 -27 -88 -49 -96 -49 ' +
  '-7 0 -26 8 -40 19 -121 84 -296 127 -432 104z ' +
  'M4383 7973 c-90 -7 -83 94 -83 -1109 0 -584 3 -1070 6 -1079 14 -36 57 -45 222 -45 153 0 159 1 180 23 ' +
  'l22 23 0 1068 c0 677 -4 1074 -10 1086 -5 10 -24 23 -41 29 -30 10 -176 12 -296 4z ' +
  'M5210 7968 l-25 -14 -3 -1087 c-2 -1076 -2 -1087 18 -1107 18 -18 33 -20 189 -20 221 0 214 -5 222 157 ' +
  '4 65 7 435 8 823 1 774 -1 747 59 716 16 -8 55 -39 87 -68 247 -226 346 -581 363 -1302 ' +
  '6 -260 9 -286 26 -305 18 -20 29 -21 196 -21 159 0 179 2 193 18 16 17 17 108 17 1100 l0 1081 -27 21 ' +
  'c-26 20 -36 21 -201 18 -214 -4 -202 6 -202 -159 0 -94 -3 -121 -16 -133 -8 -9 -18 -16 -20 -16 ' +
  '-3 0 -40 30 -83 68 -82 70 -199 139 -298 173 -153 53 -448 86 -503 57z ' +
  'M7065 7970 c-34 -6 -57 -17 -72 -35 l-23 -26 0 -1042 c0 -819 3 -1047 13 -1067 21 -42 73 -52 287 -58 ' +
  '356 -8 558 42 789 195 166 111 348 326 414 490 98 242 105 532 21 789 -102 314 -368 580 -688 689 ' +
  '-160 54 -235 65 -471 70 -121 2 -242 0 -270 -5z ' +
  'm588 -469 c108 -38 179 -83 267 -171 97 -97 146 -179 181 -305 28 -100 30 -241 6 -335 ' +
  '-73 -279 -313 -489 -583 -507 -79 -6 -81 -5 -102 22 l-22 28 2 630 3 629 25 20 ' +
  'c22 18 34 20 95 15 39 -4 96 -15 128 -26z ' +
  'M1899 5361 c-18 -14 -24 -33 -30 -87 -14 -120 -10 -1974 4 -2014 21 -60 24 -60 424 -58 ' +
  '448 4 408 -15 408 186 0 115 -3 142 -18 165 l-17 27 -158 0 c-86 0 -167 3 -180 6 -53 15 -52 -4 -52 893 ' +
  '0 587 -3 837 -11 854 -18 40 -50 47 -203 47 -125 0 -147 -2 -167 -19z ' +
  'M3142 5368 c-12 -6 -27 -27 -33 -47 -7 -24 -9 -368 -7 -1053 l3 -1017 23 -23 c22 -22 29 -23 187 -23 ' +
  '144 0 166 2 182 18 17 17 18 74 21 1050 2 724 -1 1040 -9 1058 -5 15 -22 31 -35 38 -32 14 -301 14 -332 -1z ' +
  'M4835 5370 c-387 -51 -722 -295 -887 -647 -121 -259 -123 -588 -4 -857 91 -206 293 -417 509 -531 ' +
  '169 -90 326 -125 560 -125 133 0 139 1 162 25 l25 24 0 558 c0 307 -3 568 -6 581 -13 46 -45 52 -298 52 ' +
  '-200 0 -237 -2 -250 -16 -13 -13 -16 -44 -16 -178 0 -194 1 -196 97 -196 43 0 64 -5 74 -16 ' +
  '16 -19 25 -284 12 -354 -8 -41 -11 -45 -39 -48 -75 -7 -233 86 -339 200 -189 204 -227 495 -98 758 ' +
  '62 126 167 233 299 302 121 63 184 77 374 85 206 8 195 -3 194 187 0 152 -8 180 -50 196 -29 12 -232 11 -319 0z ' +
  'M5645 5355 l-25 -24 0 -1045 0 -1045 26 -20 c24 -19 40 -21 184 -21 140 0 160 2 181 19 l24 19 5 377 ' +
  'c5 358 6 377 24 391 15 11 59 14 187 14 162 0 168 -1 183 -22 14 -19 16 -71 16 -363 0 -371 4 -410 48 -426 ' +
  '15 -6 93 -9 184 -7 135 3 160 6 175 21 17 17 18 73 18 1062 l0 1043 -25 27 -25 26 -167 -3 ' +
  'c-145 -3 -170 -5 -185 -21 -17 -16 -18 -53 -23 -458 -5 -422 -6 -441 -24 -455 -30 -21 -333 -20 -364 2 ' +
  'l-22 15 0 425 c0 458 -2 474 -52 488 -13 3 -90 6 -171 6 -144 0 -149 -1 -172 -25z ' +
  'M7323 5360 c-12 -5 -26 -17 -32 -28 -15 -29 -23 -158 -14 -246 7 -70 11 -81 36 -100 25 -19 42 -21 167 -21 ' +
  '120 0 142 -2 157 -18 17 -17 18 -68 23 -857 l5 -839 23 -23 c21 -21 33 -23 159 -26 75 -2 152 -1 170 3 ' +
  '65 12 63 -18 63 894 0 947 -10 863 101 867 35 1 103 3 152 3 128 1 127 0 127 199 0 149 -1 160 -21 178 ' +
  '-20 18 -46 19 -558 21 -297 1 -546 -2 -558 -7z';

const SR_ONLY_STYLE: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

export function MindLightWordmark({
  height = 22,
  label = 'Mind Light',
  className,
  style,
}: MindLightWordmarkProps): JSX.Element {
  const numericWidth =
    typeof height === 'number'
      ? Math.round(((height * VIEWBOX_WIDTH) / VIEWBOX_HEIGHT) * 100) / 100
      : undefined;

  return (
    <span
      className={className}
      data-testid="mind-light-wordmark"
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        lineHeight: 0,
        flexShrink: 0,
        ...style,
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`184 216 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
        width={numericWidth}
        height={typeof height === 'number' ? height : undefined}
        aria-hidden="true"
        focusable="false"
        style={{
          height,
          width: numericWidth ?? 'auto',
          aspectRatio: `${VIEWBOX_WIDTH} / ${VIEWBOX_HEIGHT}`,
          display: 'block',
        }}
      >
        <g transform="translate(0, 1024) scale(0.1, -0.1)" fill="currentColor" stroke="none">
          <path d={MIND_LIGHT_WORDMARK_PATH} />
        </g>
      </svg>
      {label ? <span style={SR_ONLY_STYLE}>{label}</span> : null}
    </span>
  );
}
