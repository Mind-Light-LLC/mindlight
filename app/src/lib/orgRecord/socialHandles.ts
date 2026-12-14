/** Canonical social account normalization for all 9 Wikidata nonprofit social properties. */

type S1 = 'x' | 'instagram' | 'facebook' | 'youtube' | 'linkedin';
export type SocialPlatform = S1 | 'bluesky' | 'tiktok' | 'threads' | 'mastodon';

const splitRows = (s: string) => s.split(';').map((r) => r.split('|'));
const toMap = (s: string) => Object.fromEntries(splitRows(s));

const SOCIAL_ROWS = splitRows(
  'x|P2002|X (Twitter)|x.com twitter.com mobile.twitter.com mobile.x.com|https://x.com/;instagram|P2003|Instagram|instagram.com instagr.am|https://www.instagram.com/;facebook|P2013|Facebook|facebook.com m.facebook.com mbasic.facebook.com fb.com|https://www.facebook.com/;youtube|P2397|YouTube|youtube.com m.youtube.com|https://www.youtube.com/;linkedin|P4264|LinkedIn|linkedin.com|https://www.linkedin.com/;bluesky|P12361|Bluesky|bsky.app|https://bsky.app/profile/;tiktok|P7085|TikTok|tiktok.com m.tiktok.com|https://www.tiktok.com/@;threads|P11892|Threads|threads.net threads.com|https://www.threads.net/@;mastodon|P4033|Mastodon||',
);

const socialCol = (i: number) =>
  Object.fromEntries(SOCIAL_ROWS.map((r) => [r[0], r[i]])) as Record<SocialPlatform, string>;

export const SOCIAL_PLATFORMS = SOCIAL_ROWS.map(([k]) => k as SocialPlatform);
export const [SOCIAL_PLATFORM_PROPERTIES, SOCIAL_PLATFORM_LABELS, PLAT_HOSTS, PLAT_BASE] = [
  socialCol(1),
  socialCol(2),
  socialCol(3),
  socialCol(4),
];

export type NormalizedSocialHandle = {
  platform: SocialPlatform;
  identifier: string;
  url: string;
};

const RESERVED_RE =
  /^(?:intent|share|sharer(?:\.php)?|share\.php|sharearticle|sharing|dialog|login(?:\.php)?|signup|oauth|auth|authorize_interaction|home(?:\.php)?|explore|search|i|settings|psettings|hashtag|compose|privacy|tos|policies|help|about|legal|developer|p|reels?|stories|accounts|direct|tv|watch|shorts|embed|results|feed|playlist|redirect|attribution_link|account|premium|live|jobs|learning|uas|pulse|posts|messaging|notifications|mynetwork|foryou|following|upload|tag|music|activity|plugins|flx|l\.php|recover)$/i;
const SIMPLE_RE = toMap(
  'x|^\\w{1,30}$;instagram|^[\\w.]{1,30}$;tiktok|^[\\w.]{1,24}$;threads|^[\\w.]{1,30}$',
);
const [H80, H60, BSKY_RE] = [
  /^[\w.-]{1,80}$/,
  /^[\w.-]{1,60}$/,
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/,
];
const stripAt = (v: string) => (v.startsWith('@') ? v.slice(1) : v);

export function normalizeSocialHandle(
  pl: SocialPlatform,
  rawIn?: string | null,
): NormalizedSocialHandle | null {
  const raw = typeof rawIn === 'string' ? rawIn.trim() : '';
  if (!raw || /\s/.test(raw)) return null;
  let u: URL | null = null;
  const c = /^(?:https?:)?\/\//i.test(raw)
    ? raw.replace(/^\/\//, 'https://')
    : /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(raw)
      ? `https://${raw}`
      : '';
  try {
    u = c ? new URL(c) : null;
  } catch {
    return null;
  }
  if (u && !/^https?:$/.test(u.protocol)) return null;
  const s = u ? u.pathname.split('/').filter(Boolean) : [];
  const host = u ? u.hostname.toLowerCase().replace(/^www\./, '') : '';
  if (
    u &&
    (!s.length ||
      RESERVED_RE.test(s[0]) ||
      (pl !== 'mastodon' && !PLAT_HOSTS[pl].split(' ').includes(host)))
  ) {
    return null;
  }
  const [b, r, s0, s1, pat, qId] = [
    PLAT_BASE[pl],
    stripAt(raw),
    s[0] ?? '',
    s[1] ?? '',
    SIMPLE_RE[pl],
    u?.searchParams.get('id')?.trim() ?? '',
  ];
  let res: [string, string, RegExp] | null = null;
  if (pat) {
    const sid = u ? stripAt(s0) : r;
    if (!u || !s1) res = [sid, b + sid, new RegExp(pat)];
  } else if (pl === 'facebook') {
    if (!u) res = [r, b + r, H80];
    else if (s0.toLowerCase() === 'profile.php') res = [qId, `${b}profile.php?id=${qId}`, /^\d+$/];
    else if (s0 === 'pages' && /^\d+$/.test(s[2] ?? '')) res = [s[2], b + s[2], H80];
    else if (s0 === 'pg' && s1) res = [s1, b + s1, H80];
    else if (!s1) res = [stripAt(s0), b + stripAt(s0), H80];
  } else if (pl === 'youtube') {
    if (!u && /^UC[\w-]{20,26}$/.test(raw)) res = [raw, `${b}channel/${raw}`, /./];
    else if (!u) res = [r, `${b}@${r}`, H60];
    else if (s0 === 'channel') res = [s1, `${b}channel/${s1}`, /^UC[\w-]{10,30}$/];
    else if ((s0 === 'c' || s0 === 'user') && s1) res = [s1, `${b}${s0}/${s1}`, H60];
    else if (s0[0] === '@' || !s1) res = [stripAt(s0), `${b}@${stripAt(s0)}`, H60];
  } else if (pl === 'linkedin') {
    const [lt, lid] = u
      ? s
      : (raw.includes('/') ? raw : `company/${r}`).replace(/^\/+|\/+$/g, '').split('/');
    if (/^(?:company|school|in|showcase)$/i.test(lt ?? '') && lid) {
      res = [stripAt(lid), `${b}${lt.toLowerCase()}/${stripAt(lid)}`, H80];
    }
  } else if (pl === 'bluesky' && (!u || (s.length === 2 && s0.toLowerCase() === 'profile'))) {
    const id = u ? stripAt(s1) : r;
    res = /^did:(?:plc|web):[\w.:-]+$/.test(id)
      ? [id, b + id, /./]
      : [id.toLowerCase(), b + id.toLowerCase(), BSKY_RE];
  } else if (pl === 'mastodon') {
    if (u) {
      const [h, usr] = [
        u.hostname.toLowerCase(),
        !s1 && s0[0] === '@' ? s0.slice(1) : s0 === 'users' && !s[2] ? s1 : '',
      ];
      if (h.includes('.') && H60.test(usr)) res = [`${usr}@${h}`, `https://${h}/@${usr}`, /./];
    } else {
      const m = /^([\w.-]{1,60})@([a-z0-9.-]+\.[a-z]{2,})$/i.exec(r);
      if (m) res = [`${m[1]}@${m[2].toLowerCase()}`, `https://${m[2].toLowerCase()}/@${m[1]}`, /./];
    }
  }
  const id = res?.[0] ?? '';
  return res && id && res[2].test(id) && !RESERVED_RE.test(id)
    ? { platform: pl, identifier: id, url: res[1] }
    : null;
}
