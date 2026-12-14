/**
 * The address contract between the workspace and the public route.
 *
 * These are not formatting tests. The defect T082 was opened against is that
 * the Promote subtab printed an address nothing served, so the property worth
 * pinning is that the string a nonprofit is told to hand out is the string the
 * router matches, in every form it is handed out in: copied, scanned, embedded.
 */
import { describe, expect, it } from 'vitest';
import {
  buildVolunteerEmbedSnippet,
  buildVolunteerEnquiryMailto,
  buildVolunteerSignupPath,
  displayVolunteerSignupUrl,
  volunteerEmbedUrl,
  volunteerSignupUrl,
  VOLUNTEER_SIGNUP_ORIGIN,
} from './volunteerSignupLinks';

const ROUTE_PATTERN = '/volunteer/:orgRef';

describe('the path the router serves', () => {
  it('matches the declared route shape', () => {
    // One segment under /volunteer, which is what `/volunteer/:orgRef` matches.
    const path = buildVolunteerSignupPath('all-peoples-community-center');
    expect(path.split('/').filter(Boolean)).toHaveLength(
      ROUTE_PATTERN.split('/').filter(Boolean).length,
    );
    expect(path).toBe('/volunteer/all-peoples-community-center');
  });

  it('encodes a ref that would otherwise break the path', () => {
    expect(buildVolunteerSignupPath('a/b')).toBe('/volunteer/a%2Fb');
  });
});

describe('the absolute url', () => {
  it('defaults to the canonical origin, which is mindlight.studio', () => {
    const url = volunteerSignupUrl('all-peoples');
    expect(url).toBe('https://www.mindlight.studio/volunteer/all-peoples');
    expect(url.startsWith(VOLUNTEER_SIGNUP_ORIGIN)).toBe(true);
  });

  it('honours a preview origin, so a copied link works where it was copied', () => {
    expect(volunteerSignupUrl('all-peoples', 'http://localhost:5173')).toBe(
      'http://localhost:5173/volunteer/all-peoples',
    );
  });

  it('does not double the slash when the origin carries one', () => {
    expect(volunteerSignupUrl('x', 'https://www.mindlight.studio/')).toBe(
      'https://www.mindlight.studio/volunteer/x',
    );
  });

  it('falls back to the canonical origin rather than emitting a relative link', () => {
    expect(volunteerSignupUrl('x', '')).toBe('https://www.mindlight.studio/volunteer/x');
  });

  it('drops only the scheme for display', () => {
    expect(displayVolunteerSignupUrl('https://www.mindlight.studio/volunteer/x')).toBe(
      'www.mindlight.studio/volunteer/x',
    );
  });
});

describe('the embed snippet', () => {
  it('frames the embed variant of the same page', () => {
    const snippet = buildVolunteerEmbedSnippet({ idOrSlug: 'all-peoples', orgName: 'All Peoples' });
    expect(snippet).toContain(`src="${volunteerEmbedUrl('all-peoples')}"`);
    expect(volunteerEmbedUrl('all-peoples')).toBe(
      'https://www.mindlight.studio/volunteer/all-peoples?embed=1',
    );
  });

  it('escapes the org name it puts in an attribute', () => {
    const snippet = buildVolunteerEmbedSnippet({
      idOrSlug: 'x',
      orgName: 'Kids "First" & Co',
    });
    expect(snippet).toContain('title="Volunteer with Kids &quot;First&quot; &amp; Co"');
    // A raw quote here would end the attribute and let the rest of the name
    // become markup on the nonprofit's own site.
    expect(snippet).not.toContain('"First"');
  });

  it('names the page generically when the org has no name yet', () => {
    expect(buildVolunteerEmbedSnippet({ idOrSlug: 'x', orgName: '  ' })).toContain(
      'title="Volunteer opportunities"',
    );
  });
});

describe('the enquiry mailto', () => {
  const mailto = buildVolunteerEnquiryMailto({
    email: 'team@example.org',
    orgName: 'All Peoples',
    opportunityTitle: 'Saturday food pantry',
    pageUrl: 'https://www.mindlight.studio/volunteer/all-peoples',
  });

  it('addresses the published contact', () => {
    expect(mailto.startsWith('mailto:team@example.org?')).toBe(true);
  });

  it('names the posting in the subject, so staff know which one', () => {
    expect(mailto).toContain('subject=Volunteering%3A%20Saturday%20food%20pantry');
  });

  it('encodes spaces as %20 rather than +, which mail clients show literally', () => {
    const query = mailto.slice(mailto.indexOf('?') + 1);
    expect(query).not.toContain('+');
    expect(decodeURIComponent(query)).toContain('A little about me:');
  });

  it('falls back to the org when there is no posting title', () => {
    const generic = buildVolunteerEnquiryMailto({
      email: 'team@example.org',
      orgName: 'All Peoples',
    });
    expect(decodeURIComponent(generic)).toContain('subject=Volunteering with All Peoples');
    expect(decodeURIComponent(generic)).toContain('I would like to volunteer with you.');
  });
});
