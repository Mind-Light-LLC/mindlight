import { useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { DocsNav } from './components/DocsNav';
import { ErrorsSection } from './components/ErrorsSection';
import {
  AuthenticationSection,
  OverviewSection,
  QuickstartSection,
  RateLimitsSection,
} from './components/GuideSections';
import { ReferenceSection } from './components/ReferenceSection';
import { docs } from './docsStyles';
import { filterReference } from './filterReference';
import { useScrollToTarget, useWideLayout } from './hooks/useDocsLayout';
import { API_BASE_URL, API_REFERENCE } from './reference.generated';

/** Status lives on the main site; this page is also served at api.mindlight.studio. */
const STATUS_URL = 'https://mindlight.studio/status';

/**
 * The public developer docs at /developers (and /developers/errors), also the
 * root of api.mindlight.studio. Signed out by design: a developer reads this
 * before they have an account. Everything documented is a built route.
 */
function DeveloperDocsPage() {
  const location = useLocation();
  const wide = useWideLayout();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => filterReference(API_REFERENCE, query), [query]);
  const onErrorsPath = /\/errors\/?$/.test(location.pathname);
  useScrollToTarget(location.hash, onErrorsPath ? 'errors' : null);

  return (
    <div style={docs.page}>
      <header style={docs.header}>
        <div style={docs.headerInner}>
          <p style={docs.kicker}>Mind Light developers</p>
          <h1 style={docs.h1}>Mind Light API</h1>
          <p style={docs.lede}>
            Read your organization&apos;s Mind Light record from your own tools, and propose changes
            for a person on your team to approve.
          </p>
          <div style={docs.baseRow}>
            <span style={docs.pill}>{API_BASE_URL}</span>
            <a href={STATUS_URL} style={docs.linkPill}>
              API status
            </a>
            <a href="#quickstart" style={docs.linkPill}>
              Quickstart
            </a>
          </div>
        </div>
      </header>
      <div style={{ ...docs.body, ...(wide ? docs.bodyWide : {}) }}>
        <DocsNav groups={groups} query={query} onQueryChange={setQuery} wide={wide} />
        <main style={docs.main}>
          <OverviewSection />
          <QuickstartSection />
          <AuthenticationSection />
          <ErrorsSection />
          <RateLimitsSection />
          <ReferenceSection groups={groups} query={query} />
          <p style={docs.footer}>
            Is something down? Check <a href={STATUS_URL}>platform status</a>. Questions, or a route
            you need that is not here? Write to{' '}
            <a href="mailto:support@mindlight.studio">support@mindlight.studio</a> with the{' '}
            requestId of the call.
          </p>
        </main>
      </div>
    </div>
  );
}

export default DeveloperDocsPage;
