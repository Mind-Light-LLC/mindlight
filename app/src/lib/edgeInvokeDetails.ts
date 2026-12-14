const detailsByError = new WeakMap<Error, EdgeInvokeErrorDetails>();

export type EdgeInvokeErrorDetails = {
  functionName: string;
  status?: number;
  path?: string;
  responseCode?: string;
  /** The x-correlation-id sent with the call, or the id the edge echoed back. */
  correlationId?: string;
};

export function setEdgeInvokeDetails(target: Error, details: EdgeInvokeErrorDetails): void {
  detailsByError.set(target, details);
}

export function getEdgeInvokeDetails(err: unknown): EdgeInvokeErrorDetails | null {
  if (!(err instanceof Error)) return null;
  return detailsByError.get(err) ?? null;
}

export function copyEdgeInvokeDetails(from: unknown, to: Error): void {
  const d = getEdgeInvokeDetails(from);
  if (d) setEdgeInvokeDetails(to, d);
}
