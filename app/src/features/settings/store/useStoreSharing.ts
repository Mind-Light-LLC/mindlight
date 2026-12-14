import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { useToast } from '@components/ui/Toast';
import { getStatusLabel } from './reviewStatusModel';
import {
  STORE_SHARING_COPY,
  describeDelistMessage,
  describeSubmitError,
  describeSubmitSuccess,
  describeWithdrawError,
  describeWithdrawSuccess,
} from './storeSharingCopy';
import type {
  StoreResult,
  StoreSharingPort,
  StoreSharingSettings,
  StoreSharingSnapshot,
} from './storeSharingTypes';

export class StoreUnavailableError extends Error {
  readonly code = 'WORKSPACE_STORE_UNAVAILABLE';
  constructor() {
    super('Workspace Store is not connected yet.');
    this.name = 'StoreUnavailableError';
  }
}

export function isStoreUnavailableError(error: Error | null | undefined): boolean {
  return error instanceof StoreUnavailableError;
}

const unavailableResult = <T>(): Promise<StoreResult<T>> =>
  Promise.resolve({ data: null, error: new StoreUnavailableError() });

/**
 * Production default port until the Workspace Store API cell lands.
 * Surfaces an honest not-connected state rather than fixture data.
 */
export const unavailableStoreSharingPort: StoreSharingPort = {
  load: () => unavailableResult(),
  saveSettings: () => unavailableResult(),
  startDraft: () => unavailableResult(),
  submitForReview: () => unavailableResult(),
  withdraw: () => unavailableResult(),
};

export type StoreSharingStatus = 'loading' | 'ready' | 'error' | 'not-connected';

export interface UseStoreSharingResult {
  status: StoreSharingStatus;
  snapshot: StoreSharingSnapshot | null;
  error: Error | null;
  pendingSettings: Readonly<Record<keyof StoreSharingSettings, boolean>>;
  busyAction: boolean;
  reload: () => void;
  setSetting: (key: keyof StoreSharingSettings, next: boolean) => Promise<void>;
  startDraft: (workspaceId: string) => Promise<string | null>;
  submitForReview: (
    workspaceId: string,
    assertions: { noClientInfo: true; acceptedTerms: true },
  ) => Promise<void>;
  withdraw: (workspaceId: string) => Promise<void>;
}

const INITIAL_PENDING: Record<keyof StoreSharingSettings, boolean> = {
  staffMayStartFromStore: false,
  neverListPublicly: false,
};

export function useStoreSharing(
  nonprofitId: string,
  port: StoreSharingPort = unavailableStoreSharingPort,
): UseStoreSharingResult {
  const toast = useToast();
  const confirm = useConfirmDialog();
  const [status, setStatus] = useState<StoreSharingStatus>('loading');
  const [snapshot, setSnapshot] = useState<StoreSharingSnapshot | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [pendingSettings, setPendingSettings] =
    useState<Record<keyof StoreSharingSettings, boolean>>(INITIAL_PENDING);
  const [busyAction, setBusyAction] = useState(false);

  const pendingRef = useRef<Record<keyof StoreSharingSettings, boolean>>({ ...INITIAL_PENDING });
  const busyRef = useRef(false);
  const loadRequestId = useRef(0);

  const fetchSnapshot = useCallback(async () => {
    const reqId = ++loadRequestId.current;
    setStatus('loading');
    setError(null);

    try {
      const res = await port.load(nonprofitId);
      if (reqId !== loadRequestId.current) return;
      if (res.error) {
        setSnapshot(null);
        setError(res.error);
        setStatus(isStoreUnavailableError(res.error) ? 'not-connected' : 'error');
        return;
      }
      setSnapshot(res.data);
      setStatus('ready');
    } catch (caught) {
      if (reqId !== loadRequestId.current) return;
      const err = caught instanceof Error ? caught : new Error(String(caught));
      setSnapshot(null);
      setError(err);
      setStatus(isStoreUnavailableError(err) ? 'not-connected' : 'error');
    }
  }, [nonprofitId, port]);

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  const reload = useCallback(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  const setSetting = useCallback(
    async (key: keyof StoreSharingSettings, next: boolean) => {
      if (!snapshot || pendingRef.current[key]) return;

      if (key === 'neverListPublicly' && next) {
        const activeOutward = snapshot.workspaces.filter(
          (w) => w.status === 'listed' || w.status === 'in_review',
        );
        if (activeOutward.length > 0) {
          const accepted = await confirm({
            title: STORE_SHARING_COPY.delistTitle,
            message: describeDelistMessage(activeOutward.map((w) => w.name)),
            confirmLabel: STORE_SHARING_COPY.delistConfirm,
            cancelLabel: STORE_SHARING_COPY.delistCancel,
            variant: 'warning',
          });
          if (!accepted) return;
        }
      }

      const previous = snapshot.settings[key];
      pendingRef.current[key] = true;
      setPendingSettings({ ...pendingRef.current });
      setSnapshot((prev) =>
        prev ? { ...prev, settings: { ...prev.settings, [key]: next } } : prev,
      );

      try {
        const res = await port.saveSettings(nonprofitId, { [key]: next });
        if (res.error) {
          throw res.error;
        }
        setSnapshot((prev) => (prev ? { ...prev, settings: res.data } : prev));
      } catch {
        setSnapshot((prev) =>
          prev ? { ...prev, settings: { ...prev.settings, [key]: previous } } : prev,
        );
        toast.error(STORE_SHARING_COPY.toastSettingFailed);
      } finally {
        pendingRef.current[key] = false;
        setPendingSettings({ ...pendingRef.current });
      }
    },
    [confirm, nonprofitId, port, snapshot, toast],
  );

  const startDraft = useCallback(
    async (workspaceId: string): Promise<string | null> => {
      if (!snapshot || busyRef.current) return null;
      busyRef.current = true;
      setBusyAction(true);

      try {
        const res = await port.startDraft(nonprofitId, workspaceId);
        if (res.error) {
          toast.error(STORE_SHARING_COPY.toastSettingFailed);
          return null;
        }
        const created = res.data;
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                workspaces: [...prev.workspaces, created],
                shareable: prev.shareable.filter((item) => item.id !== workspaceId),
              }
            : prev,
        );
        return created.id;
      } catch {
        toast.error(STORE_SHARING_COPY.toastSettingFailed);
        return null;
      } finally {
        busyRef.current = false;
        setBusyAction(false);
      }
    },
    [nonprofitId, port, snapshot, toast],
  );

  const submitForReview = useCallback(
    async (workspaceId: string, assertions: { noClientInfo: true; acceptedTerms: true }) => {
      if (!snapshot || busyRef.current) return;
      const target = snapshot.workspaces.find((w) => w.id === workspaceId);
      const name = target?.name ?? workspaceId;

      busyRef.current = true;
      setBusyAction(true);

      try {
        const res = await port.submitForReview(nonprofitId, workspaceId, assertions);
        if (res.error) {
          toast.error(describeSubmitError(name));
          return;
        }
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                workspaces: prev.workspaces.map((w) => (w.id === workspaceId ? res.data : w)),
              }
            : prev,
        );
        toast.success(describeSubmitSuccess(name));
      } catch {
        toast.error(describeSubmitError(name));
      } finally {
        busyRef.current = false;
        setBusyAction(false);
      }
    },
    [nonprofitId, port, snapshot, toast],
  );

  const withdraw = useCallback(
    async (workspaceId: string) => {
      if (!snapshot || busyRef.current) return;
      const target = snapshot.workspaces.find((w) => w.id === workspaceId);
      const name = target?.name ?? workspaceId;
      const statusLabel = target ? getStatusLabel(target.status) : 'listed';

      busyRef.current = true;
      setBusyAction(true);

      try {
        const res = await port.withdraw(nonprofitId, workspaceId);
        if (res.error) {
          toast.error(describeWithdrawError(name, statusLabel));
          return;
        }
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                workspaces: prev.workspaces.map((w) => (w.id === workspaceId ? res.data : w)),
              }
            : prev,
        );
        toast.success(describeWithdrawSuccess(name));
      } catch {
        toast.error(describeWithdrawError(name, statusLabel));
      } finally {
        busyRef.current = false;
        setBusyAction(false);
      }
    },
    [nonprofitId, port, snapshot, toast],
  );

  return {
    status,
    snapshot,
    error,
    pendingSettings,
    busyAction,
    reload,
    setSetting,
    startDraft,
    submitForReview,
    withdraw,
  };
}
