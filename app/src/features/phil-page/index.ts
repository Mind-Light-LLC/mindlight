/**
 * @module features/phil-page
 *
 * The Phil page at `phil:overview`: what Phil is doing, what waits on a person,
 * and what he did. Import only through this barrel. The `phil` tab's body is
 * registered lazily in `@config/workspaceRegistry`; bare `phil` stays the
 * full-page conversation.
 */
export { PhilTabBody } from './PhilTabBody';
