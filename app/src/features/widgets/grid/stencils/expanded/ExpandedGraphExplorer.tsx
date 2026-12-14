/**
 * The graph-explorer body: one production V8 chart on the left with its callout beside
 * it, and a strip of metric tiles under both. The chart remounts on each lens switch, so
 * its entrance motion plays again for the new slice.
 */
import { V8Area, V8Bars, V8Battery, V8Legend, V8Sankey } from '../../v8Charts';
import { V8Donut, V8Gantt } from '../../v8ExtraCharts';
import { V8Pyramid } from '../../v8Pyramid';
import { ClampText } from './expandedParts';
import type { ExpandedGraph, GraphExplorerModel } from './expandedTypes';
import styles from './expandedBodies.module.css';

function GraphCanvas({ graph }: { graph: ExpandedGraph }) {
  switch (graph.kind) {
    case 'sankey':
      return (
        <>
          <div className={styles.colHeads}>
            {graph.colHeaders.map((head) => (
              <span key={head}>{head}</span>
            ))}
          </div>
          <div className={styles.sankeyStage}>
            <V8Sankey f={graph.flow} />
          </div>
        </>
      );
    case 'bars':
      return (
        <>
          <V8Legend d={graph.data} channels={graph.channels} />
          <div className={styles.barsStage}>
            <V8Bars d={graph.data} ax />
          </div>
        </>
      );
    case 'area':
      return (
        <div className={styles.areaStage}>
          <div className={styles.areaPlot}>
            <V8Area v={graph.points} ax={graph.axis} />
          </div>
          {graph.runwayMonths !== undefined ? (
            <div className={styles.batteryStrip}>
              <span className={styles.batteryLabel} data-stencil-bubble="">
                {graph.runwayLabel ?? 'Months of runway'}
              </span>
              <V8Battery months={graph.runwayMonths} exact label={graph.runwayLabel} />
            </div>
          ) : null}
        </div>
      );
    case 'donut':
      return <V8Donut rings={graph.rings} pace={graph.pace} paceRow={graph.paceRow} />;
    case 'gantt':
      return <V8Gantt lanes={graph.lanes} axis={graph.axis} todayPct={graph.todayPct} />;
    case 'pyramid':
      return <V8Pyramid tiers={graph.tiers} />;
    default:
      return null;
  }
}

export function ExpandedGraphExplorer({ model }: { model: GraphExplorerModel }) {
  return (
    <div className={styles.graphExplorer} data-testid="expanded-graph-explorer">
      <div className={styles.graphSplit}>
        <div className={styles.graphCanvas} data-graph-kind={model.graph?.kind ?? 'none'}>
          {model.graph ? <GraphCanvas graph={model.graph} /> : null}
        </div>
        <aside className={styles.callout} data-stencil-bubble="">
          <ClampText className={styles.eyebrow} text={model.callout.eyebrow} slot="eyebrow" />
          <span className={styles.calloutValue}>{model.callout.value}</span>
          <ClampText className={styles.calloutNote} text={model.callout.note} slot="calloutNote" />
        </aside>
      </div>
      {model.metrics.length ? (
        <div className={styles.metricGrid}>
          {model.metrics.map((m) => (
            <div key={m.label} className={styles.metricTile} data-stencil-bubble="">
              <ClampText className={styles.metricLabel} text={m.label} slot="eyebrow" />
              <span className={styles.metricValue}>{m.value}</span>
              {m.delta ? <span className={styles.metricDelta}>{m.delta}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
