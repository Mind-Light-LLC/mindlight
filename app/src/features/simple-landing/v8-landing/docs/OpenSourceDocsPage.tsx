import React, { useCallback, useState } from 'react';
import { ArrowRight, Check, Copy, ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { useCalendly } from '@contexts/CalendlyContext';
import { LandingClosingSection } from '../LandingClosingSection';
import { LandingTopNav } from '../LandingTopNav';
import {
  API_QUICK_CURL,
  DOCS_AI_MODES,
  DOCS_INTERNAL_USE_CASES,
  DOCS_START_OPTIONS,
  DOCS_TABS,
  LIVE_API_ENDPOINTS,
  MCP_QUICK_COMMAND,
  MINDLIGHT_GITHUB_URL,
  type DocsSectionTabId,
} from './docsPlaybookData';
import styles from './openSourceDocs.module.css';

export function OpenSourceDocsPage(): JSX.Element {
  const { openCalendly, prefetchCalendly } = useCalendly();
  const [activeTab, setActiveTab] = useState<DocsSectionTabId>('get-started');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const handleCopy = useCallback(async (key: string, value: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setCopiedKey(null);
    }
  }, []);

  return (
    <div className={styles.pageRoot} data-testid="open-source-docs-page">
      <LandingTopNav
        navTone="morning"
        reducedMotion={reducedMotion}
        onOpenSchedule={openCalendly}
        onPrefetchSchedule={prefetchCalendly}
      />

      <main className={styles.main}>
        <header className={styles.heroSection}>
          <span className={styles.eyebrow}>Open Source · AGPLv3</span>
          <h1 className={styles.headline}>Mind Light Docs</h1>
          <p className={styles.subhead}>
            Use Mind Light free in your browser, run it on your own servers from GitHub, or connect
            your own tools and AI.
          </p>

          <div className={styles.heroActions}>
            <a
              href={MINDLIGHT_GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.primaryBtn}
              data-testid="docs-open-source-github-link"
            >
              <span>View on GitHub</span>
              <ExternalLink size={15} aria-hidden="true" />
            </a>
            <Link to="/login" className={styles.secondaryBtn}>
              <span>Open Free Workspace</span>
            </Link>
          </div>
        </header>

        <div className={styles.tabBar} role="tablist" aria-label="Documentation sections">
          {DOCS_TABS.map((tab) => {
            const selected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`${styles.tabBtn} ${selected ? styles.tabBtnActive : ''}`}
                data-testid={`docs-tab-${tab.id}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <section className={styles.panelCard} role="tabpanel" data-testid="docs-active-panel">
          {activeTab === 'get-started' && (
            <div className={styles.stackList}>
              {DOCS_START_OPTIONS.map((opt) => (
                <div key={opt.id} className={styles.optionRow}>
                  <div className={styles.optionHeader}>
                    <h2 className={styles.itemTitle}>{opt.title}</h2>
                    <button
                      type="button"
                      onClick={() => void handleCopy(`start-${opt.id}`, opt.command)}
                      className={styles.copyBtn}
                    >
                      {copiedKey === `start-${opt.id}` ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedKey === `start-${opt.id}` ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className={styles.itemDesc}>{opt.summary}</p>
                  <pre className={styles.codeBlock}>
                    <code>{opt.command}</code>
                  </pre>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'use-cases' && (
            <div className={styles.twoColGrid}>
              {DOCS_INTERNAL_USE_CASES.map((item) => (
                <div key={item.title} className={styles.simpleCard}>
                  <h2 className={styles.itemTitle}>{item.title}</h2>
                  <p className={styles.itemDesc}>{item.summary}</p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'your-own-ai' && (
            <div className={styles.stackList}>
              <p className={styles.leadNote}>
                Open <strong>Settings &gt; Phil</strong> in any workspace to pick how AI works for
                your team:
              </p>

              <div className={styles.twoColGrid}>
                {DOCS_AI_MODES.map((mode) => (
                  <div key={mode.title} className={styles.simpleCard}>
                    <h2 className={styles.itemTitle}>{mode.title}</h2>
                    <p className={styles.itemDesc}>{mode.summary}</p>
                  </div>
                ))}
              </div>

              <div className={styles.optionRow}>
                <div className={styles.optionHeader}>
                  <h3 className={styles.itemTitle}>One-line Claude Code MCP setup</h3>
                  <button
                    type="button"
                    onClick={() => void handleCopy('mcp-cmd', MCP_QUICK_COMMAND)}
                    className={styles.copyBtn}
                  >
                    {copiedKey === 'mcp-cmd' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedKey === 'mcp-cmd' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className={styles.codeBlock}>
                  <code>{MCP_QUICK_COMMAND}</code>
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'api' && (
            <div className={styles.stackList}>
              <div className={styles.apiTopRow}>
                <p className={styles.leadNote}>
                  Base URL: <code>https://api.mindlight.studio/v1</code> · MCP:{' '}
                  <code>https://mindlight.studio/mcp</code>
                </p>
                <Link
                  to="/developers"
                  className={styles.secondaryBtn}
                  data-testid="docs-full-api-link"
                >
                  <span>Full Schema Reference</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>

              <div className={styles.optionRow}>
                <div className={styles.optionHeader}>
                  <h2 className={styles.itemTitle}>Quick example</h2>
                  <button
                    type="button"
                    onClick={() => void handleCopy('api-curl', API_QUICK_CURL)}
                    className={styles.copyBtn}
                  >
                    {copiedKey === 'api-curl' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedKey === 'api-curl' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className={styles.codeBlock}>
                  <code>{API_QUICK_CURL}</code>
                </pre>
              </div>

              <div className={styles.tableWrap}>
                <table className={styles.endpointTable}>
                  <thead>
                    <tr>
                      <th>Method</th>
                      <th>Endpoint</th>
                      <th>What it does</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LIVE_API_ENDPOINTS.map((row) => (
                      <tr key={`${row.method}-${row.path}`}>
                        <td>
                          <span
                            className={row.method === 'POST' ? styles.badgePost : styles.badgeGet}
                          >
                            {row.method}
                          </span>
                        </td>
                        <td>
                          <code className={styles.pathCode}>{row.path}</code>
                        </td>
                        <td>{row.purpose}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </main>

      <LandingClosingSection
        onOpenSchedule={openCalendly}
        onPrefetchSchedule={prefetchCalendly}
        reducedMotion={reducedMotion}
      />
    </div>
  );
}

export default OpenSourceDocsPage;
