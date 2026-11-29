export type Position = number | `+=${number}` | `-=${number}` | '<' | `<+${number}` | `<-${number}`;
export type Duration = number | 'micro' | 'fast' | 'base' | 'reveal' | 'slow' | (string & {});
export type Easing = 'standard' | 'out' | 'in' | 'bounce' | (string & {});

/** Shorthand: x, y (px), scale, rotate (deg). Any other key is a plain CSS property (opacity, filter, …). */
export interface Pose {
  x?: number | string; y?: number | string; scale?: number; rotate?: number | string;
  opacity?: number;
  [cssProperty: string]: string | number | undefined;
}

export interface StepSpec {
  from?: Pose;
  to?: Pose;
  duration?: Duration;
  easing?: Easing;
  /** ms between each target of this step. */
  stagger?: number;
  /** ms before this step starts, on top of its position. */
  delay?: number;
}

export interface TimelineOptions {
  defaults?: { duration?: Duration; easing?: Easing };
  /** Playback speed multiplier. Default 1. */
  speed?: number;
  /** Called every frame with progress 0..1. */
  onUpdate?(progress: number): void;
  onComplete?(): void;
}

export interface Timeline {
  add(target: Element | Element[] | NodeListOf<Element> | string, spec?: StepSpec, position?: Position): Timeline;
  /** Resolves when it reaches the end. Jumps to the end with reduced motion. */
  play(): Promise<void>;
  /** Resolves when it reaches the start. */
  reverse(): Promise<void>;
  pause(): Timeline;
  restart(): Promise<void>;
  seek(ms: number): Timeline;
  progress(): number;
  progress(p: number): Timeline;
  destroy(): void;
  readonly duration: number;
  readonly time: number;
  readonly playing: boolean;
}

export function timeline(options?: TimelineOptions): Timeline;
