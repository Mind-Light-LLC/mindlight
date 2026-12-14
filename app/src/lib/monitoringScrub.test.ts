import { describe, it, expect } from 'vitest';
import {
  REDACTED,
  scrubDomTarget,
  scrubMonitoringBreadcrumb,
  scrubMonitoringEvent,
  scrubText,
  scrubUrl,
} from './monitoringScrub';

describe('scrubText', () => {
  it('redacts an email but keeps the surrounding message readable', () => {
    expect(scrubText('Failed to load donor sarah.chen@example.org')).toBe(
      `Failed to load donor ${REDACTED}`,
    );
  });

  it('redacts a JWT', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVPmB92K27uhbUJU1p1r';
    expect(scrubText(`token ${jwt}`)).not.toContain(jwt);
  });

  it('redacts a US phone number', () => {
    expect(scrubText('call 415-555-0142 back')).toBe(`call ${REDACTED} back`);
  });

  it('redacts a key=value secret while keeping the key', () => {
    expect(scrubText('apikey=sb_secret_abc123XYZ')).toBe(`apikey=${REDACTED}`);
  });

  it('leaves an ordinary error message alone', () => {
    const message = "Cannot read properties of undefined (reading 'map')";
    expect(scrubText(message)).toBe(message);
  });

  it('redacts a bare bearer token separated by whitespace', () => {
    expect(scrubText('auth failed with Bearer SYNTHETIC_TOKEN_123 on retry')).toBe(
      `auth failed with Bearer ${REDACTED} on retry`,
    );
  });

  it('redacts a Luhn-valid 16-digit run', () => {
    expect(scrubText('card 4111111111111111 declined')).toBe(`card ${REDACTED} declined`);
  });

  it('keeps a 13-digit epoch that fails Luhn', () => {
    expect(scrubText('queued at 1758079000000')).toBe('queued at 1758079000000');
  });

  it('redacts a JSON-quoted credential key while keeping the key', () => {
    const json = JSON.stringify({
      message: 'dup',
      password: 'hunter2hunter2',
      token: 'SYNTHETIC_TOKEN_123',
    });
    const out = scrubText(json);
    expect(out).not.toContain('hunter2hunter2');
    expect(out).not.toContain('SYNTHETIC_TOKEN_123');
    expect(out).toContain('"message":"dup"');
    expect(out).toContain(`"password"=${REDACTED}`);
    expect(out).toContain(`"token"=${REDACTED}`);
  });
});

describe('scrubUrl', () => {
  it('keeps origin and path', () => {
    expect(scrubUrl('https://www.mindlight.studio/dashboard/stars')).toBe(
      'https://www.mindlight.studio/dashboard/stars',
    );
  });

  it('redacts an invite token but keeps the key', () => {
    expect(scrubUrl('https://www.mindlight.studio/join?token=abc123')).toBe(
      `https://www.mindlight.studio/join?token=${REDACTED}`,
    );
  });

  it('redacts OAuth code and state', () => {
    expect(scrubUrl('/auth/callback?code=4/0AY&state=xyz')).toBe(
      `/auth/callback?code=${REDACTED}&state=${REDACTED}`,
    );
  });

  it('redacts a Supabase PostgREST filter value carrying a donor email', () => {
    const url = 'https://db.supabase.co/rest/v1/donors?select=*&email=eq.sarah.chen@example.org';
    const scrubbed = scrubUrl(url);
    expect(scrubbed).not.toContain('sarah.chen@example.org');
    expect(scrubbed).toBe(
      `https://db.supabase.co/rest/v1/donors?select=${REDACTED}&email=${REDACTED}`,
    );
  });

  it('redacts a Supabase auth fragment', () => {
    const scrubbed = scrubUrl('https://www.mindlight.studio/#access_token=ey.aa.bb&type=recovery');
    expect(scrubbed).not.toContain('ey.aa.bb');
    expect(scrubbed).toContain('type=recovery');
  });

  it('keeps allowlisted analytics and navigation params', () => {
    expect(scrubUrl('/dashboard/stars?dtab=grants&utm_source=newsletter')).toBe(
      '/dashboard/stars?dtab=grants&utm_source=newsletter',
    );
  });

  it('redacts an email sitting in a path segment', () => {
    expect(scrubUrl('/invite/sarah.chen@example.org')).toBe(`/invite/${REDACTED}`);
  });
});

describe('scrubDomTarget', () => {
  it('redacts a donor name bound into aria-label, keeping the selector skeleton', () => {
    const target = 'div#receipts > tr.donor-row[aria-label="Sarah Chen, $250"] > button.view';
    expect(scrubDomTarget(target)).toBe(
      `div#receipts > tr.donor-row[aria-label="${REDACTED}"] > button.view`,
    );
  });

  it('redacts an uploaded file name bound into title and alt', () => {
    const target = 'img.thumb[title="2025 Board Minutes - Chen.pdf"][alt="2025 Board Minutes"]';
    const scrubbed = scrubDomTarget(target);
    expect(scrubbed).not.toContain('Chen.pdf');
    expect(scrubbed).toBe(`img.thumb[title="${REDACTED}"][alt="${REDACTED}"]`);
  });
});

describe('scrubMonitoringBreadcrumb', () => {
  it('scrubs the url on a fetch breadcrumb and drops the body', () => {
    const scrubbed = scrubMonitoringBreadcrumb({
      category: 'fetch',
      data: {
        url: 'https://db.supabase.co/rest/v1/donors?email=eq.sarah.chen@example.org',
        method: 'GET',
        body: { email: 'sarah.chen@example.org' },
      },
    });
    expect(JSON.stringify(scrubbed)).not.toContain('sarah.chen@example.org');
    expect((scrubbed.data as Record<string, unknown>).body).toBeUndefined();
    expect((scrubbed.data as Record<string, unknown>).method).toBe('GET');
  });

  it('scrubs navigation from/to urls', () => {
    const scrubbed = scrubMonitoringBreadcrumb({
      category: 'navigation',
      data: { from: '/join?token=abc123', to: '/dashboard/stars?dtab=grants' },
    });
    const data = scrubbed.data as Record<string, unknown>;
    expect(data.from).toBe(`/join?token=${REDACTED}`);
    expect(data.to).toBe('/dashboard/stars?dtab=grants');
  });

  it('scrubs dom attributes on a ui.click breadcrumb', () => {
    const scrubbed = scrubMonitoringBreadcrumb({
      category: 'ui.click',
      message: 'button.pay[aria-label="Sarah Chen"]',
    });
    expect(scrubbed.message).toBe(`button.pay[aria-label="${REDACTED}"]`);
  });

  it('scrubs a console breadcrumb message', () => {
    const scrubbed = scrubMonitoringBreadcrumb({
      category: 'console',
      message: 'save failed for sarah.chen@example.org',
    });
    expect(scrubbed.message).toBe(`save failed for ${REDACTED}`);
  });
});

describe('scrubMonitoringEvent', () => {
  it('scrubs the request url and drops body, cookies and headers', () => {
    const scrubbed = scrubMonitoringEvent({
      request: {
        url: 'https://www.mindlight.studio/join?token=abc123',
        data: { email: 'sarah.chen@example.org' },
        cookies: { sb_session: 'abc' },
        headers: { Authorization: 'Bearer abc' },
        query_string: 'token=abc123',
      },
    } as never);

    const request = scrubbed.request as Record<string, unknown>;
    expect(request.url).toBe(`https://www.mindlight.studio/join?token=${REDACTED}`);
    expect(request.data).toBeUndefined();
    expect(request.cookies).toBeUndefined();
    expect(request.headers).toBeUndefined();
    expect(request.query_string).toBe(`token=${REDACTED}`);
    expect(JSON.stringify(scrubbed)).not.toContain('sarah.chen@example.org');
  });

  it('scrubs exception values and extra, and leaves stack frames untouched', () => {
    const scrubbed = scrubMonitoringEvent({
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'no donor record for sarah.chen@example.org',
            stacktrace: {
              frames: [
                { filename: 'https://www.mindlight.studio/assets/index-abc.js', lineno: 12 },
              ],
            },
          },
        ],
      },
      extra: { email: 'sarah.chen@example.org', componentStack: 'at GrantsView' },
    } as never);

    const values = scrubbed.exception?.values ?? [];
    expect(values[0]?.value).toBe(`no donor record for ${REDACTED}`);
    expect(values[0]?.stacktrace?.frames?.[0]?.filename).toBe(
      'https://www.mindlight.studio/assets/index-abc.js',
    );
    const extra = scrubbed.extra as Record<string, unknown>;
    expect(extra.email).toBe(REDACTED);
    expect(extra.componentStack).toBe('at GrantsView');
  });

  it('scrubs every breadcrumb attached to the event', () => {
    const scrubbed = scrubMonitoringEvent({
      breadcrumbs: [
        { category: 'ui.click', message: 'tr[aria-label="Sarah Chen"]' },
        { category: 'fetch', data: { url: '/rest/v1/donors?email=eq.sarah.chen@example.org' } },
      ],
    } as never);
    expect(JSON.stringify(scrubbed)).not.toContain('Sarah Chen');
    expect(JSON.stringify(scrubbed)).not.toContain('sarah.chen@example.org');
  });
});
