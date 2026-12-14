/**
 * Phil grant lexicon: BUDGET terms (Edge / Deno runtime).
 *
 * Human-curated v1 baseline. Standard nonprofit-grant budget vocabulary with a
 * plain definition and the canonical phrasing a strong budget narrative uses.
 * This is BASELINE knowledge meant to be extended, not org data; it carries no
 * RLS and is never a citation source (it shapes wording only).
 *
 * Deno-clean: plain data only. No imports beyond the local term type. No `any`.
 * No em dashes. Kept well under the modularity cap.
 */

import type { GrantLexiconTerm } from './types.ts';

/** Curated budget-category lexicon terms. */
export const BUDGET_TERMS: readonly GrantLexiconTerm[] = [
  {
    key: 'direct-costs',
    term: 'Direct costs',
    definition:
      'Costs that can be tied specifically to one project, such as the salaries of staff who deliver the program, project supplies, and project travel.',
    canonicalPhrasing:
      'Direct costs are budgeted line by line and tied to specific project activities.',
    category: 'budget',
    aliases: ['direct cost', 'direct project costs'],
  },
  {
    key: 'indirect-costs',
    term: 'Indirect costs',
    definition:
      'Shared organizational costs that support many activities and cannot be assigned to a single project, such as rent, utilities, and general administration. Also called overhead.',
    canonicalPhrasing:
      'Indirect costs cover shared organizational expenses that are necessary to operate the program but cannot be attributed to a single activity.',
    category: 'budget',
    aliases: ['indirect cost', 'overhead', 'facilities and administrative costs', 'f and a costs'],
  },
  {
    key: 'indirect-cost-rate',
    term: 'Indirect cost rate',
    definition:
      'A percentage, applied to a defined cost base, used to recover indirect costs. It may be a federally negotiated rate or, when none exists, the 10 percent de minimis rate many federal programs allow.',
    canonicalPhrasing:
      'Indirect costs are recovered using our negotiated indirect cost rate applied to the modified total direct cost base.',
    category: 'budget',
    aliases: [
      'indirect rate',
      'nicra',
      'negotiated indirect cost rate agreement',
      'de minimis rate',
    ],
  },
  {
    key: 'direct-cost-base',
    term: 'Modified total direct cost base',
    definition:
      'The portion of direct costs that the indirect cost rate is applied to. It typically excludes items such as equipment and the part of each subaward above a set threshold.',
    canonicalPhrasing:
      'The indirect cost rate is applied to the modified total direct cost base as defined in the funder guidelines.',
    category: 'budget',
    aliases: ['mtdc', 'cost base'],
  },
  {
    key: 'match',
    term: 'Match',
    definition:
      'The share of project cost the applicant commits to cover from non-grant sources, often expressed as a ratio or percentage of the requested amount.',
    canonicalPhrasing:
      'We commit a documented match from secured non-federal sources to meet the cost-share requirement.',
    category: 'budget',
    aliases: ['matching funds', 'cost match', 'required match'],
  },
  {
    key: 'cost-share',
    term: 'Cost share',
    definition:
      'The broad term for any project cost not paid by the grant, including cash match and in-kind contributions. Used interchangeably with match in many programs.',
    canonicalPhrasing:
      'Our cost share combines committed cash and in-kind contributions and is tracked separately in our accounting system.',
    category: 'budget',
    aliases: ['cost sharing', 'matching requirement'],
  },
  {
    key: 'in-kind',
    term: 'In-kind contribution',
    definition:
      'A non-cash contribution to the project, such as donated goods, volunteer time, or donated space, assigned a fair-market value and counted toward cost share.',
    canonicalPhrasing:
      'In-kind contributions are valued at fair market rates and documented to support our cost-share commitment.',
    category: 'budget',
    aliases: ['in kind', 'in-kind match', 'donated goods or services'],
  },
  {
    key: 'budget-narrative',
    term: 'Budget narrative',
    definition:
      'The written justification that explains each budget line: what it is, how the amount was calculated, and why it is necessary to achieve the project goals.',
    canonicalPhrasing:
      'The budget narrative justifies every line item by tying the calculation and the need directly to a project activity.',
    category: 'budget',
    aliases: ['budget justification', 'budget detail'],
  },
  {
    key: 'allowable-costs',
    term: 'Allowable costs',
    definition:
      'Costs the funder permits the grant to pay for, judged against the program rules and the applicable cost principles. Costs outside those rules are unallowable and must be paid from other funds.',
    canonicalPhrasing:
      'Every budgeted cost is allowable, allocable, and reasonable under the applicable cost principles.',
    category: 'budget',
    aliases: ['allowable cost', 'unallowable costs', 'allocable costs'],
  },
  {
    key: 'personnel-costs',
    term: 'Personnel costs',
    definition:
      'The salaries and wages budgeted for staff working on the project, usually shown with each person, their role, the percent of time on the project, and the resulting cost.',
    canonicalPhrasing:
      'Personnel costs are budgeted by position with the role, level of effort, and basis for each salary stated.',
    category: 'budget',
    aliases: ['salaries and wages', 'personnel'],
  },
  {
    key: 'fringe-benefits',
    term: 'Fringe benefits',
    definition:
      'Employer-paid benefits budgeted on top of salary, such as payroll taxes, health insurance, and retirement, usually expressed as a percentage of personnel costs.',
    canonicalPhrasing:
      'Fringe benefits are budgeted as a percentage of salary consistent with our established benefits rate.',
    category: 'budget',
    aliases: ['fringe', 'benefits rate'],
  },
  {
    key: 'level-of-effort',
    term: 'Level of effort',
    definition:
      'The share of a staff member time devoted to the project, often shown as a percent of full-time or as full-time-equivalent (FTE).',
    canonicalPhrasing:
      'Each position is budgeted at a stated level of effort expressed as a percent of full-time equivalent.',
    category: 'budget',
    aliases: ['fte', 'percent effort', 'full-time equivalent'],
  },
];
