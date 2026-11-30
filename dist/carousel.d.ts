export type CarouselType = 'slide' | 'axis' | 'fade';
export const CAROUSEL_TYPES: readonly CarouselType[];

export type CarouselDirection = 'forward' | 'back';

export interface CarouselOptions {
  /** 'slide' (Android screen switch), 'axis' (Material shared axis X) or 'fade' (fade through). Default 'slide'. */
  type?: CarouselType;
  duration?: number | 'micro' | 'fast' | 'base' | 'reveal' | 'slow' | (string & {});
  easing?: 'standard' | 'out' | 'in' | 'bounce' | (string & {});
  /** Page to start on. Default 0. */
  index?: number;
  /** next() wraps from the last page to the first. Default true. */
  loop?: boolean;
  onChange?: (index: number, info: { direction: CarouselDirection }) => void;
}

export interface CarouselGoOptions {
  direction?: CarouselDirection;
  type?: CarouselType;
  duration?: CarouselOptions['duration'];
  easing?: CarouselOptions['easing'];
  /** Pass false to change page without animating. */
  animate?: boolean;
}

export interface Carousel {
  readonly index: number;
  readonly count: number;
  /** Resolves to the new index once the animation has finished. */
  go(index: number, options?: CarouselGoOptions): Promise<number>;
  next(options?: Omit<CarouselGoOptions, 'direction'>): Promise<number>;
  prev(options?: Omit<CarouselGoOptions, 'direction'>): Promise<number>;
  /** Call after adding or removing pages. */
  refresh(): void;
  destroy(): void;
}

/** Turn an element's direct children into pages that switch like Android screens. */
export function carousel(el: Element | null | undefined, options?: CarouselOptions): Carousel;

/** The keyframes used for one page. role is 'in' (arriving) or 'out' (leaving). */
export function carouselFrames(type: CarouselType, direction: CarouselDirection, role: 'in' | 'out'): Keyframe[];
