/**
 * Data sources registry for the Our Data page.
 */
import { FaLandmark, FaSearch, FaMapMarkerAlt, FaGlobe, FaRobot } from 'react-icons/fa';

export const DATA_SOURCES = [
  {
    category: 'Federal Government',
    color: '#7EB5A6',
    icon: FaLandmark,
    sources: [
      {
        name: 'IRS Business Master File (BMF)',
        what: 'The official registry of all federally tax-exempt organizations in the United States. Contains EIN, legal name, ruling date, NTEE classification code, and filing requirements.',
        how: "Accessed via ProPublica's Nonprofit Explorer API, which structures and indexes the raw IRS BMF data. We pull organization records, parse NTEE codes, and normalize fields for our database.",
        legality:
          'Fully public data released by the IRS under the Freedom of Information Act (FOIA). No restrictions on use or redistribution.',
        frequency: 'On intake',
        url: 'https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf',
      },
      {
        name: 'IRS Form 990 Filings',
        what: 'Annual information returns filed by tax-exempt organizations. Contains revenue, expenses, executive compensation, program descriptions, and mission statements.',
        how: "Accessed via ProPublica's Nonprofit Explorer API, which provides structured access to Form 990 data. We pull financial summaries, program descriptions, and governance details.",
        legality:
          'Form 990s are public documents by law (26 U.S.C. § 6104). Organizations are required to make them available for public inspection. The IRS publishes them in bulk.',
        frequency: 'As filed (typically annually)',
        url: 'https://www.irs.gov/statistics/soi-tax-stats-annual-extract-of-tax-exempt-organization-financial-data',
      },
      {
        name: 'FRED (Federal Reserve Economic Data)',
        status: 'active',
        what: 'Economic indicators including median household income, unemployment rate, poverty rate, and housing data at the county/state level. Powers our Impact Lenses on the Discovery Map.',
        how: 'Accessed via the FRED REST API through a Supabase Edge Function proxy. Data is cached and refreshed to minimize API calls while keeping indicators current.',
        legality:
          'FRED data is freely available for public use. Federal Reserve Bank of St. Louis grants permission to use and redistribute with attribution.',
        frequency: 'On-demand via API',
        url: 'https://fred.stlouisfed.org/',
      },
    ],
  },
  {
    category: 'Public Nonprofit Databases',
    color: '#D4AF37',
    icon: FaSearch,
    sources: [
      {
        name: 'ProPublica Nonprofit Explorer',
        what: 'A comprehensive, searchable database of every IRS-registered tax-exempt organization. Our primary data source for nonprofit records — provides structured access to IRS data, Form 990s, and organizational details.',
        how: "Accessed via ProPublica's free JSON API. Our intake scripts query by region, NTEE code, and organization type to build our database. We pull names, EINs, addresses, financial data, and program descriptions.",
        legality:
          "ProPublica's Nonprofit Explorer API is free and open for public use. Built on top of public IRS data. ProPublica is a Pulitzer Prize-winning nonprofit newsroom.",
        frequency: 'On intake + periodic refresh',
        url: 'https://projects.propublica.org/nonprofits/api',
      },
    ],
  },
  {
    category: 'Geospatial Data',
    color: '#E57373',
    icon: FaMapMarkerAlt,
    sources: [
      {
        name: 'Mapbox Geocoding API',
        what: 'Converts street addresses from IRS filings into precise latitude/longitude coordinates for map display on the Discovery Map.',
        how: "Addresses from ProPublica records are geocoded via Mapbox's forward geocoding API during our intake pipeline. Results are stored permanently — we only geocode each unique address once.",
        legality:
          "Licensed commercial API. Our usage is within Mapbox's Terms of Service for geocoding in connection with Mapbox map display.",
        frequency: 'On new record intake',
        url: 'https://www.mapbox.com/',
      },
    ],
  },
  {
    category: 'Organization Websites & Media',
    color: '#FFB74D',
    icon: FaGlobe,
    sources: [
      {
        name: 'Organization Websites',
        what: 'We visit nonprofit websites to extract mission statements, program descriptions, and contact information that may not appear in IRS filings.',
        how: 'Our enrichment agents visit organization websites found in IRS/ProPublica records. We extract structured data from "About" and "Mission" pages using AI-powered content parsing.',
        legality:
          'We access publicly available web pages. Our scrapers respect robots.txt directives and rate-limit requests. Content is used for factual indexing (organization name, mission, programs), which is permissible under fair use for informational/reference purposes.',
        frequency: 'On intake + periodic refresh',
        url: null,
      },
      {
        name: 'Social Media & Video Links',
        what: "Links to an organization's official social media accounts and video content (YouTube, Vimeo). We store URLs only — we do not scrape social media content.",
        how: 'Discovered during website enrichment — we extract social media and video links from organization websites. Videos are embedded from their original platform.',
        legality:
          'We store only publicly visible profile URLs, not content. Videos are embedded using official embed URLs. No content is downloaded or hosted by Mind Light.',
        frequency: 'On intake',
        url: null,
      },
    ],
  },
  {
    category: 'AI Enrichment',
    color: '#4FC3F7',
    icon: FaRobot,
    sources: [
      {
        name: 'Gemini AI (Google DeepMind)',
        what: "We use Google's Gemini AI to synthesize information from multiple public sources into coherent organization profiles. This includes generating concise descriptions, categorizing impact areas, and creating semantic embeddings for our search engine.",
        how: 'Public data from IRS filings and organization websites is processed through Gemini to produce structured profiles. The AI does not generate fictional information — it organizes and summarizes existing public data.',
        legality:
          "Used under Google Cloud's commercial API terms. All input data is from public sources. AI output is clearly marked as synthesized from public records.",
        frequency: 'On intake + periodic refresh',
        url: 'https://ai.google.dev/',
      },
      {
        name: 'NTEE Code Classification',
        what: 'The National Taxonomy of Exempt Entities (NTEE) coding system categorizes nonprofits by their primary activities. We use the IRS-assigned codes from the BMF as our primary classification.',
        how: 'NTEE codes come directly from IRS records via ProPublica. We map these codes to human-readable category names for the Discovery Map filters and search.',
        legality:
          'NTEE is a public classification system developed by the National Center for Charitable Statistics (NCCS). Free for public use.',
        frequency: 'On intake',
        url: null,
      },
    ],
  },
];
