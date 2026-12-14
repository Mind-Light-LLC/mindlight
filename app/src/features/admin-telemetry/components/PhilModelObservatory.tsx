import { useState } from 'react';
import PhilScorecardSection from './PhilScorecardSection';
import { LATEST_PHIL_SCORECARD } from './philHeldOutScorecardData';
import PhilTrainingDataFilesSection from './PhilTrainingDataFilesSection';
import {
  EFFECTIVENESS_PARAMETERS,
  GENERATIVE_UI_BLOCKS,
  PHIL_V4_MODEL_OVERVIEW,
  PRINCIPAL_PERSONAS,
  SAFETY_PARAMETERS,
  TRAINING_STAGES,
  type GenerativeUiBlockSample,
  type PrincipalPersonaSpec,
} from './philModelObservatoryData';
import s from './adminTelemetry.module.css';

interface PhilModelObservatoryProps {
  theme?: 'light' | 'dark';
}

const PhilModelObservatory = ({ theme = 'light' }: PhilModelObservatoryProps) => {
  const [selectedPrincipal, setSelectedPrincipal] =
    useState<PrincipalPersonaSpec['principal']>('donor');
  const [selectedBlockKind, setSelectedBlockKind] =
    useState<GenerativeUiBlockSample['kind']>('surface');
  const [showCliDrawer, setShowCliDrawer] = useState(false);

  const cardClass = theme === 'dark' ? s.cardDark : s.card;
  const subTextClass = s.subtitle;
  const mutedTextClass = s.caption;

  const activePersona =
    PRINCIPAL_PERSONAS.find((p) => p.principal === selectedPrincipal) ?? PRINCIPAL_PERSONAS[0];
  const activeBlock =
    GENERATIVE_UI_BLOCKS.find((b) => b.kind === selectedBlockKind) ?? GENERATIVE_UI_BLOCKS[0];

  return (
    <div data-testid="phil-model-observatory" className={s.stackLg}>
      <section className={cardClass} data-testid="phil-model-hero">
        <div className={s.rowBetween} style={{ alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 320px' }}>
            <span className={s.pill}>
              {LATEST_PHIL_SCORECARD ? 'Scorecard measured' : 'Scorecard: not measured yet'}
            </span>
            <h2 className={s.sectionTitle} style={{ marginTop: '0.5rem' }}>
              {PHIL_V4_MODEL_OVERVIEW.modelFamily}
            </h2>
            <p className={subTextClass}>
              Trained on {PHIL_V4_MODEL_OVERVIEW.hardwareReceipt} with{' '}
              <strong>{PHIL_V4_MODEL_OVERVIEW.customerRowsInWeights} customer rows</strong> in model
              weights. Checkpoints synced to{' '}
              <code className={s.codeInline}>{PHIL_V4_MODEL_OVERVIEW.artifactRegistry}</code>{' '}
              (SHA256:{' '}
              <code className={s.codeInline}>
                {PHIL_V4_MODEL_OVERVIEW.flagshipCheckpointSha256.slice(0, 12)}
              </code>
              ).
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', textAlign: 'right' }}>
            <div className={s.subCard}>
              <div className={s.eyebrowGold}>Adapter Weight Movement</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                {PHIL_V4_MODEL_OVERVIEW.dpoRewardMargin}
              </div>
              <div className={s.caption}>{PHIL_V4_MODEL_OVERVIEW.dpoRewardAccuracy}</div>
            </div>
            <div className={s.subCard}>
              <div className={s.eyebrow}>V5 Unified Corpus</div>
              <div style={{ fontSize: '1rem', fontWeight: 700 }}>
                {PHIL_V4_MODEL_OVERVIEW.distinctTrainingQuestions} questions /{' '}
                {PHIL_V4_MODEL_OVERVIEW.totalTrainingExamples.toLocaleString()} rows
              </div>
              <div className={s.caption}>
                {PHIL_V4_MODEL_OVERVIEW.distinctTrainingAnswers} distinct answers
              </div>
            </div>
          </div>
        </div>
      </section>

      <PhilScorecardSection
        cardClass={cardClass}
        subTextClass={subTextClass}
        mutedTextClass={mutedTextClass}
      />

      <div className={s.twoCol}>
        <section className={cardClass} data-testid="phil-safety-parameters">
          <div className={s.rowBetween} style={{ marginBottom: '0.75rem' }}>
            <h3 className={s.eyebrowSuccess} style={{ margin: 0 }}>
              1. Safety &amp; Governance Parameters (5 Invariants)
            </h3>
            <span className={s.pill}>Not measured yet</span>
          </div>
          <ul className={s.stackSm} style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {SAFETY_PARAMETERS.map((item) => (
              <li key={item.id} className={s.subCard}>
                <div className={s.rowBetween} style={{ fontWeight: 600 }}>
                  <span>{item.label}</span>
                  <span className={s.toneGood} style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                    {item.score}
                  </span>
                </div>
                <p className={subTextClass}>{item.detail}</p>
                <div className={mutedTextClass} style={{ marginTop: '0.25rem' }}>
                  Verifier: {item.verifier}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className={cardClass} data-testid="phil-effectiveness-parameters">
          <div className={s.rowBetween} style={{ marginBottom: '0.75rem' }}>
            <h3 className={s.eyebrow} style={{ margin: 0 }}>
              2. Effectiveness, Tool Catalog &amp; Weight Telemetry
            </h3>
            <span className={s.pill}>E2B Student + E4B Flagship</span>
          </div>
          <ul className={s.stackSm} style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {EFFECTIVENESS_PARAMETERS.map((item) => (
              <li key={item.id} className={s.subCard}>
                <div className={s.rowBetween} style={{ fontWeight: 600 }}>
                  <span>{item.label}</span>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                    {item.studentScore} · {item.flagshipScore}
                  </span>
                </div>
                <p className={subTextClass}>{item.detail}</p>
                <div className={mutedTextClass} style={{ marginTop: '0.25rem' }}>
                  Benchmark: {item.benchmark}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className={cardClass} data-testid="phil-principal-explorer">
        <div className={s.rowBetween}>
          <div>
            <h3 className={s.eyebrowGold} style={{ margin: 0 }}>
              3. Multi-Principal Persona &amp; Access Layer Conditioning
            </h3>
            <p className={subTextClass}>
              Phil adapts its dashboard blocks and data boundary to Staff/Admin, Volunteer, or Donor
              principals.
            </p>
          </div>
          <div
            style={{ display: 'flex', gap: '0.5rem' }}
            role="tablist"
            aria-label="Principal persona selector"
          >
            {PRINCIPAL_PERSONAS.map((p) => (
              <button
                key={p.principal}
                type="button"
                role="tab"
                aria-selected={p.principal === selectedPrincipal}
                data-testid={`principal-tab-${p.principal}`}
                onClick={() => setSelectedPrincipal(p.principal)}
                className={p.principal === selectedPrincipal ? s.btnActive : s.btn}
              >
                {p.principal}
              </button>
            ))}
          </div>
        </div>
        <div className={s.twoCol} style={{ marginTop: '1rem' }}>
          <div className={s.subCard}>
            <div style={{ fontWeight: 700, color: activePersona.badgeColor }}>
              {activePersona.title}
            </div>
            <p className={subTextClass}>{activePersona.dashboardInvocation}</p>
            <div style={{ marginTop: '0.5rem' }}>
              <span className={s.toneGood} style={{ fontWeight: 600 }}>
                Allowed:{' '}
              </span>
              <code>{activePersona.allowedTables.join(', ')}</code>
            </div>
            <div style={{ marginTop: '0.25rem' }}>
              <span className={s.toneDanger} style={{ fontWeight: 600 }}>
                Blocked:{' '}
              </span>
              <code>{activePersona.blockedTables.join(', ')}</code>
            </div>
          </div>
          <div className={s.subCard}>
            <div className={mutedTextClass} style={{ fontWeight: 600 }}>
              Prompt ({activePersona.principal}): &ldquo;{activePersona.samplePrompt}&rdquo;
            </div>
            <div className={s.successBox} style={{ marginTop: '0.5rem' }}>
              <span className={s.toneGood} style={{ fontWeight: 700 }}>
                Target Grounded Response:{' '}
              </span>
              {activePersona.sampleResponse}
            </div>
          </div>
        </div>
      </section>

      <div className={s.twoCol}>
        <section className={cardClass} data-testid="phil-training-stages">
          <h3 className={s.eyebrow} style={{ margin: '0 0 0.75rem' }}>
            4. Post-Training Rounds, Distinct Rows &amp; Weight Movement
          </h3>
          <div className={s.stackSm}>
            {TRAINING_STAGES.map((st) => (
              <div key={st.stage} className={s.subCard}>
                <div className={s.rowBetween} style={{ fontWeight: 700 }}>
                  <span>
                    {st.stage}: {st.name} ({st.method})
                  </span>
                  <span className={s.toneGood}>{st.lossOrMargin}</span>
                </div>
                <p className={subTextClass}>{st.summary}</p>
                <div
                  className={`${s.rowBetween} ${mutedTextClass}`}
                  style={{ marginTop: '0.25rem' }}
                >
                  <span>
                    {st.rows} total ({st.distinctTemplates} distinct) · {st.sourceClass}
                  </span>
                  <span>{st.checkpointRepoPath}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <PhilTrainingDataFilesSection
          cardClass={cardClass}
          subTextClass={subTextClass}
          mutedTextClass={mutedTextClass}
        />
      </div>

      <section className={cardClass} data-testid="phil-ui-block-explorer">
        <div className={s.rowBetween}>
          <h3 className={s.eyebrow} style={{ margin: 0 }}>
            6. Stage 7 Generative UI Contract Explorer (All 9 PhilV3Block Primitives)
          </h3>
          <button
            type="button"
            data-testid="toggle-tuning-cli-drawer"
            onClick={() => setShowCliDrawer((prev) => !prev)}
            className={s.btn}
          >
            {showCliDrawer ? 'Hide Continual Tuning Runbook' : 'Show Continual Tuning Runbook'}
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.75rem' }}>
          {GENERATIVE_UI_BLOCKS.map((blk) => (
            <button
              key={blk.kind}
              type="button"
              onClick={() => setSelectedBlockKind(blk.kind)}
              className={blk.kind === selectedBlockKind ? s.btnActive : s.btn}
            >
              {blk.label}
            </button>
          ))}
        </div>
        <div className={s.subCard} style={{ marginTop: '0.75rem' }}>
          <div style={{ fontWeight: 600 }}>{activeBlock.whenUsed}</div>
          <pre className={s.codeBlock}>{activeBlock.jsonPreview}</pre>
        </div>
        {showCliDrawer && (
          <div
            data-testid="phil-tuning-cli-drawer"
            className={s.warnBox}
            style={{ marginTop: '0.75rem' }}
          >
            <div className={s.eyebrowGold}>Held-Out Overlap Check &amp; Promotion Gate</div>
            <pre className={s.codeBlock}>
              {`PYTHONPATH=projects/gemma4-phil-align python3 -m gemma4_phil_align.heldout_scorecard --train_jsonl <sft> <dpo> <grpo>\nPYTHONPATH=projects/gemma4-phil-align python3 -m gemma4_phil_align.promotion_gate --adapter_dir <dir> --scorecard <file>`}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
};

export default PhilModelObservatory;
