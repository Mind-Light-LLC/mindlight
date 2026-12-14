import { useQuery, type QueryKey } from '@tanstack/react-query';
import { WORKSPACE_TABLES, buildWorkspaceQueryKey } from '@lib/realtime';

const DEFAULT_STALE_TIME_MS = 1000 * 60 * 5;

export interface ApiListErrorLike {
  message?: string | null;
}

interface ApiListEnvelope<TItem> {
  data?: ReadonlyArray<TItem> | null;
  error?: ApiListErrorLike | Error | string | null;
}

export type ApiListResponse<TItem> = ReadonlyArray<TItem> | ApiListEnvelope<TItem>;

export interface ApiListHookState<TItem> {
  items: TItem[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  queryKey: QueryKey;
}

export interface CreateApiListHookOptions<TItem, TScope = string> {
  queryKey?: (scope: TScope) => QueryKey;
  workspaceTable?: string;
  fetcher: (scope: TScope) => Promise<ApiListResponse<TItem>>;
  staleTime?: number;
  isEnabled?: (scope: TScope) => boolean;
  idleQueryKey?: QueryKey;
}

function isApiListEnvelope<TItem>(
  response: ApiListResponse<TItem>,
): response is ApiListEnvelope<TItem> {
  return !Array.isArray(response);
}

function formatApiListError(error: ApiListErrorLike | Error | string): string {
  if (typeof error === 'string') {
    return error.trim() || 'Request failed';
  }
  if (error instanceof Error) {
    return error.message.trim() || 'Request failed';
  }
  return error.message?.trim() || 'Request failed';
}

function unwrapApiListResponse<TItem>(response: ApiListResponse<TItem>): TItem[] {
  if (isApiListEnvelope(response)) {
    if (response.error) {
      throw new Error(formatApiListError(response.error));
    }
    return response.data ? [...response.data] : [];
  }
  return [...response];
}

function resolveScopeQueryKey<TItem, TScope>(
  options: CreateApiListHookOptions<TItem, TScope>,
  scope: TScope,
): QueryKey {
  if (options.queryKey) {
    return options.queryKey(scope);
  }
  if (options.workspaceTable) {
    const entry = WORKSPACE_TABLES.find((row) => row.table === options.workspaceTable);
    if (entry) {
      return buildWorkspaceQueryKey(String(scope), entry);
    }
    return ['workspace', String(scope), options.workspaceTable];
  }
  return ['api-list', scope];
}

/**
 * Factory for typed React Query list hooks backed by `@api` `{ data, error }`
 * envelopes or direct array fetchers. Automatically disables the query when the
 * scope key is null, undefined, or an empty string unless overridden by `isEnabled`.
 */
export function createApiListHook<TItem, TScope = string>(
  options: CreateApiListHookOptions<TItem, TScope>,
): (scope: TScope | null | undefined) => ApiListHookState<TItem> {
  const staleTime = options.staleTime ?? DEFAULT_STALE_TIME_MS;

  return function useApiList(scope: TScope | null | undefined): ApiListHookState<TItem> {
    const hasScope = scope !== null && scope !== undefined;
    const enabled =
      hasScope &&
      (options.isEnabled
        ? options.isEnabled(scope)
        : typeof scope === 'string'
          ? scope.length > 0
          : true);

    const resolvedQueryKey: QueryKey = hasScope
      ? resolveScopeQueryKey(options, scope)
      : (options.idleQueryKey ?? ['api-list-idle']);

    const listQuery = useQuery<TItem[], Error>({
      queryKey: resolvedQueryKey,
      enabled,
      staleTime,
      queryFn: async (): Promise<TItem[]> => {
        if (scope === null || scope === undefined) {
          return [];
        }
        const response = await options.fetcher(scope);
        return unwrapApiListResponse(response);
      },
    });

    return {
      items: listQuery.data ?? [],
      loading: listQuery.isLoading,
      error: listQuery.error ? listQuery.error.message : null,
      refetch: () => {
        void listQuery.refetch();
      },
      queryKey: resolvedQueryKey,
    };
  };
}
