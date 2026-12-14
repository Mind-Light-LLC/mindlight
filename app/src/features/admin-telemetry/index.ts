/**
 * @module features/admin-telemetry
 *
 * Admin-only telemetry surfaces. Today: Phil LLM health widget + route.
 *
 * Mount the route via @/features/admin-telemetry only; do not deep-import
 * the components directory from outside the feature folder.
 */

export { default as PhilLlmHealthWidget } from './components/PhilLlmHealthWidget';
export { default as PhilLlmHealthRoute } from './components/PhilLlmHealthRoute';
export { default as ContinualLoopDashboard } from './components/ContinualLoopDashboard';
export { default as PhilModelObservatory } from './components/PhilModelObservatory';
export {
  useContinualLoopMetrics,
  type ContinualLoopMetricsState,
} from './components/useContinualLoopMetrics';
