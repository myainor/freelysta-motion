export interface PointInfo { x: number; y: number; event: PointerEvent }

export interface SwipeInfo {
  direction: 'left' | 'right' | 'up' | 'down';
  dx: number; dy: number; distance: number;
  /** px per ms. */
  velocity: number;
  event: PointerEvent;
}
export function swipe(
  el: Element,
  handler: (info: SwipeInfo) => void,
  options?: { threshold?: number; maxTime?: number; axis?: 'x' | 'y' | 'both' }
): () => void;

export function tap(el: Element, handler: (info: PointInfo) => void, options?: { slop?: number; maxTime?: number }): () => void;
export function doubleTap(el: Element, handler: (info: PointInfo) => void, options?: { delay?: number; radius?: number; slop?: number; maxTime?: number }): () => void;
export function longPress(el: Element, handler: (info: PointInfo) => void, options?: { delay?: number; slop?: number }): () => void;

export interface DragState { x: number; y: number; event: PointerEvent }
export interface DragEnd extends DragState { velocityX: number; velocityY: number; snapped: boolean }
export interface DragOptions {
  axis?: 'x' | 'y' | 'both';
  bounds?: { left?: number; right?: number; top?: number; bottom?: number };
  snapBack?: boolean;
  onStart?(state: DragState): void;
  onMove?(state: DragState & { dx: number; dy: number }): void;
  onEnd?(state: DragEnd): void;
}
export function drag(el: HTMLElement, options?: DragOptions): (() => void) & { reset(): void };

export interface PinchInfo {
  /** Relative to the start of the gesture. 1 = unchanged. */
  scale: number;
  delta: number;
  center: { x: number; y: number };
  source: 'touch' | 'wheel';
  event: Event;
}
export function pinch(
  el: Element,
  handler: (info: PinchInfo) => void,
  options?: { onEnd?(info: { scale: number }): void; wheel?: boolean }
): () => void;

export interface GesturesHandle { refresh(): void; destroy(): void }
export function gestures(options?: { root?: Document | Element; watch?: boolean }): GesturesHandle;
