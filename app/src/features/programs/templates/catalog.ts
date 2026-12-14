import type { ProgramTemplate } from './types';

/**
 * The template bank: ten operating patterns a nonprofit can start a program
 * from. Each one carries a program spec, outcome targets, and a prebuilt
 * ProgramSurface v1 module set so the program home is populated on save.
 *
 * Static seed content only. Nothing here is org data, so the bank needs no
 * table and no cross-tenant read path.
 */
export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  {
    id: 'food-pantry',
    title: 'Food Pantry',
    suggestedName: 'Community Food Pantry',
    useCase: 'food',
    tagline: 'Weekly grocery distribution with intake, stock counts, and volunteer shifts.',
    category: 'food',
    frequency: 'Weekly',
    color: 'linear-gradient(90deg, #10b981, #059669)',
    headline: 'Pantry operations',
    problemStatement:
      'Households in the service area run short of groceries before the end of the month.',
    populationServed: 'Low-income households and individuals in the surrounding neighborhoods.',
    deliveryPhases: ['Intake', 'Sourcing', 'Distribution day', 'Follow-up'],
    outcomes: [
      { metric: 'Households served per week', target: '150' },
      { metric: 'Pounds of food distributed', target: '4000' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Pantry at a glance' },
      { type: 'inventory_catalog', title: 'Pantry stock', config: { unitLabel: 'lbs' } },
      { type: 'volunteer_shifts', title: 'Distribution shifts', layout: 'half' },
      { type: 'field_sites', title: 'Distribution sites', layout: 'half' },
    ],
  },
  {
    id: 'community-kitchen',
    title: 'Community Kitchen',
    suggestedName: 'Community Kitchen',
    useCase: 'food',
    tagline: 'Hot meal service with meal counts, kitchen stock, and shift coverage.',
    category: 'food',
    frequency: 'Daily',
    color: 'linear-gradient(90deg, #f59e0b, #d97706)',
    headline: 'Kitchen service',
    problemStatement:
      'People without stable cooking access need a reliable daily hot meal close to where they are.',
    populationServed: 'Unhoused neighbors, seniors on fixed incomes, and working families.',
    deliveryPhases: ['Menu planning', 'Prep', 'Service', 'Cleanup and count'],
    outcomes: [
      { metric: 'Meals served per day', target: '220' },
      { metric: 'Cost per meal', target: '3.10' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Service today' },
      { type: 'inventory_catalog', title: 'Kitchen stock', config: { unitLabel: 'cases' } },
      { type: 'volunteer_shifts', title: 'Kitchen shifts' },
    ],
  },
  {
    id: 'mobile-health',
    title: 'Mobile Health Clinic',
    suggestedName: 'Mobile Health Clinic',
    useCase: 'health',
    tagline: 'Route-based clinic days with site stops, supply counts, and visit targets.',
    category: 'health',
    frequency: 'Weekly',
    color: 'linear-gradient(90deg, #06b6d4, #0891b2)',
    headline: 'Clinic route',
    problemStatement:
      'Residents without transportation or insurance skip preventive care until it becomes urgent.',
    populationServed: 'Uninsured and underinsured residents in outlying neighborhoods.',
    deliveryPhases: ['Route planning', 'Site setup', 'Clinic day', 'Referral follow-up'],
    outcomes: [
      { metric: 'Patient visits per month', target: '180' },
      { metric: 'Referrals completed', target: '60' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Clinic outcomes' },
      { type: 'field_sites', title: 'Route stops' },
      { type: 'inventory_catalog', title: 'Medical supplies', config: { unitLabel: 'units' } },
      { type: 'volunteer_shifts', title: 'Clinician shifts', layout: 'half' },
    ],
  },
  {
    id: 'senior-rides',
    title: 'Senior Rides',
    suggestedName: 'Senior Rides',
    useCase: 'mobility',
    tagline: 'Volunteer driver program with pickup zones, ride counts, and driver shifts.',
    category: 'community',
    frequency: 'Daily',
    color: 'linear-gradient(90deg, #8b5cf6, #7c3aed)',
    headline: 'Rides operations',
    problemStatement:
      'Seniors miss medical appointments because no affordable ride is available on the day they need it.',
    populationServed: 'Adults 65 and older who no longer drive.',
    deliveryPhases: ['Ride request', 'Driver match', 'Trip', 'Confirmation'],
    outcomes: [
      { metric: 'Rides completed per month', target: '400' },
      { metric: 'Riders served', target: '95' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Rides this month' },
      { type: 'field_sites', title: 'Pickup zones' },
      { type: 'volunteer_shifts', title: 'Driver shifts' },
      { type: 'quick_links', title: 'Dispatch links' },
    ],
  },
  {
    id: 'youth-jobs',
    title: 'Youth Jobs Pipeline',
    suggestedName: 'Youth Jobs Pipeline',
    useCase: 'workforce',
    tagline: 'Paid work placement with cohort tracking, employer sites, and placement targets.',
    category: 'workforce',
    frequency: 'Seasonal',
    color: 'linear-gradient(90deg, #3b82f6, #2563eb)',
    headline: 'Placement pipeline',
    problemStatement:
      'Young people finish school without a first paid work experience or a reference to build on.',
    populationServed: 'Youth ages 16 to 24 who are out of school or out of work.',
    deliveryPhases: ['Recruitment', 'Readiness training', 'Placement', 'Retention check-ins'],
    outcomes: [
      { metric: 'Youth placed', target: '75' },
      { metric: 'Still employed at 90 days', target: '60' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Cohort progress' },
      { type: 'field_sites', title: 'Employer partners' },
      { type: 'quick_links', title: 'Training materials' },
    ],
  },
  {
    id: 'after-school',
    title: 'After-School Program',
    suggestedName: 'After-School Program',
    useCase: 'youth',
    tagline: 'Daily enrichment with attendance, site rosters, and tutor shifts.',
    category: 'youth',
    frequency: 'Daily',
    color: 'linear-gradient(90deg, #ec4899, #db2777)',
    headline: 'After-school operations',
    problemStatement:
      'Students have no supervised place to go between the last bell and a parent getting home.',
    populationServed: 'Students in grades 3 through 8 at partner schools.',
    deliveryPhases: ['Enrollment', 'Daily programming', 'Family check-ins', 'Term wrap'],
    outcomes: [
      { metric: 'Average daily attendance', target: '85' },
      { metric: 'Students reading at grade level', target: '70' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Attendance and outcomes' },
      { type: 'field_sites', title: 'Program sites' },
      { type: 'volunteer_shifts', title: 'Tutor shifts' },
    ],
  },
  {
    id: 'community-arts',
    title: 'Community Arts Studio',
    suggestedName: 'Community Arts Studio',
    useCase: 'arts',
    tagline: 'Open studio and workshops with supply stock, class sites, and teaching shifts.',
    category: 'arts',
    frequency: 'Weekly',
    color: 'linear-gradient(90deg, #D4AF37, #B8860B)',
    headline: 'Studio schedule',
    problemStatement:
      'Arts access drops off sharply outside school programs, especially for adults and elders.',
    populationServed: 'Residents of all ages, with priority for households near the studio.',
    deliveryPhases: ['Term planning', 'Registration', 'Workshops', 'Showcase'],
    outcomes: [
      { metric: 'Workshop participants per term', target: '120' },
      { metric: 'Works shown at the term showcase', target: '40' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Studio activity' },
      { type: 'inventory_catalog', title: 'Art supplies', config: { unitLabel: 'items' } },
      { type: 'volunteer_shifts', title: 'Teaching artist shifts', layout: 'half' },
      { type: 'quick_links', title: 'Registration links', layout: 'half' },
    ],
  },
  {
    id: 'resettlement',
    title: 'Newcomer Resettlement',
    suggestedName: 'Newcomer Resettlement',
    useCase: 'newcomers',
    tagline: 'Arrival-to-stability casework with welcome kits, partner sites, and milestones.',
    category: 'community',
    frequency: 'Year-Round',
    color: 'linear-gradient(90deg, #06b6d4, #0891b2)',
    headline: 'Resettlement casework',
    problemStatement:
      'Newly arrived families face housing, documents, school, and work all in the first ninety days.',
    populationServed: 'Refugee, asylee, and newly arrived immigrant households.',
    deliveryPhases: ['Arrival', 'Housing and documents', 'School and work', 'Stability review'],
    outcomes: [
      { metric: 'Households in permanent housing at 90 days', target: '85' },
      { metric: 'Adults enrolled in work or language classes', target: '70' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Casework milestones' },
      { type: 'inventory_catalog', title: 'Welcome kit stock', config: { unitLabel: 'kits' } },
      { type: 'field_sites', title: 'Partner offices' },
      { type: 'quick_links', title: 'Benefits and forms' },
    ],
  },
  {
    id: 'emergency-shelter',
    title: 'Emergency Shelter',
    suggestedName: 'Emergency Shelter',
    useCase: 'housing',
    tagline: 'Nightly shelter with bed counts, supply stock, and overnight staffing.',
    category: 'housing',
    frequency: 'Daily',
    color: 'linear-gradient(90deg, #ef4444, #dc2626)',
    headline: 'Shelter tonight',
    problemStatement:
      'Beds fill before intake closes, and turn-aways are not captured anywhere the team can act on.',
    populationServed: 'Adults and families experiencing homelessness in the service area.',
    deliveryPhases: ['Intake', 'Overnight', 'Morning exit', 'Housing referral'],
    outcomes: [
      { metric: 'Bed nights per month', target: '1200' },
      { metric: 'Guests referred to permanent housing', target: '25' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Beds and turn-aways' },
      { type: 'inventory_catalog', title: 'Shelter supplies', config: { unitLabel: 'items' } },
      { type: 'volunteer_shifts', title: 'Overnight coverage' },
      { type: 'quick_links', title: 'Referral partners' },
    ],
  },
  {
    id: 'disaster-relief',
    title: 'Disaster Relief',
    suggestedName: 'Disaster Relief Response',
    useCase: 'emergency',
    tagline: 'Rapid response with staging sites, distribution stock, and surge volunteers.',
    category: 'community',
    frequency: 'Seasonal',
    color: 'linear-gradient(90deg, #f59e0b, #d97706)',
    headline: 'Response operations',
    problemStatement:
      'The first seventy-two hours after an event decide how much harm the community absorbs.',
    populationServed: 'Households in the impacted area, with priority for those without insurance.',
    deliveryPhases: ['Activation', 'Staging', 'Distribution', 'Recovery handoff'],
    outcomes: [
      { metric: 'Households reached in first 72 hours', target: '500' },
      { metric: 'Relief kits distributed', target: '1500' },
    ],
    modules: [
      { type: 'kpi_strip', title: 'Response status' },
      { type: 'field_sites', title: 'Staging and distribution sites' },
      { type: 'inventory_catalog', title: 'Relief supplies', config: { unitLabel: 'kits' } },
      { type: 'volunteer_shifts', title: 'Surge volunteers' },
    ],
  },
];
