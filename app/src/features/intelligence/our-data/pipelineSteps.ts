import {
  FaCloudDownloadAlt,
  FaSearchPlus,
  FaMagic,
  FaMapMarked,
  FaStar,
  FaRocket,
} from 'react-icons/fa';

export const PIPELINE_STEPS = [
  {
    step: 1,
    title: 'Gathering',
    desc: 'Collecting from official sources',
    icon: FaCloudDownloadAlt,
    color: '#7EB5A6',
    details:
      'Our agents pull data from IRS Business Master Files, ProPublica Nonprofit Explorer, state charity registries, and Form 990 filings. Every source is a public record.',
    stats: '15+ sources',
    duration: '~200ms',
  },
  {
    step: 2,
    title: 'Verifying',
    desc: 'Cross-referencing across databases',
    icon: FaSearchPlus,
    color: '#9B7EDE',
    details:
      'Each nonprofit is cross-referenced against multiple authoritative databases. We verify EIN numbers, tax-exempt status, incorporation standing, and NTEE classification.',
    stats: '99.2% accuracy',
    duration: '~50ms',
  },
  {
    step: 3,
    title: 'Enriching',
    desc: 'AI-powered profile synthesis',
    icon: FaMagic,
    color: '#D4AF37',
    details:
      'Gemini AI analyzes mission statements, Form 990 data, and public web content to generate clear descriptions, impact summaries, and cause categorizations from existing public information.',
    stats: 'Gemini-powered',
    duration: '~800ms',
  },
  {
    step: 4,
    title: 'Mapping',
    desc: 'Precision geocoding',
    icon: FaMapMarked,
    color: '#E57373',
    details:
      'Addresses from IRS filings are geocoded to precise lat/lng coordinates via Mapbox and OpenStreetMap. We validate against multiple providers and cache permanently.',
    stats: '98.5% geocoded',
    duration: '~150ms',
  },
  {
    step: 5,
    title: 'Scoring',
    desc: 'Mind Light Impact Index',
    icon: FaStar,
    color: '#FFB74D',
    details:
      'Our proprietary MLII scores each nonprofit on transparency, data completeness, narrative quality, and community engagement. This powers discovery ranking, not gatekeeping.',
    stats: 'Proprietary MLII',
    duration: '~10ms',
  },
  {
    step: 6,
    title: 'Ready',
    desc: 'Live on the Discovery Map',
    icon: FaRocket,
    color: '#4FC3F7',
    details:
      'Enriched profiles are published to our edge network, searchable via semantic search, browsable on the Discovery Map, and available worldwide in under 50ms.',
    stats: '<50ms latency',
    duration: 'Real-time',
  },
];
