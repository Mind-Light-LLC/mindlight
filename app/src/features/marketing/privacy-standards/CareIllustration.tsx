/**
 * CareIllustration — pen line drawing for the privacy standards hero.
 *
 * Ink-on-paper sketch of a clinician listening to a seated patient, chart
 * held close: records seen only by who must, only for care. Same hand-drawn
 * style as the /agent-workforce hero; gold is reserved for the stethoscope
 * chestpiece, the chart cross, and a softly pulsing heart. Decorative only;
 * the pulse stops under prefers-reduced-motion.
 */

const INK = '#2b2416';
const INK_SOFT = 'rgba(43, 36, 22, 0.55)';
const GOLD = '#D4AF37';

const CareIllustration = (): JSX.Element => {
  return (
    <div aria-hidden="true" className="pv-hero-art">
      <style>
        {`
          .pv-heart {
            transform-box: view-box;
            transform-origin: 452px 148px;
          }
          @media (prefers-reduced-motion: no-preference) {
            .pv-heart {
              animation: pv-beat 1.6s ease-in-out infinite;
            }
          }
          @keyframes pv-beat {
            0%, 100% { transform: scale(1); opacity: 0.8; }
            18% { transform: scale(1.14); opacity: 1; }
            36% { transform: scale(1); opacity: 0.85; }
            50% { transform: scale(1.1); opacity: 1; }
            68%, 100% { transform: scale(1); opacity: 0.8; }
          }
        `}
      </style>

      <svg
        viewBox="0 0 560 470"
        style={{ width: '100%', height: 'auto', display: 'block' }}
        fill="none"
        stroke={INK}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* clinic sign on the wall: framed medical cross */}
        <g>
          <rect x="64" y="66" width="84" height="84" rx="12" strokeWidth="2.2" />
          <path d="M 96 78 L 106 66 L 116 78" strokeWidth="1.6" strokeOpacity="0.6" />
          <g stroke={GOLD} strokeWidth="3.4">
            <path d="M106 84 L106 132" />
            <path d="M82 108 L130 108" />
          </g>
        </g>

        {/* pulsing heart above the patient */}
        <g className="pv-heart" stroke={GOLD} strokeWidth="2.2">
          <path
            d="M452 162 C 443 153, 435 147, 436 137 C 437 130, 445 127, 452 133
               C 459 127, 467 130, 468 137 C 469 147, 461 153, 452 162 Z"
            fill="rgba(212, 175, 55, 0.14)"
          />
        </g>

        {/* ——— clinician, standing left, facing the patient ——— */}
        <g>
          {/* hair and head in profile */}
          <path d="M204 128 C 192 135, 186 148, 187 162 C 188 172, 193 180, 200 185" />
          <path d="M204 128 C 219 120, 236 123, 245 136" />
          <path d="M194 136 C 202 131, 211 130, 218 132" strokeWidth="1.6" />
          {/* brow, nose, lips, chin */}
          <path
            d="M245 136 C 249 143, 250 150, 249 156
               C 248 160, 251 162, 250 165
               C 249 168, 245 168, 245 171
               C 245 174, 248 175, 246 179
               C 244 184, 237 187, 230 188"
          />
          <path d="M233 152 C 237 150, 241 150, 244 152" strokeWidth="1.7" />

          {/* neck into coat collar */}
          <path d="M230 188 C 228 193, 227 197, 227 201" />
          <path d="M200 185 C 203 191, 208 196, 214 199" />

          {/* white coat: lapels, long open front, back */}
          <path d="M214 199 C 206 204, 200 212, 197 222 C 190 250, 186 290, 185 330 C 184 352, 185 372, 187 388" />
          <path d="M227 201 C 238 208, 244 220, 245 234 C 246 250, 243 264, 239 276" />
          {/* lapel V */}
          <path
            d="M214 199 C 220 210, 224 222, 226 234 C 227 226, 229 214, 227 201"
            strokeWidth="1.7"
          />
          {/* coat front edge and hem */}
          <path d="M239 276 C 237 312, 236 348, 236 384" strokeWidth="2" />
          <path d="M187 388 C 203 392, 221 392, 236 384" />
          {/* pocket */}
          <path d="M196 322 C 204 324, 212 324, 219 322" strokeWidth="1.5" strokeOpacity="0.55" />

          {/* far arm holding the chart close */}
          <path d="M222 214 C 230 232, 234 252, 234 272" strokeOpacity="0.75" />
          {/* chart board, held against the body */}
          <g>
            <path d="M234 246 L 274 238 L 280 296 L 240 304 Z" fill="#FBFAF6" />
            <path
              d="M247 240 C 247 236, 251 234, 254 235 C 258 236, 259 240, 258 243"
              strokeWidth="1.6"
            />
            {/* gold cross on the chart */}
            <g stroke={GOLD} strokeWidth="3.2">
              <path d="M255 252 L 261 292" />
              <path d="M240 276 L 276 269" />
            </g>
          </g>

          {/* near arm extended, stethoscope to the patient's chest */}
          <path d="M230 212 C 258 216, 290 224, 320 232 C 334 236, 350 240, 362 243" />
          <path d="M236 226 C 262 230, 290 236, 316 242 C 330 245, 344 248, 356 251" />
          {/* hand */}
          <path d="M362 243 C 369 244, 375 246, 379 249" strokeWidth="2" />

          {/* stethoscope: earpieces, twin tubes meeting at a Y, then out to the chestpiece */}
          <g strokeWidth="2.2">
            <circle cx="214" cy="158" r="3.2" fill={INK} stroke="none" />
            <circle cx="225" cy="169" r="3.2" fill={INK} stroke="none" />
            <path d="M214 161 C 207 188, 216 216, 240 233" />
            <path d="M225 172 C 222 196, 231 218, 247 230" />
            <path d="M243 232 C 268 248, 300 252, 330 250 C 348 249, 366 247, 380 245" />
          </g>
          <circle
            cx="396"
            cy="243"
            r="12"
            stroke={GOLD}
            strokeWidth="2.6"
            fill="rgba(212, 175, 55, 0.18)"
          />
          <circle cx="396" cy="243" r="5" stroke={GOLD} strokeWidth="1.6" />

          {/* trousers and shoes */}
          <path d="M198 388 C 197 398, 197 408, 197 416" />
          <path d="M226 388 C 227 398, 228 408, 228 416" />
          <path d="M197 416 C 205 418, 211 419, 216 418" strokeWidth="2.2" />
          <path d="M228 416 C 236 418, 242 419, 247 418" strokeWidth="2.2" />
        </g>

        {/* ——— patient, seated on the exam bench, facing the clinician ——— */}
        <g>
          {/* head facing left */}
          <path
            d="M416 196 C 414 184, 421 173, 434 170 C 448 167, 461 175, 463 189
               C 465 199, 461 209, 453 214"
          />
          {/* hair */}
          <path
            d="M419 186 C 424 176, 434 169, 446 168 C 456 168, 464 173, 468 181"
            strokeWidth="2"
          />
          <path d="M427 172 L 424 163" strokeWidth="1.7" />
          <path d="M441 168 L 440 158" strokeWidth="1.7" />
          {/* eye and calm mouth */}
          <path d="M426 192 C 429 190, 433 190, 436 192" strokeWidth="1.7" />
          <path d="M420 206 C 424 209, 430 210, 435 208" strokeWidth="1.6" />

          {/* torso, seated */}
          <path d="M453 214 C 462 222, 467 234, 468 248 C 469 262, 467 276, 463 288" />
          <path d="M424 216 C 417 226, 413 240, 412 254 C 411 266, 413 278, 416 288" />
          {/* shirt hem at the bench */}
          <path d="M416 288 C 432 294, 449 294, 463 288" />
          {/* arm resting on lap */}
          <path d="M424 224 C 420 240, 419 256, 421 272" strokeOpacity="0.8" />
          <path d="M421 272 C 427 277, 434 279, 441 278" strokeWidth="2" />

          {/* legs dangling from the bench */}
          <path d="M424 294 C 423 314, 423 334, 424 352" />
          <path d="M444 296 C 444 316, 445 336, 446 354" />
          <path d="M457 294 C 457 314, 458 334, 459 352" strokeOpacity="0.7" />
          {/* feet */}
          <path d="M424 352 C 431 354, 437 355, 442 354" strokeWidth="2.2" />
          <path d="M459 352 C 466 354, 472 355, 477 354" strokeWidth="2.2" />
        </g>

        {/* ——— exam bench ——— */}
        <g>
          <path d="M352 300 L 540 300" strokeWidth="2.6" />
          <path
            d="M352 300 C 352 296, 354 292, 358 290 L 534 290 C 538 292, 540 296, 540 300"
            strokeWidth="1.8"
          />
          {/* paper roll hint */}
          <path d="M366 290 C 366 286, 370 283, 374 284" strokeWidth="1.4" strokeOpacity="0.6" />
          {/* legs */}
          <path d="M370 300 L 370 400" />
          <path d="M522 300 L 522 400" />
          <path d="M370 348 L 522 348" strokeWidth="1.5" strokeOpacity="0.5" />
        </g>

        {/* ground: loose sketch strokes */}
        <g stroke={INK_SOFT}>
          <path
            d="M120 412 C 220 404, 330 408, 430 404 C 480 402, 520 404, 548 400"
            strokeWidth="2"
          />
          <path d="M170 432 C 250 426, 330 430, 402 426" strokeWidth="1.6" />
          <path d="M440 428 C 480 425, 516 426, 544 423" strokeWidth="1.6" />
        </g>
      </svg>

      <p
        style={{
          fontSize: '0.78rem',
          color: 'rgba(107, 106, 99, 0.85)',
          textAlign: 'center',
          margin: '0.9rem 0 0',
          fontStyle: 'italic',
        }}
      >
        Handled with a clinician&apos;s discretion.
      </p>
    </div>
  );
};

export default CareIllustration;
