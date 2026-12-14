/**
 * HeroKindnessIllustration — full-bleed hero backdrop for /agent-workforce.
 *
 * A pen line drawing (ink on paper) of a woman handing a child a basket of
 * fruit, anchored on the right; a soft paper wash on the left keeps the hero
 * copy readable. On load the handoff animates: the woman leans in and swings
 * the basket across while the child's arms rise to meet it, then the pair
 * settle into a gentle shared sway. Decorative only; all motion is disabled
 * under prefers-reduced-motion (the final pose is the drawn geometry).
 */

const INK = '#2b2416';
const INK_SOFT = 'rgba(43, 36, 22, 0.55)';
const GOLD = '#D4AF37';

export interface HeroKindnessIllustrationProps {
  /**
   * 'hero' (default) paints the full paper backdrop + left readability wash, as
   * on the /agent-workforce hero. 'motif' drops both so only the pen drawing
   * renders transparently, to drop into any section as a soft decorative motif.
   */
  variant?: 'hero' | 'motif';
}

const HeroKindnessIllustration = ({
  variant = 'hero',
}: HeroKindnessIllustrationProps): JSX.Element => {
  const isMotif = variant === 'motif';
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 0,
      }}
    >
      {!isMotif && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(180deg, #F5F0E6 0%, #F5F0E6 55%, #EFE7D6 100%)',
          }}
        />
      )}

      <style>
        {`
          @media (max-width: 1024px) {
            .hero-kindness-svg {
              opacity: 0.22;
              right: 50% !important;
              transform: translateX(50%);
              max-width: 92vw !important;
            }
            .hero-kindness-wash {
              background: rgba(245, 240, 230, 0.5) !important;
            }
          }
          .hk-lean, .hk-offer, .hk-reach {
            transform-box: view-box;
          }
          .hk-lean { transform-origin: 250px 705px; }
          .hk-offer { transform-origin: 284px 282px; }
          .hk-reach { transform-origin: 612px 505px; }
          @media (prefers-reduced-motion: no-preference) {
            .hero-kindness-svg {
              animation: hk-fade 0.5s ease-out 0.1s both;
            }
            .hk-lean {
              animation: hk-lean 1.3s cubic-bezier(0.3, 1.15, 0.5, 1) 0.4s both;
            }
            .hk-offer {
              animation:
                hk-offer 1.3s cubic-bezier(0.3, 1.25, 0.5, 1) 0.4s both,
                hk-offer-idle 3.6s ease-in-out 1.9s infinite;
            }
            .hk-reach {
              animation:
                hk-reach 1.3s cubic-bezier(0.3, 1.25, 0.5, 1) 0.4s both,
                hk-reach-idle 3.6s ease-in-out 1.9s infinite;
            }
          }
          @keyframes hk-fade {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes hk-lean {
            from { transform: rotate(-3deg); }
            to { transform: rotate(0deg); }
          }
          @keyframes hk-offer {
            from { transform: rotate(7deg); }
            to { transform: rotate(0deg); }
          }
          @keyframes hk-reach {
            from { transform: rotate(-24deg); }
            to { transform: rotate(0deg); }
          }
          @keyframes hk-offer-idle {
            0%, 100% { transform: rotate(0deg); }
            50% { transform: rotate(1.4deg); }
          }
          @keyframes hk-reach-idle {
            0%, 100% { transform: rotate(0deg); }
            50% { transform: rotate(-4deg); }
          }
        `}
      </style>

      <svg
        className="hero-kindness-svg"
        viewBox="0 0 760 860"
        style={{
          position: 'absolute',
          right: 'clamp(-6rem, 2vw, 4rem)',
          bottom: 0,
          height: '92%',
          maxWidth: '58vw',
        }}
        fill="none"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* sun: open gold disc with sketch rays */}
        <g stroke={GOLD} strokeWidth="2.4">
          <circle cx="618" cy="126" r="44" fill="rgba(212, 175, 55, 0.10)" />
          <path d="M618 62 L618 46" />
          <path d="M618 190 L618 204" />
          <path d="M554 126 L538 126" />
          <path d="M682 126 L698 126" />
          <path d="M573 81 L562 70" />
          <path d="M663 81 L674 70" />
          <path d="M573 171 L562 182" />
          <path d="M663 171 L674 182" />
        </g>

        {/* branch with leaves, top-left of the scene */}
        <g strokeWidth="2.2">
          <path d="M40 30 C 110 70, 170 96, 236 106" />
          <path d="M120 74 C 132 52, 156 44, 178 48 C 164 68, 142 78, 120 74 Z" />
          <path d="M170 94 C 186 74, 210 68, 232 74 C 216 94, 192 102, 170 94 Z" />
          <path d="M92 60 C 100 40, 118 30, 138 32 C 128 52, 110 62, 92 60 Z" />
          <path d="M132 60 L 126 72" strokeWidth="1.6" />
          <path d="M196 82 L 188 96" strokeWidth="1.6" />
        </g>

        {/* ——— woman, facing right; leans in as she gives ——— */}
        <g className="hk-lean">
          {/* hair swept back into a low bun */}
          <path d="M252 160 C 234 168, 222 188, 224 210 C 225 226, 232 238, 243 245" />
          <path d="M252 160 C 274 148, 302 152, 316 172" />
          <circle cx="224" cy="235" r="15" />
          <path d="M232 224 C 240 216, 246 206, 248 194" strokeWidth="1.6" />

          {/* face in profile: brow, nose, lips, chin, jaw */}
          <path
            d="M316 172 C 322 182, 324 192, 323 200
               C 322 205, 326 208, 325 212
               C 324 216, 318 216, 318 220
               C 318 224, 322 226, 320 231
               C 317 238, 306 244, 296 245"
          />
          {/* eye + brow */}
          <path d="M300 194 C 305 192, 310 192, 314 194" strokeWidth="1.8" />
          <path d="M298 186 C 304 183, 311 183, 316 186" strokeWidth="1.6" />

          {/* neck flowing into the back */}
          <path d="M296 245 C 292 252, 290 258, 290 264" />
          <path d="M243 245 C 248 254, 254 260, 262 264" />

          {/* back: shoulder curving down to the hip */}
          <path d="M262 264 C 232 280, 216 322, 214 366 C 213 396, 216 418, 222 436" />
          {/* chest and waist */}
          <path d="M290 264 C 302 274, 308 290, 306 308 C 305 324, 298 338, 292 350" />

          {/* dress: long A-line falling to the ground */}
          <path d="M222 436 C 202 510, 184 596, 172 690 C 170 704, 169 716, 168 726" />
          <path d="M292 350 C 300 420, 308 500, 318 574 C 324 622, 332 668, 340 706" />
          {/* hem, drawn with a loose wave */}
          <path d="M168 726 C 196 716, 224 722, 250 714 C 278 706, 308 714, 340 706" />
          {/* fold lines in the skirt */}
          <path d="M240 470 C 236 540, 232 610, 230 680" strokeWidth="1.6" strokeOpacity="0.5" />
          <path d="M272 460 C 276 532, 282 606, 290 676" strokeWidth="1.6" strokeOpacity="0.5" />
          {/* sash at the waist */}
          <path d="M228 428 C 250 420, 272 418, 290 424" strokeWidth="2" />

          {/* arms + basket swing together around the shoulder */}
          <g className="hk-offer">
            {/* near arm: shoulder → elbow → hand under the basket */}
            <path d="M286 276 C 318 296, 352 330, 382 372 C 396 392, 408 412, 416 430" />
            <path d="M300 296 C 326 314, 352 342, 376 376 C 390 396, 400 414, 407 430" />
            {/* far arm, offered a touch lower */}
            <path
              d="M268 292 C 296 322, 326 360, 352 402 C 362 418, 372 436, 379 450"
              strokeOpacity="0.75"
            />

            {/* hands cradling the basket rim */}
            <path d="M416 430 C 424 434, 432 440, 436 448" strokeWidth="2.2" />
            <path d="M407 430 C 415 436, 421 442, 425 450" strokeWidth="2.2" />
            <path d="M379 450 C 387 454, 393 460, 397 466" strokeWidth="2.2" strokeOpacity="0.75" />

            {/* basket of fruit */}
            {/* handle */}
            <path d="M436 448 C 456 400, 512 400, 532 446" />
            {/* rim and tapered body */}
            <path d="M420 452 C 452 444, 512 444, 546 452" strokeWidth="2.8" />
            <path d="M420 452 C 424 484, 434 508, 448 518 C 472 526, 496 526, 518 518 C 532 508, 542 484, 546 452" />
            {/* weave hatching */}
            <path d="M430 476 C 460 470, 506 470, 536 476" strokeWidth="1.5" strokeOpacity="0.5" />
            <path d="M438 500 C 464 494, 502 494, 528 500" strokeWidth="1.5" strokeOpacity="0.5" />
            <path d="M448 458 L 458 514" strokeWidth="1.3" strokeOpacity="0.4" />
            <path d="M482 458 L 484 522" strokeWidth="1.3" strokeOpacity="0.4" />
            <path d="M516 458 L 508 514" strokeWidth="1.3" strokeOpacity="0.4" />

            {/* fruit above the rim: the one touch of gold */}
            <g strokeWidth="2.2">
              <circle cx="452" cy="438" r="15" fill="rgba(212, 175, 55, 0.16)" />
              <circle cx="483" cy="430" r="17" fill="rgba(212, 175, 55, 0.24)" />
              <circle cx="514" cy="438" r="15" fill="rgba(212, 175, 55, 0.16)" />
              <circle cx="468" cy="418" r="13" fill="rgba(212, 175, 55, 0.20)" />
              <circle cx="499" cy="416" r="13" fill="rgba(212, 175, 55, 0.20)" />
              <path d="M483 413 C 481 406, 483 400, 488 396" strokeWidth="1.8" />
              <path
                d="M488 396 C 494 392, 500 392, 504 396 C 498 400, 492 400, 488 396 Z"
                strokeWidth="1.6"
              />
            </g>
          </g>
        </g>

        {/* ——— child, facing left; arms rise to receive ——— */}
        <g>
          {/* head with short tousled hair */}
          <path
            d="M596 462 C 596 448, 606 436, 622 434 C 638 432, 652 442, 654 458
               C 655 468, 651 478, 643 484"
          />
          <path
            d="M598 448 C 604 438, 616 430, 630 430 C 644 430, 654 436, 658 446"
            strokeWidth="2"
          />
          <path d="M610 434 L 606 424" strokeWidth="1.8" />
          <path d="M626 430 L 625 419" strokeWidth="1.8" />
          <path d="M642 434 L 646 424" strokeWidth="1.8" />
          {/* face: eye, small nose, smiling mouth */}
          <path d="M608 460 C 611 458, 615 458, 618 460" strokeWidth="1.8" />
          <path d="M598 468 C 596 471, 596 474, 599 476" strokeWidth="1.8" />
          <path d="M604 482 C 609 486, 616 486, 621 483" strokeWidth="1.8" />

          {/* arms stretched up toward the basket */}
          <g className="hk-reach">
            <path d="M610 502 C 588 490, 566 476, 548 462 C 543 458, 539 454, 536 450" />
            <path
              d="M620 508 C 600 498, 580 486, 563 472 C 557 467, 552 462, 549 458"
              strokeOpacity="0.8"
            />
            {/* small hands at the rim */}
            <path d="M536 450 C 531 447, 527 446, 523 447" strokeWidth="2.2" />
            <path d="M549 458 C 544 455, 540 454, 536 455" strokeWidth="2.2" />
          </g>

          {/* body: loose shirt */}
          <path d="M643 484 C 652 492, 658 504, 660 520 C 662 540, 660 558, 656 572" />
          <path d="M610 502 C 604 512, 600 526, 599 542 C 598 554, 600 566, 603 574" />
          <path d="M603 574 C 620 580, 640 580, 656 572" />
          <path d="M612 542 C 626 546, 640 546, 652 542" strokeWidth="1.5" strokeOpacity="0.5" />

          {/* shorts and legs */}
          <path d="M606 576 C 604 596, 603 616, 603 634" />
          <path d="M652 574 C 654 594, 655 614, 655 632" />
          <path d="M603 634 L 618 634 C 619 656, 620 678, 620 698" />
          <path d="M655 632 L 640 633 C 640 655, 640 677, 641 698" />
          {/* feet */}
          <path d="M620 698 C 628 700, 634 701, 638 700" strokeWidth="2.2" />
          <path d="M641 698 C 649 700, 655 701, 659 700" strokeWidth="2.2" />
        </g>

        {/* ground: loose sketch strokes */}
        <g stroke={INK_SOFT}>
          <path
            d="M120 728 C 220 720, 340 724, 448 720 C 540 717, 630 720, 700 714"
            strokeWidth="2"
          />
          <path d="M170 748 C 250 742, 330 746, 402 742" strokeWidth="1.6" />
          <path d="M470 744 C 540 740, 606 742, 662 738" strokeWidth="1.6" />
          <path d="M300 766 C 360 762, 420 764, 472 761" strokeWidth="1.3" />
          {/* tufts of grass */}
          <path
            d="M198 722 C 196 714, 197 707, 201 701 M205 722 C 206 713, 210 707, 215 703"
            strokeWidth="1.5"
          />
          <path
            d="M560 716 C 558 708, 559 701, 563 695 M567 716 C 568 707, 572 701, 577 697"
            strokeWidth="1.5"
          />
          <path d="M690 712 C 688 704, 689 698, 693 692" strokeWidth="1.5" />
        </g>
      </svg>

      {/* paper wash keeping the copy column readable (hero only) */}
      {!isMotif && (
        <div
          className="hero-kindness-wash"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(90deg, rgba(245,240,230,0.94) 0%, rgba(245,240,230,0.6) 44%, rgba(245,240,230,0.08) 70%, transparent 100%)',
          }}
        />
      )}
    </div>
  );
};

export default HeroKindnessIllustration;
