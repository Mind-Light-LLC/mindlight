/**
 * Every choice the event composer offers, as data.
 *
 * The composer replaced a three-step form in which almost every field was an
 * empty text input. Typing is the slowest way to answer a question that has five
 * common answers, and a blank form gives an organizer no idea what a good event
 * looks like. So the defaults live here as presets, one list per decision, and
 * the composer renders them as chips. Free text survives only where the answer
 * is genuinely the organizer's own words: the title and the description.
 *
 * Pure data and pure date arithmetic. No React, no side effects, so the date
 * helpers are directly testable.
 */
import {
  Award,
  Coffee,
  Gavel,
  HandHeart,
  Music,
  PartyPopper,
  Presentation,
  Utensils,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/** A kind of event. Picking one seeds the title, description, and cover art. */
export interface EventKind {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Seeds the title field, which the organizer then edits. */
  suggestedTitle: string;
  /** Seeds the description. */
  suggestedDescription: string;
  /** Maps to `nonprofit_events.background_theme`. */
  theme: string;
  /** Default admission for this kind: most galas are paid, most volunteer days are not. */
  defaultEventType: 'free' | 'paid' | 'donation_suggested';
  /** Cover art used when the organizer does not upload their own. */
  cover: string;
}

export const EVENT_KINDS: readonly EventKind[] = [
  {
    id: 'gala',
    label: 'Gala',
    icon: Award,
    suggestedTitle: 'Annual Gala',
    suggestedDescription: 'An evening of celebration, community, and impact.',
    theme: 'gold',
    defaultEventType: 'paid',
    cover:
      'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'fundraiser',
    label: 'Fundraiser',
    icon: HandHeart,
    suggestedTitle: 'Community Fundraiser',
    suggestedDescription: 'Join us for a day of giving back.',
    theme: 'standard',
    defaultEventType: 'donation_suggested',
    cover:
      'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'auction',
    label: 'Auction',
    icon: Gavel,
    suggestedTitle: 'Benefit Auction',
    suggestedDescription: 'Bid on one-of-a-kind items and support our work.',
    theme: 'gold',
    defaultEventType: 'paid',
    cover:
      'https://images.unsplash.com/photo-1607344645866-009c320b63e0?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'dinner',
    label: 'Dinner',
    icon: Utensils,
    suggestedTitle: 'Donor Dinner',
    suggestedDescription: 'An intimate evening with the people behind the work.',
    theme: 'midnight',
    defaultEventType: 'paid',
    cover:
      'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'volunteer',
    label: 'Volunteer Day',
    icon: PartyPopper,
    suggestedTitle: 'Volunteer Day',
    suggestedDescription: 'Hands-on impact for our neighbors. Bring a friend.',
    theme: 'aurora',
    defaultEventType: 'free',
    cover:
      'https://images.unsplash.com/photo-1559027615-cd837c92d3ee?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'workshop',
    label: 'Workshop',
    icon: Presentation,
    suggestedTitle: 'Community Workshop',
    suggestedDescription: 'Learning, growing, and building together.',
    theme: 'standard',
    defaultEventType: 'free',
    cover:
      'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'concert',
    label: 'Concert',
    icon: Music,
    suggestedTitle: 'Benefit Concert',
    suggestedDescription: 'A night of music for a cause.',
    theme: 'fireworks',
    defaultEventType: 'paid',
    cover:
      'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'meetup',
    label: 'Meetup',
    icon: Coffee,
    suggestedTitle: 'Supporter Meetup',
    suggestedDescription: 'Coffee, conversation, and what comes next.',
    theme: 'standard',
    defaultEventType: 'free',
    cover:
      'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1200&q=80',
  },
];

/** Admission models, matching the `nonprofit_events_event_type_check` constraint. */
export const ADMISSION_OPTIONS = [
  { id: 'free', label: 'Free', hint: 'RSVP only' },
  { id: 'paid', label: 'Ticketed', hint: 'Set a price' },
  { id: 'donation_suggested', label: 'Suggested', hint: 'Give what you can' },
] as const;

/**
 * An admission tier as the composer holds it, before it becomes a row.
 *
 * Every numeric field is a STRING here because these are bound to text inputs;
 * they are coerced once, on submit. Keeping them numbers would mean an input
 * that fights the user the moment they clear it to retype.
 */
export interface DraftTicketType {
  name: string;
  price: string;
  /** What the buyer receives in return, which sets the deductible portion. */
  fair_market_value: string;
  /** Empty means uncapped. */
  quantity_total: string;
  /** A table of ten is one purchase admitting ten people. */
  seats_per_ticket: string;
}

/**
 * The tiers nonprofit events actually sell. Prices are starting points the
 * organizer edits, not recommendations; the fair market values are the part
 * worth pre-filling, because it is the field people forget exists.
 */
export const TICKET_TYPE_PRESETS = [
  {
    id: 'ga',
    name: 'General Admission',
    hint: 'One seat',
    draft: {
      name: 'General Admission',
      price: '150',
      fair_market_value: '60',
      quantity_total: '',
      seats_per_ticket: '1',
    } satisfies DraftTicketType,
  },
  {
    id: 'vip',
    name: 'VIP',
    hint: 'Premium seat',
    draft: {
      name: 'VIP',
      price: '350',
      fair_market_value: '120',
      quantity_total: '40',
      seats_per_ticket: '1',
    } satisfies DraftTicketType,
  },
  {
    id: 'table',
    name: 'Table of Ten',
    hint: 'Seats ten',
    draft: {
      name: 'Table of Ten',
      price: '2500',
      fair_market_value: '600',
      quantity_total: '20',
      seats_per_ticket: '10',
    } satisfies DraftTicketType,
  },
  {
    id: 'sponsor',
    name: 'Sponsor',
    hint: 'Table plus recognition',
    draft: {
      name: 'Sponsor',
      price: '10000',
      fair_market_value: '600',
      quantity_total: '5',
      seats_per_ticket: '10',
    } satisfies DraftTicketType,
  },
  {
    id: 'supporter',
    name: 'Supporter',
    hint: 'Give without attending',
    draft: {
      name: 'Supporter',
      price: '100',
      fair_market_value: '0',
      quantity_total: '',
      seats_per_ticket: '1',
    } satisfies DraftTicketType,
  },
] as const;

/**
 * Coerce the composer's string-shaped tiers into insertable rows. Drops any
 * tier the organizer added and then left unnamed, rather than failing the whole
 * save on a stray empty card.
 */
export function toTicketTypeRows(drafts: DraftTicketType[]): Array<Record<string, unknown>> {
  return drafts
    .filter((d) => d.name?.trim())
    .map((d) => ({
      name: d.name.trim(),
      price: Number(d.price) || 0,
      fair_market_value: Number(d.fair_market_value) || 0,
      // Empty stays NULL, which the column reads as uncapped.
      quantity_total: d.quantity_total?.trim() ? Number(d.quantity_total) : null,
      seats_per_ticket: Number(d.seats_per_ticket) || 1,
    }));
}

/**
 * Optional detail chips. Each expands one short input when tapped, so the form
 * shows nothing an organizer has not asked to fill in.
 */
export const DETAIL_CHIPS = [
  { id: 'dress_code', label: 'Dress code', field: 'dress_code', placeholder: 'Cocktail attire' },
  { id: 'food', label: 'Food', field: 'food_situation', placeholder: 'Dinner and drinks served' },
  { id: 'parking', label: 'Parking', field: 'parking_info', placeholder: 'Free lot behind venue' },
  {
    id: 'playlist',
    label: 'Playlist',
    field: 'playlist_url',
    placeholder: 'Spotify or Apple link',
  },
  { id: 'custom_link', label: 'Link', field: 'custom_link', placeholder: 'https://' },
  {
    id: 'accommodations',
    label: 'Where to stay',
    field: 'accommodations',
    placeholder: 'Room block at the Hilton',
  },
  {
    id: 'fundraiser',
    label: 'Goal',
    field: 'fundraiser_goal',
    placeholder: 'Raise $25,000 for the food pantry',
  },
  {
    id: 'info',
    label: 'Anything else',
    field: 'additional_info',
    placeholder: 'Wheelchair accessible, kids welcome',
  },
] as const;
