import { useCallback, useEffect, useRef, useState } from 'react';
import { financeApprovalApi, type FinanceApprovalPolicy } from '@api/domains/approvals';
import { useToast } from '@components/ui/Toast';
import {
  checkedPolicy,
  checkedPolicyAccess,
  policyFailure,
  policySaveParams,
  type PolicyAccess,
  type PolicyFields,
  type PolicyScope,
} from './financePolicyModel';

export function useFinanceApprovalPolicy({ nonprofitId, entityType }: PolicyScope) {
  const [access, setAccess] = useState<PolicyAccess | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    policy: FinanceApprovalPolicy;
    unchanged: boolean;
  } | null>(null);
  const sequence = useRef(0);
  const busy = useRef(false);
  const toast = useToast();

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    busy.current = true;
    setAccess(null);
    setError(null);
    setValidationError(null);
    setStatus('loading');
    try {
      const result = await financeApprovalApi.getPolicy(nonprofitId, entityType);
      if (request !== sequence.current) return;
      if (result.error) throw result.error;
      setAccess(checkedPolicyAccess(result.data, { nonprofitId, entityType }));
    } catch (failure) {
      if (request === sequence.current) setError(policyFailure(failure, 'load'));
    } finally {
      if (request === sequence.current) {
        busy.current = false;
        setStatus('ready');
      }
    }
  }, [nonprofitId, entityType]);

  useEffect(() => {
    setReceipt(null);
    void reload();
    return () => {
      sequence.current += 1;
    };
  }, [reload]);

  const save = async (fields: PolicyFields) => {
    if (busy.current || !access || access.canManage !== true || error) return;
    let params: ReturnType<typeof policySaveParams>;
    setValidationError(null);
    try {
      params = policySaveParams({ nonprofitId, entityType }, access.policy, fields);
    } catch (failure) {
      setValidationError(policyFailure(failure, 'save'));
      return;
    }
    const request = ++sequence.current;
    busy.current = true;
    setStatus('saving');
    setError(null);
    setReceipt(null);
    try {
      const result = await financeApprovalApi.setPolicy(params);
      if (request !== sequence.current) return;
      if (result.error) throw result.error;
      const saved = checkedPolicy(result.data, { nonprofitId, entityType });
      const unchanged = JSON.stringify(saved) === JSON.stringify(access.policy);
      if (
        (!unchanged &&
          (saved.policy_revision !== access.policy.policy_revision + 1 ||
            saved.policy_hash === access.policy.policy_hash)) ||
        saved.currency !== params.currency ||
        saved.threshold_minor_units !== params.thresholdMinorUnits ||
        saved.required_approvals !== params.requiredApprovals
      ) {
        throw new Error('Unconfirmed policy response');
      }
      setReceipt({ policy: saved, unchanged });
      setAccess({ policy: saved, canManage: null });
      toast.success(unchanged ? 'Approval rule is unchanged.' : 'Approval rule saved.');
      try {
        const refreshed = await financeApprovalApi.getPolicy(nonprofitId, entityType);
        if (request !== sequence.current) return;
        if (refreshed.error) throw refreshed.error;
        const current = checkedPolicyAccess(refreshed.data, { nonprofitId, entityType });
        if (
          current.policy.policy_revision < saved.policy_revision ||
          (current.policy.policy_revision === saved.policy_revision &&
            JSON.stringify(current.policy) !== JSON.stringify(saved))
        ) {
          throw new Error('Stale policy read after confirmed save');
        }
        setAccess(current);
      } catch (failure) {
        if (request === sequence.current) {
          const warning = `${unchanged ? 'Rule unchanged.' : 'Rule saved.'} ${policyFailure(failure, 'load')}`;
          setError(warning);
          toast.warning(warning);
        }
      }
    } catch (failure) {
      if (request === sequence.current) {
        const message = `Save not confirmed. ${policyFailure(failure, 'save')}`;
        setError(message);
        toast.error(message);
      }
    } finally {
      if (request === sequence.current) {
        busy.current = false;
        setStatus('ready');
      }
    }
  };
  return { access, status, error, validationError, receipt, reload, save };
}
