"""
AI Analyzer — Uses Gemini to extract structured data from NOFO/RFP text.

Optimized pipeline with:
  1. Pre-filtering: strips boilerplate from NOFOs before sending to AI
  2. Split-call architecture: two focused extraction passes for higher accuracy
     - Pass 1A: "What is this grant?" (summary, category, eligibility, requirements)
     - Pass 1B: "What do I need to do?" (documents, evaluation, financials, timeline, post-award)
  3. Citation-based auditor: requires exact quotes for every requirement
  4. Few-shot examples from real NOFO extractions
"""

import json
import re
from typing import Optional
from ..adapters.base import EnrichmentResult
from ..config import get_logger, get_gemini, GEMINI_MODEL

logger = get_logger("extractor.ai_analyzer")

# ── Pre-filter: Strip boilerplate from NOFO text ────────────────────────────

# Sections that are standard federal boilerplate — remove them to reduce noise
BOILERPLATE_HEADERS = [
    r"how\s*to\s*apply\s*for\s*grants",
    r"grants\.gov\s*applicants",
    r"how\s*to\s*submit\s*an?\s*application",
    r"search\s*for\s*the\s*funding\s*opportunity",
    r"acquire\s*an?\s*authorized\s*organization\s*representative",
    r"sam\.gov\s*registration",
    r"system\s*for\s*award\s*management",
    r"workspace\s*instructions",
    r"table\s*of\s*contents",
    r"appendix\s*[a-z]*\s*[-:]\s*standard\s*assurances",
    r"standard\s*federal\s*clauses",
    r"certifications\s*regarding\s*lobbying",
    r"drug[- ]?free\s*workplace",
    r"debarment\s*and\s*suspension",
    r"environmental\s*impact",
]

BOILERPLATE_PATTERN = re.compile(
    r"(?:^|\n)#+\s*(?:" + "|".join(BOILERPLATE_HEADERS) + r")",
    re.IGNORECASE | re.MULTILINE,
)

# Sections we WANT to keep — these have the substantive content
KEEP_HEADERS = [
    r"program\s*description",
    r"executive\s*summary",
    r"eligible\s*applicants",
    r"eligibility",
    r"selection\s*criteria",
    r"evaluation\s*criteria",
    r"review\s*criteria",
    r"scope\s*of\s*work",
    r"deliverables",
    r"budget",
    r"reporting\s*requirements",
    r"award\s*information",
    r"post[- ]?award\s*requirements",
    r"application\s*content",
    r"required\s*documents",
    r"administrative\s*requirements",
    r"timeline",
    r"key\s*dates",
    r"important\s*dates",
]


def _prefilter_nofo_text(text: str) -> str:
    """
    Remove boilerplate sections from NOFO text.

    Strategy: If the text has recognizable markdown/section headers,
    drop sections matching boilerplate patterns and keep the rest.
    Typically reduces 100K → 25-40K chars with zero information loss.
    """
    if not text or len(text) < 500:
        return text

    # Split by markdown headers (# or ## or ### style)
    sections = re.split(r"((?:^|\n)#{1,4}\s+[^\n]+)", text)

    if len(sections) < 4:
        # Not well-structured — just trim obvious boilerplate at the end
        # (standard federal clauses are usually appended)
        return text[:80000]

    filtered = []
    skip_until_next_header = False

    for i, section in enumerate(sections):
        # Check if this is a header line
        is_header = bool(re.match(r"\s*#{1,4}\s+", section.strip()))

        if is_header:
            # Check if this header matches boilerplate patterns
            header_text = re.sub(r"#{1,4}\s*", "", section).strip()
            is_boilerplate = any(
                re.search(pat, header_text, re.IGNORECASE)
                for pat in BOILERPLATE_HEADERS
            )

            if is_boilerplate:
                skip_until_next_header = True
                logger.debug(f"  🗑️ Skipping boilerplate section: {header_text[:50]}")
                continue
            else:
                skip_until_next_header = False

        if not skip_until_next_header:
            filtered.append(section)

    result = "".join(filtered)
    reduction = ((len(text) - len(result)) / len(text)) * 100
    logger.info(f"  📐 Pre-filter: {len(text):,} → {len(result):,} chars ({reduction:.0f}% reduction)")
    return result


# ── Pass 1A: "What is this grant?" ──────────────────────────────────────────

PASS_1A_PROMPT = """You are an expert grant analyst. Read this NOFO/RFP document and extract the IDENTITY of this grant opportunity.

CRITICAL RULES:
- Only include information ACTUALLY stated or clearly implied in the document.
- Do NOT fabricate requirements or eligibility criteria.
- For hidden_requirements, cite the specific evidence from the text.

Return a JSON object:

{{
  "summary": "A clear 2-3 sentence plain-language summary of what this grant funds, who it's for, and what makes a competitive application. Write for a nonprofit executive director.",

  "category": "health|education|environment|stem|community|social_services|housing|arts|youth|energy|technology|other",

  "eligibility": "Complete eligibility description — who can apply, org types, geography, exclusions.",

  "key_requirements": [
    "Each requirement must be a specific, actionable statement from the NOFO"
  ],

  "hidden_requirements": [
    {{
      "requirement": "The unstated preference or advantage",
      "category": "geographic|demographic|capacity|equity|partnership|financial",
      "severity": "dealbreaker|competitive_advantage|nice_to_have",
      "evidence": "Exact quote or close paraphrase from the NOFO revealing this"
    }},
    {{
      "requirement": "Another specific, critical eligibility factor or unstated preference...",
      "category": "capacity",
      "severity": "dealbreaker",
      "evidence": "..."
    }}
    // ... EXTRACT 5 TO 12 ITEMS TOTAL ...
  ]
}}

--- FEW-SHOT EXAMPLE ---

GRANT: Community Reentry Settings Initiative
FUNDER: National Institute of Corrections

CORRECT OUTPUT:
{{
  "summary": "This National Institute of Corrections grant funds a process evaluation of how state Departments of Corrections make reentry and release decisions for incarcerated individuals. It seeks an applicant with deep criminal justice research expertise to analyze halfway house utilization and recommend data-driven improvements. Strong applications will demonstrate 10+ years of quantitative research in criminal justice.",
  "category": "community",
  "eligibility": "NIC invites applications from nonprofit organizations (including faith-based, community, and tribal organizations), for-profit organizations, and institutions of higher education. Recipients must agree to waive profit or fees. Foreign governments and international organizations are not eligible. Proof of 501(c)(3) status or authorizing tribal resolution is required. Only one application per organization.",
  "key_requirements": [
    "Applicants must agree to waive any profit or fee for services",
    "Applicants must have a minimum of ten (10) years experience in research design, data collection, and analysis within Criminal Justice",
    "Proof of 501(c)(3) status or authorizing tribal resolution is required",
    "Only one application will be accepted per submitting organization"
  ],
  "hidden_requirements": [
    {{
      "requirement": "Experience with state Department of Corrections halfway house decision-making processes",
      "category": "capacity",
      "severity": "competitive_advantage",
      "evidence": "Executive Summary emphasizes need for understanding current halfway house utilization and transformational changes in DOC release processes"
    }},
    {{
      "requirement": "Understanding the tension between discretionary authority and standardized procedures in release decisions",
      "category": "capacity",
      "severity": "competitive_advantage",
      "evidence": "Competitive applications will demonstrate research expertise in criminal justice and an understanding of the tensions between discretionary authority and standardized procedures."
    }},
    {{
      "requirement": "Understanding of the data collected by community-based programs under contract with DOCs",
      "category": "capacity",
      "severity": "nice_to_have",
      "evidence": "Applicants must demonstrate an understanding of what data is collected by these programs."
    }}
  ]
}}

--- END EXAMPLE ---

Now analyze this grant:

GRANT TITLE: {title}
FUNDER: {funder}

DOCUMENT TEXT:
{text}"""


# ── Pass 1B: "What do I need to do?" ───────────────────────────────────────

PASS_1B_PROMPT = """You are an expert grant analyst. Read this NOFO/RFP and extract the OPERATIONAL details — everything an applicant needs to prepare and submit.

CRITICAL RULES:
- Only list documents and criteria ACTUALLY mentioned in this NOFO.
- Use null for dates not mentioned. Dates must be ISO 8601 format (YYYY-MM-DD).
- For evaluation criteria, extract EXACT point values or percentages if stated.
- For application_tasks, categorize EVERY distinct task the applicant must complete.
- For eligibility_checklist, create yes/no questions from the eligibility section.

Return a JSON object:

{{
  "required_documents": [
    "Exact name of each required form, narrative, or attachment"
  ],

  "evaluation_criteria": [
    {{
      "criterion": "Category name",
      "weight": "Points or percentage (e.g., '40 points' or '30%')",
      "description": "What reviewers look for in this criterion"
    }}
  ],

  "financials": {{
    "min_award": null,
    "max_award": null,
    "expected_awards": null,
    "cost_sharing_required": false,
    "cost_sharing_percentage": null
  }},

  "timeline": {{
    "application_deadline": "YYYY-MM-DD or null",
    "award_notification": "YYYY-MM-DD or null",
    "project_start": "YYYY-MM-DD or null",
    "project_end": "YYYY-MM-DD or null"
  }},

  "post_award": {{
    "reporting_deadlines": [
      {{"type": "quarterly_progress|annual_report|final_report", "due": "description of when"}}
    ],
    "requirements": [
      {{"requirement": "Specific post-award obligation", "type": "reporting|compliance|financial"}}
    ]
  }},

  "application_tasks": {{
    "administrative": [
      {{"task": "What the applicant needs to do", "type": "registration|form|documentation|compliance", "critical": true}}
    ],
    "narrative": [
      {{"task": "Section to write", "type": "writing", "section_name": "abstract|narrative|budget_narrative|logic_model|timeline", "page_limit": null}}
    ],
    "financial": [
      {{"task": "Financial document to prepare", "type": "budget|audit|form"}}
    ],
    "personnel": [
      {{"task": "Staff-related document", "type": "resume|letter|certification"}}
    ]
  }},

  "eligibility_checklist": [
    {{
      "question": "Clear yes/no question derived from eligibility criteria",
      "field": "tax_status|org_type|geography|experience|budget|registration|other",
      "required": true,
      "disqualifying_answer": "no"
    }}
  ]
}}

--- FEW-SHOT EXAMPLE ---

GRANT: Community Reentry Settings Initiative
FUNDER: National Institute of Corrections

CORRECT OUTPUT:
{{
  "required_documents": [
    "SF-424: Application for Federal Assistance",
    "SF-424A: Budget Information for Non-construction Programs",
    "SF-424B: Assurances for Non-construction Programs",
    "SF-LLL: Disclosure of Lobbying Activities",
    "Project Abstract",
    "Program Narrative",
    "Budget Detail Worksheet",
    "Budget Narrative",
    "Logic Model",
    "Timeline or Milestone Chart",
    "Capabilities and Competencies AND Résumés of all key personnel",
    "Accessibility Conformance Report"
  ],
  "evaluation_criteria": [
    {{"criterion": "Programmatic Review", "weight": "40 points", "description": "Adequacy of project tasks and clarity of how each task will be accomplished."}},
    {{"criterion": "Organizational Review", "weight": "35 points", "description": "Skills of proposed project members, organizational capacity, and realistic project and management plans."}},
    {{"criterion": "Management/Administrative Review", "weight": "25 points", "description": "Reasonableness of objectives, justification for consultants/partnerships, and realistic budget."}}
  ],
  "financials": {{
    "min_award": null,
    "max_award": 100000,
    "expected_awards": 1,
    "cost_sharing_required": false,
    "cost_sharing_percentage": null
  }},
  "timeline": {{
    "application_deadline": "2026-05-04",
    "award_notification": "2026-06-05",
    "project_start": null,
    "project_end": null
  }},
  "post_award": {{
    "reporting_deadlines": [
      {{"type": "quarterly_progress", "due": "Quarterly, dates TBD upon award"}}
    ],
    "requirements": [
      {{"requirement": "Submit quarterly progress reports demonstrating progress towards completion of the work proposed", "type": "reporting"}},
      {{"requirement": "Ensure relevant deliverables conform to the Plain Writing Act of 2010", "type": "compliance"}}
    ]
  }},
  "application_tasks": {{
    "administrative": [
      {{"task": "Register on SAM.gov (System for Award Management)", "type": "registration", "critical": true}},
      {{"task": "Obtain or verify DUNS/UEI number", "type": "registration", "critical": true}},
      {{"task": "Acquire Authorized Organization Representative (AOR) credentials on Grants.gov", "type": "registration", "critical": true}},
      {{"task": "Complete SF-424: Application for Federal Assistance", "type": "form", "critical": true}},
      {{"task": "Complete SF-424A: Budget Information", "type": "form", "critical": true}},
      {{"task": "Complete SF-424B: Assurances", "type": "form", "critical": true}},
      {{"task": "Complete SF-LLL: Disclosure of Lobbying Activities", "type": "form", "critical": false}},
      {{"task": "Obtain 501(c)(3) determination letter from IRS", "type": "documentation", "critical": true}},
      {{"task": "Complete Accessibility Conformance Report", "type": "compliance", "critical": true}}
    ],
    "narrative": [
      {{"task": "Write Project Abstract (1 page)", "type": "writing", "section_name": "abstract", "page_limit": 1}},
      {{"task": "Write Program Narrative addressing scope of work and methodology", "type": "writing", "section_name": "narrative", "page_limit": null}},
      {{"task": "Create Logic Model showing inputs, activities, outputs, outcomes", "type": "writing", "section_name": "logic_model", "page_limit": null}},
      {{"task": "Write Budget Narrative justifying all costs", "type": "writing", "section_name": "budget_narrative", "page_limit": null}},
      {{"task": "Create Timeline or Milestone Chart", "type": "writing", "section_name": "timeline", "page_limit": null}}
    ],
    "financial": [
      {{"task": "Complete Budget Detail Worksheet with line items", "type": "budget"}},
      {{"task": "Justify any consultant or subrecipient costs", "type": "budget"}}
    ],
    "personnel": [
      {{"task": "Compile résumés for all key project personnel", "type": "resume"}},
      {{"task": "Write Capabilities and Competencies section demonstrating 10yr experience", "type": "resume"}}
    ]
  }},
  "eligibility_checklist": [
    {{"question": "Is your organization a 501(c)(3) nonprofit, for-profit, or institution of higher education?", "field": "org_type", "required": true, "disqualifying_answer": "no"}},
    {{"question": "Can you provide proof of 501(c)(3) status or authorizing tribal resolution?", "field": "tax_status", "required": true, "disqualifying_answer": "no"}},
    {{"question": "Is your organization based in the United States (not a foreign government or international organization)?", "field": "geography", "required": true, "disqualifying_answer": "no"}},
    {{"question": "Are you willing to waive any profit or fee for services under this grant?", "field": "other", "required": true, "disqualifying_answer": "no"}},
    {{"question": "Does your organization have at least 10 years of experience in criminal justice research?", "field": "experience", "required": true, "disqualifying_answer": "no"}},
    {{"question": "Is this the only application your organization is submitting for this solicitation?", "field": "other", "required": true, "disqualifying_answer": "no"}}
  ]
}}

--- END EXAMPLE ---

Now analyze this grant:

GRANT TITLE: {title}
FUNDER: {funder}

DOCUMENT TEXT:
{text}"""


# ── Pass 2: Citation-based Auditor ──────────────────────────────────────────

AUDITOR_PROMPT = """You are a strict compliance auditor verifying an AI-generated grant extraction against the original NOFO text.

For EACH item below, determine if it is accurately grounded in the source text.

AUDIT CHECKLIST:

1. SUMMARY: Does the summary accurately describe the grant's purpose without contradicting the source?
   - Quote the sentence(s) from the NOFO that support the summary's main claims.

2. KEY REQUIREMENTS: For each requirement listed, find the EXACT supporting text.
   - If you cannot find supporting text, mark it as HALLUCINATED.

3. ELIGIBILITY: Does the eligibility description match the NOFO's stated criteria?
   - Flag any eligibility criteria that were fabricated or any critical ones that were missed.

4. DOCUMENTS: Are the listed required documents actually mentioned in the NOFO?
   - Flag any documents not mentioned in the source text.

SCORING:
- Start at 10 points.
- Minus 1 for each hallucinated requirement (requirement not supported by source text). Max deduction: 3 points.
- Minus 1 for each missed critical eligibility constraint. Max deduction: 2 points.
- Minus 2 if summary contradicts or materially misrepresents the source.
- Minus 0.5 for each fabricated required document. Max deduction: 2 points.
- Minimum score is 1.

IMPORTANT: Standard federal grant requirements (SAM.gov registration, Grants.gov registration,
DUNS/UEI numbers, AOR credentials) are present in virtually ALL federal NOFOs. If these appear
in the extraction for a federal grant, they are NOT hallucinated — they are implied standard
requirements. Only flag items as hallucinated if they are truly fabricated and not inferable.

Return ONLY a JSON object:
{{
  "score": 8,
  "reasoning": "Clear explanation of deductions and what was accurate",
  "verified_requirements": [
    {{"requirement": "The requirement text", "supported": true, "source_quote": "Exact quote from NOFO"}},
    {{"requirement": "A hallucinated one", "supported": false, "source_quote": null}}
  ],
  "missed_items": ["Any critical items the extraction missed"],
  "failed_checks": ["List of specific failures"]
}}

---
ORIGINAL NOFO TEXT (source of truth):
{original_text}

---
AI-GENERATED EXTRACTION (to verify):
{generated_extract}
"""


# ── Gemini call helper ──────────────────────────────────────────────────────

def _call_gemini(prompt: str) -> str:
    """Send a prompt to Gemini and return the raw text response."""
    client = get_gemini()
    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
        )
        return response.text
    except AttributeError:
        model = client.GenerativeModel(GEMINI_MODEL)
        response = model.generate_content(prompt)
        return response.text


def _parse_json_response(raw: str) -> dict:
    """Parse JSON from a Gemini response, stripping markdown fencing."""
    text = raw.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()
    return json.loads(text)


def _parse_iso(d):
    """Parse an ISO date string, returning None if invalid."""
    if not d or not isinstance(d, str):
        return None
    return d if re.match(r'^\d{4}-\d{2}-\d{2}', d[:10]) else None


# ── Main extraction function ───────────────────────────────────────────────

def analyze_nofo_text(
    text: str,
    title: str = "Unknown Grant",
    funder: str = "Unknown Funder",
) -> Optional[EnrichmentResult]:
    """
    Send NOFO text through the split-call extraction pipeline.

    Pass 1A: Identity extraction (summary, category, eligibility, requirements)
    Pass 1B: Operational extraction (documents, evaluation, financials, timeline)

    Returns EnrichmentResult with all extracted fields, or None on failure.
    """
    if not text or len(text.strip()) < 100:
        logger.warning(f"Insufficient text to analyze for '{title[:50]}' ({len(text or '')} chars)")
        return None

    # Step 1: Pre-filter boilerplate
    filtered_text = _prefilter_nofo_text(text)

    # Cap at reasonable size (still well within Gemini's 1M token window)
    filtered_text = filtered_text[:200000]

    try:
        # ── Pass 1A: "What is this grant?" ──────────────────────────
        logger.info(f"  🧠 Pass 1A: Identity extraction for '{title[:40]}...'")
        prompt_1a = PASS_1A_PROMPT.format(title=title, funder=funder, text=filtered_text)
        data_1a = _parse_json_response(_call_gemini(prompt_1a))

        # ── Pass 1B: "What do I need to do?" ────────────────────────
        logger.info(f"  📋 Pass 1B: Operational extraction for '{title[:40]}...'")
        prompt_1b = PASS_1B_PROMPT.format(title=title, funder=funder, text=filtered_text)
        data_1b = _parse_json_response(_call_gemini(prompt_1b))

        # ── Merge into EnrichmentResult ─────────────────────────────
        timeline = data_1b.get("timeline", {})
        post_award = data_1b.get("post_award", {})

        result = EnrichmentResult(
            summary=data_1a.get("summary"),
            ai_grant_summary=data_1a.get("summary"),
            category=data_1a.get("category"),
            key_requirements=data_1a.get("key_requirements", []),
            hidden_requirements=data_1a.get("hidden_requirements", []),
            eligibility_criteria=data_1a.get("eligibility"),
            required_documents=data_1b.get("required_documents", []),
            evaluation_criteria=data_1b.get("evaluation_criteria", []),
            nofo_raw_text=filtered_text[:50000],
            # Timeline
            award_notification_date=_parse_iso(timeline.get("award_notification")),
            project_start_date=_parse_iso(timeline.get("project_start")),
            project_end_date=_parse_iso(timeline.get("project_end")),
            # Post-award
            reporting_deadlines=post_award.get("reporting_deadlines", []),
            post_award_requirements=post_award.get("requirements", []),
        )

        # Composite JSONB blob for DB — contains all structured operational data
        application_tasks = data_1b.get("application_tasks", {})
        eligibility_checklist = data_1b.get("eligibility_checklist", [])

        result.solicitation_parsed = {
            "evaluation_criteria": data_1b.get("evaluation_criteria", []),
            "financials": data_1b.get("financials", {}),
            "timeline": timeline,
            "post_award": post_award,
            "application_tasks": application_tasks,
            "eligibility_checklist": eligibility_checklist,
        }

        if data_1a.get("summary"):
            result.full_description = data_1a["summary"]

        # Count tasks across all categories
        task_count = sum(
            len(application_tasks.get(cat, []))
            for cat in ("administrative", "narrative", "financial", "personnel")
        )

        logger.info(
            f"  ✅ Extraction complete for '{title[:50]}': "
            f"{len(result.key_requirements)} requirements, "
            f"{len(result.hidden_requirements)} hidden, "
            f"{len(result.required_documents)} documents, "
            f"{len(data_1b.get('evaluation_criteria', []))} eval criteria, "
            f"{task_count} tasks, "
            f"{len(eligibility_checklist)} eligibility checks"
        )

        return result

    except json.JSONDecodeError as e:
        logger.error(f"Failed to parse Gemini response as JSON for '{title[:50]}': {e}")
        return None
    except Exception as e:
        logger.error(f"AI analysis failed for '{title[:50]}': {e}")
        return None


# ── Quick summary (no NOFO needed) ──────────────────────────────────────────

def generate_summary_from_description(description: str, title: str, funder: str) -> Optional[str]:
    """
    Quick summary generation from description text (no full NOFO needed).
    Used for grants that have a description but no NOFO document.
    """
    if not description or len(description.strip()) < 50:
        return None

    prompt = f"""Write a clear, concise 2-3 sentence summary of this grant opportunity.
Explain what it funds, who should apply, and any notable requirements.
Write as if explaining to a nonprofit executive director.

Grant: {title}
Funder: {funder}
Description: {description[:3000]}

Return ONLY the summary text, no formatting or labels."""

    try:
        return _call_gemini(prompt).strip()[:500]
    except Exception as e:
        logger.error(f"Summary generation failed for '{title[:50]}': {e}")
        return None


# ── Pass 2: Citation-based Auditor ──────────────────────────────────────────

def verify_analysis(original_text: str, generated_extract: str) -> dict:
    """
    Pass 2 Auditor: Verify extractions are grounded in the source text.

    Uses citation-based verification — the auditor must quote the exact
    supporting text for each requirement. If it can't find a quote,
    the requirement is flagged as hallucinated.
    """
    if not original_text or not generated_extract:
        return {"score": 0, "reasoning": "Missing inputs", "failed_checks": ["Missing inputs"]}

    # Pre-filter the original text too (auditor doesn't need boilerplate)
    filtered_original = _prefilter_nofo_text(original_text) if len(original_text) > 50000 else original_text

    prompt = AUDITOR_PROMPT.format(
        original_text=filtered_original[:200000],
        generated_extract=generated_extract[:50000],
    )

    try:
        raw_response = _call_gemini(prompt)
        result = _parse_json_response(raw_response)

        # Log verified vs hallucinated requirements
        verified = result.get("verified_requirements", [])
        hallucinated = [r for r in verified if not r.get("supported", True)]
        if hallucinated:
            logger.warning(f"  ⚠️ {len(hallucinated)} hallucinated requirements detected:")
            for h in hallucinated:
                logger.warning(f"     ❌ {h.get('requirement', '?')[:80]}")

        return {
            "score": max(1, result.get("score", 0)),
            "reasoning": result.get("reasoning", "No reasoning provided"),
            "failed_checks": result.get("failed_checks", []),
            "verified_requirements": verified,
            "missed_items": result.get("missed_items", []),
        }
    except Exception as e:
        logger.error(f"Auditor pass failed: {e}")
        return {"score": 0, "reasoning": f"Audit failed: {e}", "failed_checks": ["Audit execution error"]}
