import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  Clock,
  MapPin,
  Megaphone,
  MoreHorizontal,
  ShoppingBag,
  Users,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import type { CampaignLineItem, LineItemCategory, LineItemPriority } from './types';

export const LINE_ITEM_CATEGORIES: LineItemCategory[] = [
  { id: 'transportation', label: 'Transportation', icon: Bus, color: '#3b82f6' },
  { id: 'supplies', label: 'Supplies', icon: ShoppingBag, color: '#22c55e' },
  { id: 'venue', label: 'Venue & Facility', icon: MapPin, color: '#8b5cf6' },
  { id: 'equipment', label: 'Equipment', icon: Wrench, color: '#06b6d4' },
  { id: 'food', label: 'Food & Catering', icon: UtensilsCrossed, color: '#f59e0b' },
  { id: 'staff', label: 'Staff & Personnel', icon: Users, color: '#ec4899' },
  { id: 'marketing', label: 'Marketing & Outreach', icon: Megaphone, color: '#f97316' },
  { id: 'other', label: 'Other', icon: MoreHorizontal, color: '#6b7280' },
];

export const PRIORITY_OPTIONS: LineItemPriority[] = [
  { id: 'critical', label: 'Critical', icon: AlertTriangle, color: '#ef4444' },
  { id: 'normal', label: 'Normal', icon: Clock, color: '#3b82f6' },
  { id: 'optional', label: 'Optional', icon: CheckCircle2, color: '#22c55e' },
];

type SuggestedTemplate = Omit<CampaignLineItem, 'id' | 'description' | 'categoryOther'>;

export const SUGGESTED_TEMPLATES: Record<string, SuggestedTemplate[]> = {
  event: [
    { name: 'Venue Rental', unitCost: 500, quantity: 1, category: 'venue', priority: 'critical' },
    {
      name: 'Catering Services',
      unitCost: 25,
      quantity: 50,
      category: 'food',
      priority: 'critical',
    },
    {
      name: 'Event Signage & Materials',
      unitCost: 150,
      quantity: 1,
      category: 'marketing',
      priority: 'normal',
    },
  ],
  program: [
    {
      name: 'Program Supplies',
      unitCost: 15,
      quantity: 30,
      category: 'supplies',
      priority: 'critical',
    },
    {
      name: 'Transportation (Bus Passes)',
      unitCost: 5,
      quantity: 30,
      category: 'transportation',
      priority: 'critical',
    },
    {
      name: 'Guest Instructor Fee',
      unitCost: 200,
      quantity: 3,
      category: 'staff',
      priority: 'normal',
    },
  ],
  default: [
    {
      name: 'Primary Expense',
      unitCost: 100,
      quantity: 10,
      category: 'supplies',
      priority: 'critical',
    },
    {
      name: 'Outreach Materials',
      unitCost: 50,
      quantity: 5,
      category: 'marketing',
      priority: 'normal',
    },
  ],
};
