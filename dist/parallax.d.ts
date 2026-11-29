export interface ParallaxOptions {
  /** Element to watch. Default: document. */
  root?: Document | Element;
  /** Also pick up elements added later. Default true. */
  watch?: boolean;
}
export interface ParallaxHandle {
  refresh(): void;
  /** Recalculate now instead of on the next frame. */
  update(): void;
  destroy(): void;
}
export function parallax(options?: ParallaxOptions): ParallaxHandle;
