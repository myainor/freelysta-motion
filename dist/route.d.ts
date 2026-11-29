export type RouteType = 'fade' | 'slide' | 'rise';
export const ROUTE_TYPES: readonly RouteType[];

export interface TransitionOptions {
  type?: RouteType;
  direction?: 'forward' | 'back';
  /** Use the browser's View Transitions API when available. Default true. */
  native?: boolean;
  /** Element to animate in the fallback. Default [data-fm-route-root] or <body>. */
  container?: Element;
  duration?: number | 'micro' | 'fast' | 'base' | 'reveal' | 'slow' | (string & {});
  easing?: 'standard' | 'out' | 'in' | 'bounce' | (string & {});
}

export function supportsViewTransitions(): boolean;
export function nameElements(root?: Document | Element): void;
export function transition(update: () => void | Promise<void>, options?: TransitionOptions): Promise<'view-transition' | 'fallback' | 'none'>;
