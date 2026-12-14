import { docs, NAV_CLEARANCE } from '../docsStyles';
import { PROBLEM_TYPE_BASE, PROBLEM_TYPES, SAMPLE_PROBLEM } from '../docsContent';
import { Code, CodeBlock } from './CodeBlock';

/**
 * The errors section. Each problem type row carries the anchor `#<type>`,
 * because every problem the API returns has a `type` URL that points here.
 */
export function ErrorsSection() {
  return (
    <section id="errors" style={docs.section} aria-labelledby="errors-title">
      <h2 id="errors-title" style={docs.h2}>
        Errors
      </h2>
      <p style={docs.p}>
        Every error has one shape: an RFC 9457 problem, sent as{' '}
        <Code>application/problem+json</Code>, with <Code>type</Code>, <Code>title</Code>,{' '}
        <Code>status</Code>, <Code>detail</Code> and <Code>requestId</Code>. Branch on{' '}
        <Code>type</Code>; show <Code>detail</Code> to a person; quote <Code>requestId</Code> to
        support.
      </p>
      <CodeBlock label="Example" code={SAMPLE_PROBLEM} />
      <div style={docs.tableWrap}>
        <table style={docs.table}>
          <thead>
            <tr>
              <th style={docs.th} scope="col">
                Type
              </th>
              <th style={docs.th} scope="col">
                Status
              </th>
              <th style={docs.th} scope="col">
                When it happens
              </th>
            </tr>
          </thead>
          <tbody>
            {PROBLEM_TYPES.map((problem) => (
              <tr key={problem.type} id={problem.type} style={{ scrollMarginTop: NAV_CLEARANCE }}>
                <td style={docs.td}>
                  <a href={`#${problem.type}`} style={{ color: 'inherit' }}>
                    <Code>{problem.type}</Code>
                  </a>
                  <div style={docs.muted}>{problem.title}</div>
                </td>
                <td style={docs.td}>{problem.status}</td>
                <td style={docs.td}>{problem.when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={docs.muted}>
        The full <Code>type</Code> value is <Code>{`${PROBLEM_TYPE_BASE}<type>`}</Code>.
      </p>
    </section>
  );
}
