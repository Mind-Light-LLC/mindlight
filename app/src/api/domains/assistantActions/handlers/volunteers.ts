import {
  volunteerOpportunitiesApi,
  type VolunteerOpportunityInsert,
} from '../../volunteerOpportunities';
import type { AssistantActionHandler, AssistantActionPayload } from '../../assistantActionsTypes';
import type { Json } from '@/types/supabase';
import { lazyVolunteerEditHandlers } from './eventsVolunteers/lazyEdits';

export const CANONICAL_VOLUNTEER_CATEGORIES = [
  'food_distribution',
  'environmental',
  'tutoring_mentoring',
  'elderly_care',
  'animal_welfare',
  'administrative',
  'pro_bono_professional',
  'community_outreach',
  'event_support',
  'general',
] as const;

export type CanonicalVolunteerCategory = (typeof CANONICAL_VOLUNTEER_CATEGORIES)[number];

const CATEGORY_ICONS: Readonly<Record<CanonicalVolunteerCategory, string>> = {
  food_distribution: '🍽️',
  environmental: '🌲',
  tutoring_mentoring: '📚',
  elderly_care: '💛',
  animal_welfare: '🐾',
  administrative: '🏢',
  pro_bono_professional: '⚖️',
  community_outreach: '🌍',
  event_support: '✨',
  general: '🤝',
};

const VALID_RECURRENCES = new Set(['one_time', 'weekly', 'biweekly', 'monthly', 'ongoing']);

export function inferVolunteerCategory(
  rawCategory: string,
  title: string,
  description: string,
): { category: CanonicalVolunteerCategory; icon: string } {
  const normalized = rawCategory.trim().toLowerCase();
  if ((CANONICAL_VOLUNTEER_CATEGORIES as readonly string[]).includes(normalized)) {
    const cat = normalized as CanonicalVolunteerCategory;
    return { category: cat, icon: CATEGORY_ICONS[cat] };
  }
  const haystack = `${normalized} ${title} ${description}`.toLowerCase();
  const pick = (cat: CanonicalVolunteerCategory) => ({ category: cat, icon: CATEGORY_ICONS[cat] });
  if (
    /\b(?:food(?:\s+drive|_bank)?|pantry|meals?|produce|grocer(?:y|ies)|kitchen|hunger)\b/.test(
      haystack,
    )
  ) {
    return pick('food_distribution');
  }
  if (
    /\b(?:garden(?:ing)?|clean[- ]?up|trees?|park|environment(?:al)?|planting|recycl(?:e|ing))\b/.test(
      haystack,
    )
  ) {
    return pick('environmental');
  }
  if (
    /\b(?:tutor(?:ing)?|mentor(?:ing|ship)?|youth|homework|literacy|after[- ]?school)\b/.test(
      haystack,
    )
  ) {
    return pick('tutoring_mentoring');
  }
  if (/\b(?:seniors?|elders?|elderly|older\s+adults?|aging)\b/.test(haystack)) {
    return pick('elderly_care');
  }
  if (/\b(?:shelter|pets?|animals?|dogs?|cats?|rescue)\b/.test(haystack)) {
    return pick('animal_welfare');
  }
  if (
    /\b(?:office|data(?:\s+entry)?|admin(?:istrative)?|clerical|filing|front\s+desk)\b/.test(
      haystack,
    )
  ) {
    return pick('administrative');
  }
  if (/\b(?:legal|accounting|design|tech(?:nology)?|software|pro[-_ ]?bono)\b/.test(haystack)) {
    return pick('pro_bono_professional');
  }
  if (/\b(?:outreach|canvass(?:ing)?|tabling|door[- ]to[- ]door|neighborhood)\b/.test(haystack)) {
    return pick('community_outreach');
  }
  return pick('event_support');
}

const textValue = (payload: AssistantActionPayload, key: string): string => {
  const value = payload[key];
  return typeof value === 'string' ? value.trim() : '';
};

const positiveIntValue = (
  payload: AssistantActionPayload,
  keys: readonly string[],
  fallback: number,
): number => {
  for (const key of keys) {
    const value = payload[key];
    const parsed = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  return fallback;
};

const splitList = (raw: string): string[] =>
  raw
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

const readSkillsList = (payload: AssistantActionPayload, roles: string): string[] => {
  const explicit = payload.skillsNeeded ?? payload.skills_needed;
  const fromArray = Array.isArray(explicit)
    ? explicit
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : typeof explicit === 'string'
      ? splitList(explicit)
      : [];
  return [...new Set([...fromArray, ...splitList(roles)])];
};

const formatShiftSummary = (shifts: string, startTime: string, endTime: string): string => {
  if (shifts) return shifts;
  if (startTime && endTime) return `${startTime} - ${endTime}`;
  return startTime || endTime || '';
};

const buildRequirements = (
  explicitRequirements: string,
  roles: string,
  shiftSummary: string,
  notes: string,
): string | null => {
  if (explicitRequirements) {
    return notes ? `${explicitRequirements}\n${notes}` : explicitRequirements;
  }
  const parts = [
    roles ? `Roles needed: ${roles}` : '',
    shiftSummary ? `Shift hours: ${shiftSummary}` : '',
    notes ? `Instructions: ${notes}` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join('\n') : null;
};

const synthesizeDescription = (args: {
  explicitDescription: string;
  title: string;
  eventName: string;
  roles: string;
  skills: readonly string[];
  shiftSummary: string;
  locationSummary: string;
  isVirtual: boolean;
}): string => {
  if (args.explicitDescription) return args.explicitDescription;
  const parts = [
    args.eventName
      ? `Hands-on volunteer support for ${args.eventName}.`
      : `Hands-on volunteer opportunity: ${args.title}.`,
    args.roles
      ? `Duties and roles: ${args.roles}.`
      : args.skills.length > 0
        ? `Duties and skills: ${args.skills.join(', ')}.`
        : '',
    args.shiftSummary ? `Shift window: ${args.shiftSummary}.` : '',
    args.isVirtual
      ? 'Format: Remote / virtual.'
      : args.locationSummary
        ? `Location: ${args.locationSummary}.`
        : '',
  ].filter(Boolean);
  return parts.join(' ');
};

export const volunteerHandlers: Record<string, AssistantActionHandler> = {
  // Phil edit staged for approval (lam/tools/eventsVolunteers.ts); approved runs only.
  // Loaded on first use, so the edit code stays out of eager api.js.
  ...lazyVolunteerEditHandlers,
  'volunteer-opportunity-create': async (payload, nonprofitId) => {
    const eventName = textValue(payload, 'eventName');
    const title =
      textValue(payload, 'title') ||
      (eventName ? `Volunteer signup for ${eventName}` : 'Volunteer signup');
    const roles = textValue(payload, 'roles');
    const shifts = textValue(payload, 'shifts');
    const startTime = textValue(payload, 'startTime') || textValue(payload, 'start_time');
    const endTime = textValue(payload, 'endTime') || textValue(payload, 'end_time');
    const shiftSummary = formatShiftSummary(shifts, startTime, endTime);
    const notes = textValue(payload, 'notes');
    const explicitDescription = textValue(payload, 'description');
    const explicitRequirements = textValue(payload, 'requirements');
    const location = textValue(payload, 'location');
    const address = textValue(payload, 'address');
    const city = textValue(payload, 'city');
    const state = textValue(payload, 'state');
    const zip = textValue(payload, 'zip');
    const isVirtual = payload.isVirtual === true || payload.is_virtual === true;
    const notifyVolunteerList =
      payload.notifyVolunteerList === true || payload.notify_volunteer_list === true;
    const startDate = textValue(payload, 'startDate') || textValue(payload, 'date') || null;
    const endDate = textValue(payload, 'endDate') || startDate;
    const signupDeadline = textValue(payload, 'signupDeadline') || null;
    const rawRecurrence = textValue(payload, 'recurrence').toLowerCase();
    const recurrence = VALID_RECURRENCES.has(rawRecurrence) ? rawRecurrence : 'one_time';
    const skills = readSkillsList(payload, roles);
    const locationSummary = [location, address, city, state, zip].filter(Boolean).join(', ');
    const description = synthesizeDescription({
      explicitDescription,
      title,
      eventName,
      roles,
      skills,
      shiftSummary,
      locationSummary,
      isVirtual,
    });
    const { category, icon } = inferVolunteerCategory(
      textValue(payload, 'category'),
      title,
      description,
    );
    const status = textValue(payload, 'status') === 'draft' ? 'draft' : 'active';

    const recurrenceDetails: Record<string, unknown> = {
      source: 'phil_orchestration',
      ...(eventName ? { eventName } : {}),
      ...(startTime ? { startTime } : {}),
      ...(endTime ? { endTime } : {}),
      ...(shifts ? { shifts } : {}),
      ...(signupDeadline ? { signupDeadline } : {}),
      ...(notifyVolunteerList ? { notifyVolunteerList: true } : {}),
    };

    const opportunity: VolunteerOpportunityInsert = {
      nonprofit_id: nonprofitId,
      title,
      description,
      category,
      icon,
      location: location || null,
      address: address || null,
      city: city || null,
      state: state || null,
      zip: zip || null,
      is_virtual: isVirtual,
      start_date: startDate,
      end_date: endDate,
      recurrence,
      recurrence_details: recurrenceDetails as Json,
      volunteers_needed: positiveIntValue(
        payload,
        ['volunteersNeeded', 'volunteers_needed', 'capacity'],
        1,
      ),
      volunteers_filled: 0,
      skills_needed: skills,
      requirements: buildRequirements(explicitRequirements, roles, shiftSummary, notes),
      status,
      contact_name: textValue(payload, 'contactName') || textValue(payload, 'contact_name') || null,
      contact_email:
        textValue(payload, 'contactEmail') || textValue(payload, 'contact_email') || null,
    };

    const result = await volunteerOpportunitiesApi.create(opportunity);
    if (result.error) {
      return {
        success: false,
        data: result.data,
        message: `Could not create the volunteer opportunity: ${result.error.message}`,
      };
    }

    let outreachNote = '';
    if (notifyVolunteerList) {
      const roster = await volunteerOpportunitiesApi.countActiveVolunteers(nonprofitId);
      if (roster.error) {
        outreachNote =
          ' Could not verify the active volunteer roster count right now; open **Volunteers > People** to review your volunteer list before sending outreach.';
      } else if (roster.count > 0) {
        outreachNote = ` Your **Volunteers** directory has **${roster.count}** active volunteer${roster.count === 1 ? '' : 's'} ready for outreach.`;
      } else {
        outreachNote =
          ' Your **Volunteers** directory currently has **0** active volunteers on file. Add or sync contacts in **Volunteers > Import Volunteers** (CSV upload or Google Sheets sync) to notify your volunteer list.';
      }
    }

    const baseMessage =
      status === 'active'
        ? `Volunteer opportunity **"${title}"** is now **Active** on \`/volunteer/${nonprofitId}\`.`
        : `Volunteer opportunity **"${title}"** was saved as a **Draft** in the Volunteers workspace (publish it live to display it on \`/volunteer/${nonprofitId}\`).`;

    return {
      success: true,
      data: result.data,
      message: `${baseMessage}${outreachNote}`,
    };
  },
};
