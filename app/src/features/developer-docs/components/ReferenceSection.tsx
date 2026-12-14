import { docs, NAV_CLEARANCE } from '../docsStyles';
import { groupAnchor } from '../filterReference';
import { API_BASE_URL } from '../reference.generated';
import type { ApiOperation, ApiParam, ApiReferenceGroup } from '../referenceTypes';
import { Code, CodeBlock } from './CodeBlock';

const SCOPE_TEXT: Record<ApiOperation['scope'], string> = {
  'mcp:read': 'Needs a key with mcp:read.',
  'mcp:stage': 'Needs a key with mcp:stage. Answers 202 Accepted.',
  any: 'Any valid key.',
};

function paramType(param: ApiParam): string {
  return param.enum ? `${param.type}: ${param.enum.join(' | ')}` : param.type;
}

function ParamsTable({ params }: { params: readonly ApiParam[] }) {
  if (params.length === 0) return <p style={docs.muted}>No parameters.</p>;
  return (
    <div style={docs.tableWrap}>
      <table style={{ ...docs.table, minWidth: '520px' }}>
        <thead>
          <tr>
            <th style={docs.th} scope="col">
              Name
            </th>
            <th style={docs.th} scope="col">
              In
            </th>
            <th style={docs.th} scope="col">
              Type
            </th>
            <th style={docs.th} scope="col">
              Description
            </th>
          </tr>
        </thead>
        <tbody>
          {params.map((param) => (
            <tr key={`${param.in}-${param.name}`}>
              <td style={docs.td}>
                <Code>{param.name}</Code>
                {param.required ? <div style={docs.muted}>required</div> : null}
              </td>
              <td style={docs.td}>{param.in}</td>
              <td style={docs.td}>{paramType(param)}</td>
              <td style={docs.td}>{param.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OperationCard({ op }: { op: ApiOperation }) {
  const methodStyle = op.method === 'GET' ? docs.methodGet : docs.methodPost;
  return (
    <article id={op.id} style={docs.card} aria-labelledby={`${op.id}-title`}>
      <h4 id={`${op.id}-title`} style={{ margin: 0 }}>
        <span style={{ ...docs.method, ...methodStyle }}>{op.method}</span>
        <span style={docs.opPath}>{op.path}</span>
      </h4>
      <p style={{ ...docs.p, fontWeight: 700, color: docs.h2.color, margin: '0.75rem 0 0.25rem' }}>
        {op.summary}
      </p>
      <p style={docs.p}>{op.description}</p>
      <p style={docs.muted}>{SCOPE_TEXT[op.scope]}</p>
      <ParamsTable params={op.params} />
      <CodeBlock label="Example" code={op.curl} />
    </article>
  );
}

type ReferenceSectionProps = {
  groups: readonly ApiReferenceGroup[];
  query: string;
};

export function ReferenceSection({ groups, query }: ReferenceSectionProps) {
  const total = groups.reduce((n, g) => n + g.operations.length, 0);
  return (
    <section id="reference" style={docs.section} aria-labelledby="reference-title">
      <h2 id="reference-title" style={docs.h2}>
        Reference
      </h2>
      <p style={docs.p}>
        Every route below is relative to <Code>{API_BASE_URL}</Code>. Query parameters are optional
        unless marked required; an unknown or repeated parameter answers <Code>400</Code>.
      </p>
      {query.trim() ? (
        <p style={docs.muted} role="status">
          {total === 0
            ? `No routes match "${query.trim()}".`
            : `${total} ${total === 1 ? 'route matches' : 'routes match'} "${query.trim()}".`}
        </p>
      ) : null}
      {groups.map((group) => (
        <div key={group.tag}>
          <h3 id={groupAnchor(group.tag)} style={{ ...docs.h3, scrollMarginTop: NAV_CLEARANCE }}>
            {group.tag}
          </h3>
          {group.operations.map((op) => (
            <OperationCard key={op.id} op={op} />
          ))}
        </div>
      ))}
    </section>
  );
}
