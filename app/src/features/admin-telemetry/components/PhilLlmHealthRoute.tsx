import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useOrganization } from '@/hooks/useOrganization';
import { philLlmHealthApi } from '@api';
import PhilLlmHealthWidget from './PhilLlmHealthWidget';
import ContinualLoopDashboard from './ContinualLoopDashboard';
import PhilModelObservatory from './PhilModelObservatory';
import s from './adminTelemetry.module.css';

type Gate =
  | { kind: 'resolving' }
  | { kind: 'no_org' }
  | { kind: 'denied' }
  | { kind: 'allowed'; nonprofitId: string };

const PhilLlmHealthRoute = () => {
  const { nonprofitId, isLoading: orgLoading } = useOrganization();
  const [gate, setGate] = useState<Gate>({ kind: 'resolving' });

  useEffect(() => {
    let cancelled = false;
    const decide = async () => {
      if (orgLoading) {
        setGate({ kind: 'resolving' });
        return;
      }
      if (!nonprofitId) {
        setGate({ kind: 'no_org' });
        return;
      }
      try {
        const allowed = await philLlmHealthApi.isViewer(nonprofitId);
        if (cancelled) return;
        setGate(allowed ? { kind: 'allowed', nonprofitId } : { kind: 'denied' });
      } catch {
        if (cancelled) return;
        setGate({ kind: 'denied' });
      }
    };
    void decide();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, orgLoading]);

  return (
    <main className={s.page}>
      <header className={s.header}>
        <nav className={s.breadcrumb}>
          <Link to="/dashboard" className={s.breadcrumbLink}>
            Dashboard
          </Link>{' '}
          / Phil LLM health
        </nav>
        <h1 className={s.pageTitle}>Phil LLM health</h1>
        <p className={s.subtitle}>
          Per-call telemetry rollup for the last 15 minutes. Auth-gated for org admins on
          nonprofit_team.
        </p>
      </header>

      {gate.kind === 'resolving' ? (
        <p className={s.subtitle}>Resolving access...</p>
      ) : gate.kind === 'no_org' ? (
        <div className={s.warnBox}>
          No active nonprofit context for this account. Sign in with an admin account on a
          nonprofit_team row to view this page.
        </div>
      ) : gate.kind === 'denied' ? (
        <div className={s.subCard}>
          Your role on this nonprofit does not allow viewing Phil LLM health. Ask an admin or owner
          to verify your team role, or contact support if this looks wrong.{' '}
          <Link to="/dashboard" style={{ color: 'var(--ml-color-text-primary)', fontWeight: 600 }}>
            Back to dashboard
          </Link>
          .
        </div>
      ) : (
        <div className={s.stackLg}>
          <PhilLlmHealthWidget nonprofitId={gate.nonprofitId} />
          <section aria-label="Phil v4.0 model observatory">
            <h2 className={s.sectionTitle}>Phil v4.0 Model Observatory</h2>
            <p className={s.subtitle} style={{ marginBottom: '1rem' }}>
              Safety invariants, effectiveness benchmarks, 8-stage post-training telemetry, and
              cryptographic zero-customer-PII provenance receipts.
            </p>
            <PhilModelObservatory theme="light" />
          </section>
          <section aria-label="Continual-learning loop health">
            <h2 className={s.sectionTitle}>Continual-learning loop</h2>
            <p className={s.subtitle} style={{ marginBottom: '1rem' }}>
              Where human feedback lands. The preference-corpus panel counts the chosen-vs-rejected
              pairs mined from thumbs and from &ldquo;suggest a better answer&rdquo; edits, so the
              signal captured in chat is read back here, not write-only.
            </p>
            <ContinualLoopDashboard />
          </section>
        </div>
      )}
    </main>
  );
};

export default PhilLlmHealthRoute;
