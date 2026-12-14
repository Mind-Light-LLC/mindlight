/** Shapes of the generated API reference (reference.generated.ts). */

export type ApiParam = {
  name: string;
  in: 'query' | 'path' | 'body';
  type: string;
  required: boolean;
  description: string;
  enum?: readonly string[];
  maximum?: number;
};

export type ApiOperation = {
  /** Stable anchor id on the page, `op-<operationId>`. */
  id: string;
  method: 'GET' | 'POST';
  /** Path under the base URL, with `{name}` for a path parameter. */
  path: string;
  tag: string;
  summary: string;
  description: string;
  /** The key scope the route needs: `mcp:read`, `mcp:stage`, or `any` key. */
  scope: 'mcp:read' | 'mcp:stage' | 'any';
  params: readonly ApiParam[];
  curl: string;
};

export type ApiReferenceGroup = {
  tag: string;
  operations: readonly ApiOperation[];
};
