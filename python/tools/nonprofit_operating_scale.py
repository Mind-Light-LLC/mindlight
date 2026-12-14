"""Infer nonprofits.operating_scale.

MIRRORS src/utils/operatingScaleClassifier.ts. The TypeScript module is canonical.
When you change a rule, a token list or a ceiling there, change it here in the same
commit: this is the copy the Python import pipeline actually calls, so drift between
the two means the map classifies an organization differently from the importer that
created it.

operating_scale is not a claim about how far an organization's work reaches. It
decides WHEN A PIN BECOMES VISIBLE: global renders from space and competes for 100
slots at the default camera, local appears at zoom 7.5. Read every rule as "should
this pin be visible from here".

What this replaced, and why. The previous implementation scanned bare substrings
across name + description + issue + solution + mission_statement + tagline and
promoted on any hit, then promoted AGAIN on revenue (>= $5M implied national).
Validated against 3,281 Los Angeles organizations from the IRS Business Master File,
it produced:

    U S MERCHANT MARINE VETERANS OF WORLD WAR II   "WORLD"  -> global
    GOETHE INTERNATIONAL CHARTER SCHOOLS           a school -> global
    INTERNATIONAL INSTITUTE OF LOS ANGELES         an LA org -> global

Now: filed evidence first, name shape second, and ceilings that ONLY demote.
"""

from __future__ import annotations

import re
from typing import Any, Dict, Optional

RANK = {'local': 0, 'regional': 1, 'national': 2, 'global': 3}

# Phrases removed before token matching, because each contains a scope token as a
# fragment of an unrelated proper noun.
BLOCKED_PHRASES = (
    'WORLD WAR',
    'OLD WORLD',
    'NEW WORLD',
    'WORLD CLASS',
    'WORLD TRADE CENTER',
    'THIRD WORLD',
    'INTERNATIONAL SCHOOL',
    'INTERNATIONAL CHARTER',
    'INTERNATIONAL ACADEMY',
    'INTERNATIONAL BACCALAUREATE',
    'INTERNATIONAL PRESCHOOL',
)

GLOBAL_TOKENS = re.compile(r'\b(INTERNATIONAL|WORLDWIDE|GLOBAL|INTERCONTINENTAL)\b')
NATIONAL_TOKENS = re.compile(
    r'\b(NATIONAL|NATIONWIDE|AMERICAN|AMERICA|USA|U\s+S\s+A|UNITED\s+STATES|U\s+S)\b'
)
REGIONAL_TOKENS = re.compile(
    r'\b(GREATER|SOUTHERN\s+CALIFORNIA|NORTHERN\s+CALIFORNIA|SO\s+CAL|COUNTY|VALLEY'
    r'|METROPOLITAN|REGIONAL|TRI\s+CITY|BASIN)\b'
)

# Institutions that serve whoever can physically reach a campus. NTEE B2x/B3x are
# elementary and secondary schools.
SITE_BOUND_NAME = re.compile(r'\b(SCHOOL|SCHOOLS|ACADEMY|PRESCHOOL|MONTESSORI|CHARTER)\b')

EXPLICIT = {
    'global': 'global',
    'international': 'global',
    'worldwide': 'global',
    'national': 'national',
    'regional': 'regional',
    'state': 'regional',
    'statewide': 'regional',
    'local': 'local',
}


def normalize_for_tokens(value: Optional[str]) -> str:
    """Uppercase, punctuation to spaces, collapse runs. Keeps token boundaries honest."""
    if not value:
        return ''
    return re.sub(r'\s+', ' ', re.sub(r'[^A-Z0-9]+', ' ', str(value).upper())).strip()


def scale_ceiling_for_revenue(revenue: Any) -> str:
    """Highest tier an organization of this size may occupy. Unknown means no ceiling."""
    try:
        rev = float(revenue or 0)
    except (TypeError, ValueError):
        rev = 0.0
    if rev <= 0:
        return 'global'
    if rev < 1_000_000:
        return 'regional'
    if rev < 5_000_000:
        return 'national'
    return 'global'


def _strip_blocked(normalized: str) -> str:
    out = normalized
    for phrase in BLOCKED_PHRASES:
        out = out.replace(phrase, ' ')
    return re.sub(r'\s+', ' ', out).strip()


def _is_site_bound(normalized_name: str, ntee: str) -> bool:
    if re.match(r'^B[23]', ntee or ''):
        return True
    return bool(SITE_BOUND_NAME.search(normalized_name))


# Trailing \w* rather than \b: a closing boundary rejects the adverbial forms these
# fields are actually written in. "Serves internationally" failed \binternational\b
# because the word continues past the boundary, then fell through to the place-name
# branch and came back local. Leading \b is kept, so "national" cannot match inside
# "international".
AREA_GLOBAL = re.compile(
    r'\b(international|global|worldwide|overseas|multiple countries|cross[- ]border)\w*'
)
AREA_NATIONAL = re.compile(
    r'\b(national|nationwide|countrywide)\w*|\ball 50 states\b|\bacross the (us|country|nation)\b'
)
AREA_REGIONAL = re.compile(
    r'\b(regional|region|statewide|state[- ]wide|multi[- ]county|counties|county|tri[- ]state'
    r'|metro|metropolitan|greater|valley|basin)\w*'
)
AREA_LOCAL = re.compile(
    r'\b(local|city|citywide|neighborhood|neighbourhood|community|district|town|township'
    r'|borough|village|campus|area|vicinity|surrounding)\w*'
)


def _looks_like_proper_noun(raw: str) -> bool:
    """A place name is capitalized. Prose written into the field usually is not."""
    parts = (raw or '').strip().split()
    return bool(parts) and parts[0][:1].isupper()


# Word count above which an unrecognized value is prose, not a place name.
MAX_PLACE_NAME_WORDS = 6


def read_service_area(raw: Optional[str]):
    """Return (scale, kind) or None. Mirrors readServiceArea in the TypeScript.

    The first version matched scope words only, and BOTH values that actually exist
    in production fell straight through it:

        "Pasadena area"       -- a bare place name, no scope word
        "Los Angeles County"  -- the regex had multi-county, not county

    So the rung existed and never once fired.
    """
    a = (raw or '').lower().strip()
    if not a:
        return None
    if AREA_GLOBAL.search(a):
        return 'global', 'scope_word'
    if AREA_NATIONAL.search(a):
        return 'national', 'scope_word'
    # Regional before local so "Los Angeles County" is a county claim, not a city one.
    if AREA_REGIONAL.search(a):
        return 'regional', 'scope_word'
    if AREA_LOCAL.search(a):
        return 'local', 'scope_word'

    words = [w for w in a.split() if w]
    if 0 < len(words) <= MAX_PLACE_NAME_WORDS and _looks_like_proper_noun(raw or ''):
        return 'local', 'place_name'
    return None


def _ladder(name, city, ntee, affiliation, group, service_area=None):
    normalized = normalize_for_tokens(name)
    searchable = _strip_blocked(normalized)
    ntee = (ntee or '').strip().upper()
    aff = (affiliation or '').strip()
    grp = (group or '').strip().lstrip('0')

    if aff in ('6', '9') and grp:
        return 'local', 'irs.affiliation.subordinate', (
            f'IRS BMF lists this as a subordinate organization under group exemption {group}, '
            'so it is a local chapter regardless of the parent name.'
        )
    if aff == '1' and grp:
        return 'national', 'irs.affiliation.central', (
            f'IRS BMF lists this as the central organization of group exemption {group}, '
            'which implies subordinates beyond this locality.'
        )
    if ntee.startswith('Q'):
        return 'global', 'ntee.major.q', (
            f'NTEE code {ntee} places this in major group Q, international and foreign affairs.'
        )
    area_verdict = read_service_area(service_area)
    if area_verdict:
        area_scale, kind = area_verdict
        rationale = (
            f'The service_area field states "{service_area}".'
            if kind == 'scope_word'
            else (
                f'The service_area field names a place ("{service_area}") rather than a '
                'scope, which reads as a locality claim.'
            )
        )
        return area_scale, f'service_area.{area_scale}', rationale

    if GLOBAL_TOKENS.search(searchable):
        return 'global', 'name.token.global', (
            'Organization name carries an international scope token.'
        )
    if NATIONAL_TOKENS.search(searchable):
        return 'national', 'name.token.national', (
            'Organization name carries a national scope token.'
        )
    if REGIONAL_TOKENS.search(searchable):
        return 'regional', 'name.token.regional', (
            'Organization name carries a regional scope token.'
        )

    normalized_city = normalize_for_tokens(city)
    if normalized_city and normalized_city in normalized:
        return 'local', 'name.matches.city', (
            f'Organization name contains its own city ({city}), indicating a '
            'single-community footprint.'
        )

    return 'local', 'default.local', (
        'No scope signal found in filed structure, NTEE code, or name. Defaulted to local.'
    )


def classify_operating_scale(
    name: Optional[str] = None,
    city: Optional[str] = None,
    ntee_code: Optional[str] = None,
    affiliation_code: Optional[str] = None,
    group_exemption_number: Optional[str] = None,
    revenue: Any = None,
    service_area: Optional[str] = None,
) -> Dict[str, Any]:
    """Return {'scale', 'rule', 'rationale', 'ceiling_applied'}. Pure and deterministic."""
    base, rule, rationale = _ladder(
        name, city, ntee_code, affiliation_code, group_exemption_number, service_area
    )

    normalized_name = normalize_for_tokens(name)
    ntee = (ntee_code or '').strip().upper()
    from_name = rule.startswith('name.')

    site_bound = from_name and _is_site_bound(normalized_name, ntee)
    normalized_city = normalize_for_tokens(city)
    city_anchored = from_name and bool(normalized_city) and normalized_city in normalized_name

    revenue_ceiling = scale_ceiling_for_revenue(revenue)
    heuristic_cap = 'regional' if (site_bound or city_anchored) else None
    ceiling = (
        heuristic_cap
        if heuristic_cap and RANK[heuristic_cap] < RANK[revenue_ceiling]
        else revenue_ceiling
    )

    if RANK[base] <= RANK[ceiling]:
        return {'scale': base, 'rule': rule, 'rationale': rationale, 'ceiling_applied': False}

    if site_bound:
        kind = 'sitebound'
        reason = (
            'it is a campus-based institution, which serves whoever can reach it '
            'rather than a wider footprint'
        )
    elif city_anchored:
        kind = 'cityanchored'
        reason = f'its name is anchored to {city}, indicating it serves that community'
    else:
        kind = 'revenue'
        reason = (
            f'reported revenue of ${float(revenue):,.0f} does not support the {base} tier '
            'on the discovery map'
        )

    return {
        'scale': ceiling,
        'rule': f'{rule}+ceiling.{kind}',
        'rationale': f'{rationale} Capped at {ceiling} because {reason}.',
        'ceiling_applied': True,
    }


# --- record-level adapters, the public API this module already exposed -------------


def _infer_with_reason(
    record: Dict[str, Any], country_code: Optional[str] = None
) -> Dict[str, Any]:
    explicit = EXPLICIT.get((record.get('operating_scale') or '').lower().strip())
    if explicit:
        return {
            'scale': explicit,
            'rule': 'explicit.column',
            'rationale': 'operating_scale was already set on the record and is trusted as-is.',
            'ceiling_applied': False,
        }

    # REMOVED 2026-08-12: a blanket `country != US -> national` promotion.
    #
    # It was never a claim about reach. It existed because the map gated visibility on
    # a categorical scale match, so a truthful `local` made a non-US organization
    # invisible at every tier a viewer was likely to be on: the only way to render a
    # Yorkshire preschool at all was to call it national. The cost was that it then
    # leaked onto every OTHER country's national view, which is how UK village halls
    # turned up on a Californian regional map.
    #
    # The map no longer gates on scale (src/features/map/visibility/mapVisibility.ts:
    # the viewport is the only geographic gate and scale is a ranking weight, with
    # relevance that never reaches zero). A non-US organization is therefore fully
    # visible whenever the camera is over it while carrying a TRUE scale, so the
    # workaround is not merely unnecessary, it is now the only thing making the value
    # wrong. Non-US records fall through to the same evidence below as everyone else.
    #
    # The evidence itself is US-centric (IRS NTEE, BMF affiliation, group exemption),
    # so a non-US record usually has none of it and lands on name shape or the
    # conservative default. That is the honest answer for a record we know little
    # about, and it is the assumption that renders correctly: presumed to serve its
    # own area, shown when you look there.

    revenue = (
        record.get('annual_revenue') or record.get('revenue') or record.get('total_revenue')
    )
    return classify_operating_scale(
        name=record.get('name'),
        city=record.get('city'),
        ntee_code=record.get('ntee_code'),
        affiliation_code=record.get('affiliation_code') or record.get('AFFILIATION'),
        group_exemption_number=(
            record.get('group_exemption_number') or record.get('GROUP')
        ),
        revenue=revenue,
        service_area=record.get('service_area'),
    )


def infer_operating_scale_verdict(
    record: Dict[str, Any], country_code: Optional[str] = None
) -> Dict[str, Any]:
    """Return {'scale', 'rule', 'rationale', 'ceiling_applied'} without mutating the record."""
    return _infer_with_reason(record, country_code)


def infer_operating_scale(record: Dict[str, Any], country_code: Optional[str] = None) -> str:
    """Returns one of: 'local' | 'regional' | 'national' | 'global'."""
    return infer_operating_scale_verdict(record, country_code)['scale']


def apply_operating_scale(
    record: Dict[str, Any], country_code: Optional[str] = None
) -> Dict[str, Any]:
    """Set operating_scale AND operating_scale_rationale on the record.

    The rationale is now always written. It was previously set only for non-US rows,
    which is why the column is empty on every live organization and no scale
    assignment can be audited after the fact.
    """
    verdict = infer_operating_scale_verdict(record, country_code)
    record['operating_scale'] = verdict['scale']
    record['operating_scale_rationale'] = verdict['rationale']
    return record
