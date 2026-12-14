import { describe, it, expect } from 'vitest';
import {
  REVIEWER_ROLES,
  REVIEWER_ROLE_LABELS,
  REQUIRED_REVIEWER_ROLES,
  reviewerRoleLabel,
} from './approvalRoleModel';

describe('approvalRoleModel', () => {
  it('lists the four roles in canonical order', () => {
    expect(REVIEWER_ROLES).toEqual(['grants_lead', 'program', 'finance', 'executive']);
  });

  it('has a non-empty label for every role', () => {
    for (const role of REVIEWER_ROLES) {
      expect(REVIEWER_ROLE_LABELS[role].length).toBeGreaterThan(0);
      expect(reviewerRoleLabel(role)).toBe(REVIEWER_ROLE_LABELS[role]);
    }
  });

  it('requires all four roles for readiness', () => {
    expect(REQUIRED_REVIEWER_ROLES).toEqual(REVIEWER_ROLES);
  });
});
