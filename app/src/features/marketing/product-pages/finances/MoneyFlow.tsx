import { useState } from 'react';

import { SectionHead } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import { FLOW_DESTS, FLOW_PATHS, FLOW_SOURCES, type FlowBucket } from './financesData';
import s from './financesFlow.module.css';

const BUCKET_COLOR: Record<FlowBucket, string> = { restricted: '#9b59b6', unrestricted: '#22c55e' };

/** Section 2: hover a source and follow its dollars through restriction into
 * the programs on the right. */
const MoneyFlow = () => {
  const [lit, setLit] = useState<string | null>(null);
  const bucketsLit = new Set(FLOW_PATHS.filter((f) => f.source === lit).map((f) => f.bucket));
  const pathClass = (source: string | null, bucket: FlowBucket) => {
    if (!lit) return s.flow;
    const hit = source === lit || (source === null && bucketsLit.has(bucket));
    return hit ? `${s.flow} ${s.flowLit}` : `${s.flow} ${s.flowDim}`;
  };

  return (
    <section className={`${p.section} ${p.sectionRule}`} aria-labelledby="finances-flow">
      <SectionHead
        id="finances-flow"
        eyebrow="Every dollar lands somewhere real"
        title="Donations arrive tagged to the program that raised them."
        aside={
          <p className={p.aside}>
            Hover a source on the left to follow its dollars through restriction and into the
            programs on the right.
          </p>
        }
      />
      <div className={`${p.white} ${s.flowGrid}`}>
        <div className={p.stack} style={{ gap: 8 }}>
          <div className={s.flowCaps}>Where it came from</div>
          {FLOW_SOURCES.map((src) => (
            <button
              key={src.id}
              type="button"
              aria-pressed={lit === src.id}
              className={lit === src.id ? `${s.node} ${s.nodeOn}` : s.node}
              onMouseEnter={() => setLit(src.id)}
              onMouseLeave={() => setLit(null)}
              onFocus={() => setLit(src.id)}
              onBlur={() => setLit(null)}
              onClick={() => setLit((cur) => (cur === src.id ? null : src.id))}
            >
              <span className={s.nodeName}>{src.name}</span>
              <span className={p.caption}>{src.amount}</span>
            </button>
          ))}
        </div>
        <svg viewBox="0 0 420 260" className={s.flowSvg} aria-hidden="true">
          {FLOW_PATHS.map((f) => (
            <path
              key={f.d}
              d={f.d}
              fill="none"
              strokeLinecap="round"
              strokeWidth={f.width}
              stroke={
                f.source
                  ? FLOW_SOURCES.find((x) => x.id === f.source)?.color
                  : BUCKET_COLOR[f.bucket]
              }
              className={pathClass(f.source, f.bucket)}
            />
          ))}
          <text x="210" y="16" textAnchor="middle" className={s.flowText}>
            WHAT IT MAY DO
          </text>
          <rect x="185" y="46" width="50" height="60" rx="8" className={s.bucket} />
          <text x="210" y="72" textAnchor="middle" className={s.bucketName}>
            Restricted
          </text>
          <text x="210" y="86" textAnchor="middle" className={s.bucketAmt}>
            $64K
          </text>
          <rect x="185" y="126" width="50" height="100" rx="8" className={s.bucket} />
          <text x="210" y="170" textAnchor="middle" className={s.bucketName}>
            Unrestricted
          </text>
          <text x="210" y="184" textAnchor="middle" className={s.bucketAmt}>
            $296K
          </text>
        </svg>
        <div className={p.stack} style={{ gap: 8 }}>
          <div className={s.flowCaps} style={{ textAlign: 'right' }}>
            Where it went
          </div>
          {FLOW_DESTS.map((d, i) => {
            const on = !!lit && FLOW_PATHS.some((f) => f.dest === i && bucketsLit.has(f.bucket));
            return (
              <div
                key={d.name}
                data-testid={`flow-dest-${i}`}
                className={on ? `${s.node} ${s.nodeOn} ${s.nodeRight}` : `${s.node} ${s.nodeRight}`}
              >
                <span className={s.nodeName}>{d.name}</span>
                <span className={p.caption}>{d.amount}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default MoneyFlow;
