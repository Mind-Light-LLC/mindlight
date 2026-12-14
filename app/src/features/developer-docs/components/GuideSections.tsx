import { docs } from '../docsStyles';
import {
  CURL_GRANTS,
  CURL_ME,
  SAMPLE_GRANTS,
  SAMPLE_ME,
  SAMPLE_RATE_HEADERS,
} from '../docsContent';
import { API_BASE_URL } from '../reference.generated';
import { Code, CodeBlock } from './CodeBlock';

export function OverviewSection() {
  return (
    <section id="overview" style={docs.section} aria-labelledby="overview-title">
      <h2 id="overview-title" style={docs.h2}>
        Overview
      </h2>
      <p style={docs.p}>
        The Mind Light API lets your own tools read your organization&apos;s Mind Light record:
        grant applications, compliance posture, programs, finance, open work, and shared memory,
        plus the public nonprofit directory and world data. Every answer comes back as JSON with
        where the numbers came from.
      </p>
      <p style={docs.p}>
        Nothing writes directly. To change the record you send a proposal, and a named person in
        your organization approves or declines it in Needs you. Until they approve it, nothing
        happens.
      </p>
      <p style={docs.p}>
        Base URL: <Code>{API_BASE_URL}</Code>. The same routes also answer at{' '}
        <Code>https://mindlight.studio/api/v1</Code>. All requests use HTTPS and return JSON.
      </p>
    </section>
  );
}

export function QuickstartSection() {
  return (
    <section id="quickstart" style={docs.section} aria-labelledby="quickstart-title">
      <h2 id="quickstart-title" style={docs.h2}>
        Quickstart
      </h2>
      <h3 style={docs.h3}>1. Get access</h3>
      <p style={docs.p}>
        API access comes with the Plus and Pro plans. An owner or admin of your organization turns
        on Agent and API access in Settings, then creates a key there. Copy the key when it is
        shown: it is shown once. Keep it in an environment variable, never in code.
      </p>
      <CodeBlock label="Shell" code={'export MINDLIGHT_API_KEY="mlk_phil_..."'} />
      <h3 style={docs.h3}>2. Make your first call</h3>
      <p style={docs.p}>
        <Code>GET /me</Code> tells you which organization the key belongs to, its scopes, and the
        routes it may call.
      </p>
      <CodeBlock label="Request" code={CURL_ME} />
      <CodeBlock label="Response" code={SAMPLE_ME} />
      <h3 style={docs.h3}>3. Read your open grant applications</h3>
      <CodeBlock label="Request" code={CURL_GRANTS} />
      <CodeBlock label="Response" code={SAMPLE_GRANTS} />
      <p style={docs.p}>
        Every successful answer has the same envelope: <Code>data</Code> is the answer,{' '}
        <Code>meta</Code> carries the API version, the request id, the capability that answered,
        your organization id and how many rows came back, and <Code>provenance</Code> says which
        source the data came from and when it was read. Quote the <Code>requestId</Code> (also in
        the <Code>X-Request-Id</Code> header) when you write to support.
      </p>
    </section>
  );
}

export function AuthenticationSection() {
  return (
    <section id="authentication" style={docs.section} aria-labelledby="authentication-title">
      <h2 id="authentication-title" style={docs.h2}>
        Authentication and keys
      </h2>
      <p style={docs.p}>
        Send your key as a Bearer token on every request:{' '}
        <Code>Authorization: Bearer mlk_phil_...</Code>. The key decides the organization; no
        request can name a different one.
      </p>
      <div style={docs.tableWrap}>
        <table style={docs.table}>
          <thead>
            <tr>
              <th style={docs.th}>Scope</th>
              <th style={docs.th}>Allows</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={docs.td}>
                <Code>mcp:read</Code>
              </td>
              <td style={docs.td}>Every GET route in the reference.</td>
            </tr>
            <tr>
              <td style={docs.td}>
                <Code>mcp:stage</Code>
              </td>
              <td style={docs.td}>
                <Code>POST /proposals</Code>: staging a change for a person to approve.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul style={{ ...docs.p, paddingLeft: '1.25rem' }}>
        <li>A key is shown once, when it is created. If you lose it, create a new one.</li>
        <li>
          Rotate or revoke a key in Settings at any time. A revoked key answers <Code>401</Code> on
          the next call.
        </li>
        <li>
          One key works for both this REST API and the Mind Light MCP server, and both count against
          the same limits.
        </li>
        <li>
          API access comes with the Plus and Pro plans. On another plan every call answers{' '}
          <Code>403</Code> <Code>forbidden</Code>.
        </li>
        <li>
          If Agent and API access is switched off for your organization, or the person who created
          the key is no longer an owner or admin, every call answers <Code>403</Code>.
        </li>
        <li>
          Calls from a web page on another site are refused. Call the API from your server, not from
          a browser.
        </li>
      </ul>
    </section>
  );
}

export function RateLimitsSection() {
  return (
    <section id="rate-limits" style={docs.section} aria-labelledby="rate-limits-title">
      <h2 id="rate-limits-title" style={docs.h2}>
        Rate limits
      </h2>
      <p style={docs.p}>
        Each key may make 120 calls per minute. The limit is shared with the MCP server, so calls on
        either door count against the same minute. Every answer carries the current window:
      </p>
      <CodeBlock label="Headers" code={SAMPLE_RATE_HEADERS} />
      <p style={docs.p}>
        <Code>RateLimit-Limit</Code> is the calls allowed per window,{' '}
        <Code>RateLimit-Remaining</Code> what is left, and <Code>RateLimit-Reset</Code> the seconds
        until the window resets. Over the limit, the answer is <Code>429</Code> with{' '}
        <Code>Retry-After</Code> in seconds.
      </p>
      <p style={docs.p}>
        There is also a 24-hour row budget: 25,000 rows per organization and 10,000 per person,
        across REST and MCP together. Over budget also answers <Code>429</Code>{' '}
        <Code>rate-limited</Code>. Ask for only what you need with <Code>limit</Code>.
      </p>
    </section>
  );
}
