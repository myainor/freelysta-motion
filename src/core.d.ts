export type Variant = 'up' | 'down' | 'left' | 'right' | 'fade' | 'scale' | 'pop' | 'peek';
export const VARIANTS: readonly Variant[];

export interface InitOptions {
  /** Element to watch. Default: document. */
  root?: Document | Element;
  /** How much of an element must show before it reveals. Default 0.12. */
  threshold?: number;
  /** Trigger margin. Default '0px 0px -6% 0px'. */
  rootMargin?: string;
  /** Also pick up elements added later. Default true. */
  watch?: boolean;
}

export interface Motion {
  /** Scan again for new [data-fm] elements. */
  refresh(): void;
  /** Stop observing and remove the fm-js class. */
  destroy(): void;
}

export function init(options?: InitOptions): Motion;
export function prefersReducedMotion(): boolean;
export function setMotion(mode: 'on' | 'off' | 'auto'): void;
export function staggerChildren(container: Element): Element[];
