import { describe, expect, it } from 'vitest';
import * as grantsBarrel from './index';
import {
  grantsApi,
  grantApprovalsApi,
  grantRequirementsApi,
  grantEligibilityDecisionsApi,
  grantAuditEventsApi,
} from '@api';

/**
 * The grant-domain sub-barrel aggregates every grant re-export that used to live
 * inline in `src/api/index.ts`, plus the Wave F audit domain. These tests prove the
 * sub-barrel is complete AND that the public `@api` path is unchanged: extracting
 * the blocks into `./domains/grants` must not break `import { grantsApi } from '@api'`.
 */

describe('grant-domain sub-barrel', () => {
  it('re-exports every prior grant value API', () => {
    expect(grantsBarrel.grantsApi).toBeDefined();
    expect(grantsBarrel.grantKbApi).toBeDefined();
    expect(grantsBarrel.grantMilestonesApi).toBeDefined();
    expect(grantsBarrel.grantRequirementsApi).toBeDefined();
    expect(grantsBarrel.grantEligibilityDecisionsApi).toBeDefined();
    expect(grantsBarrel.grantApprovalsApi).toBeDefined();
    expect(grantsBarrel.grantDataTablesApi).toBeDefined();
  });

  it('re-exports the prior grant normalizers', () => {
    expect(typeof grantsBarrel.readExtractedRequirement).toBe('function');
    expect(typeof grantsBarrel.readEligibilityDecision).toBe('function');
    expect(typeof grantsBarrel.readApprovalEvent).toBe('function');
    expect(typeof grantsBarrel.readApprovalEvents).toBe('function');
  });

  it('adds the Wave F audit domain', () => {
    expect(grantsBarrel.grantAuditEventsApi).toBeDefined();
    expect(typeof grantsBarrel.grantAuditEventsApi.listForApplication).toBe('function');
    expect(typeof grantsBarrel.grantAuditEventsApi.recordEvent).toBe('function');
    expect(typeof grantsBarrel.grantAuditEventsApi.recordEvents).toBe('function');
    expect(typeof grantsBarrel.readAuditEvent).toBe('function');
    expect(typeof grantsBarrel.readAuditEvents).toBe('function');
  });

  it('adds the Wave G submissions domain', () => {
    expect(grantsBarrel.grantSubmissionsApi).toBeDefined();
    expect(typeof grantsBarrel.grantSubmissionsApi.listForApplication).toBe('function');
    expect(typeof grantsBarrel.grantSubmissionsApi.record).toBe('function');
    expect(typeof grantsBarrel.readSubmission).toBe('function');
    expect(typeof grantsBarrel.readSubmissions).toBe('function');
  });
});

describe('public @api path is unchanged after the extraction', () => {
  it('still resolves the key grant APIs from @api', () => {
    expect(grantsApi).toBeDefined();
    expect(grantApprovalsApi).toBeDefined();
    expect(grantRequirementsApi).toBeDefined();
    expect(grantEligibilityDecisionsApi).toBeDefined();
    expect(grantAuditEventsApi).toBeDefined();
  });
});
