/* Illustrative workspace data for the Programs page. Names and figures are
   examples, not claims; the shapes mirror the real Programs workspace. */

export type ProgramStatus = 'Active' | 'Paused';

export interface Program {
  id: string;
  name: string;
  status: ProgramStatus;
  description: string;
  staffing: string;
  frequency: string;
  served: number;
  moneyIn: string;
  spend: string;
  net: string;
  coverage: string;
}

// prettier-ignore
export const PROGRAMS: Program[] = [
  { id: 'meals', name: 'After-school meals', status: 'Active', description: 'Hot meals at three school stops, four afternoons a week, with a Tuesday delivery route for families who cannot come in.', staffing: '3 staff · 14 volunteers', frequency: 'Weekly', served: 128, moneyIn: '$61K', spend: '$48K', net: '+$13K', coverage: '74%' },
  { id: 'routes', name: 'Home delivery routes', status: 'Active', description: 'Groceries and prepared meals to homebound seniors on six routes.', staffing: '1 staff · 22 volunteers', frequency: 'Weekly', served: 86, moneyIn: '$40K', spend: '$37K', net: '+$3K', coverage: '52%' },
  { id: 'mentoring', name: 'Youth mentoring', status: 'Paused', description: 'One-to-one mentoring for 12 to 16 year olds, paused over the summer.', staffing: '2 staff · 9 volunteers', frequency: 'Monthly', served: 34, moneyIn: '$18K', spend: '$9K', net: '+$9K', coverage: '100%' },
];

export const PROGRAM_TABS = ['Programs', 'Campaigns', 'Beneficiaries'];
export const WORKSPACE_SECTIONS = ['Canvas', 'Records', 'Campaigns', 'Finances'];

/** The field log the delivery text lands in, newest first. */
export interface DeliveryLog {
  id: string;
  text: string;
  who: string;
  when: string;
}
export const NEW_DELIVERY: DeliveryLog = {
  id: 'elm',
  text: '42 meals · Elm Street stop · Route B',
  who: 'Sam, driver',
  when: 'Just now',
};
export const DELIVERIES: DeliveryLog[] = [
  { id: 'tue', text: '36 meals · Lincoln Elementary', who: 'Dana', when: 'Tue 4:10 pm' },
  { id: 'mon', text: '48 meals · Roosevelt Middle', who: 'Priya', when: 'Mon 3:55 pm' },
  { id: 'fri', text: '44 meals · Lincoln Elementary', who: 'Dana', when: 'Fri 4:02 pm' },
];
export const SERVED_BEFORE = 128;
export const SERVED_ADDED = 39;
export const ENROLLED = 412;

export type EnrollmentStatus = 'Active' | 'Waitlist' | 'Paused';
export interface Beneficiary {
  name: string;
  email: string;
  phone: string;
  location: string;
  status: EnrollmentStatus;
  enrolled: string;
  program: string;
}

// prettier-ignore
export const BENEFICIARIES: Beneficiary[] = [
  { name: 'Aisha Rahman', email: 'aisha.r@example.com', phone: '(555) 201-4410', location: 'Elm Street', status: 'Active', enrolled: 'Sep 2, 2026', program: 'meals' },
  { name: 'Marcus Lee', email: 'marcus.lee@example.com', phone: '(555) 201-9921', location: 'Lincoln', status: 'Active', enrolled: 'Aug 28, 2026', program: 'meals' },
  { name: 'Sofia Alvarez', email: 'salvarez@example.org', phone: '(555) 202-1180', location: 'Roosevelt', status: 'Waitlist', enrolled: 'Sep 15, 2026', program: 'meals' },
  { name: 'Harold Jenkins', email: 'hjenkins@example.com', phone: '(555) 203-3312', location: 'Route 4', status: 'Active', enrolled: 'Mar 3, 2025', program: 'routes' },
  { name: 'Ruth Okafor', email: 'ruth.o@example.com', phone: '(555) 203-8790', location: 'Route 2', status: 'Active', enrolled: 'Jan 19, 2026', program: 'routes' },
  { name: 'Devon Park', email: 'dpark@example.org', phone: '(555) 204-5501', location: 'Downtown', status: 'Paused', enrolled: 'Oct 4, 2025', program: 'mentoring' },
  { name: 'Lena Fischer', email: 'lena.f@example.com', phone: '(555) 204-7742', location: 'Downtown', status: 'Paused', enrolled: 'Nov 12, 2025', program: 'mentoring' },
];
