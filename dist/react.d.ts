import type { ElementType, HTMLAttributes, ReactNode, RefObject } from 'react';
import type { Variant } from './index';
import type { Timeline } from './timeline';
import type { SwipeInfo, PointInfo, PinchInfo, DragOptions } from './gestures';
import type { TransitionOptions } from './route';
import type { Carousel as CarouselController, CarouselOptions, CarouselType } from './carousel';

export function MotionRoot(props: {
  children?: ReactNode; threshold?: number; rootMargin?: string;
  /** Start parallax. Default true. */ parallax?: boolean;
  /** Wire up [data-fm-drag]. Default true. */ gestures?: boolean;
}): JSX.Element;

export function Reveal(
  props: { as?: ElementType; variant?: Variant; delay?: number; children?: ReactNode } & HTMLAttributes<HTMLElement>
): JSX.Element;

export function Stagger(
  props: { as?: ElementType; step?: number; children?: ReactNode } & HTMLAttributes<HTMLElement>
): JSX.Element;

export function Bob(
  props: { as?: ElementType; children?: ReactNode } & HTMLAttributes<HTMLElement>
): JSX.Element;

export function useReducedMotion(): boolean;

export function Parallax(
  props: { as?: ElementType; speed?: number; axis?: 'x' | 'y'; children?: ReactNode } & HTMLAttributes<HTMLElement>
): JSX.Element;

export function Draggable(
  props: { as?: ElementType; axis?: 'x' | 'y' | 'both'; snapBack?: boolean; children?: ReactNode } & HTMLAttributes<HTMLElement>
): JSX.Element;

export function useTimeline(factory: () => Timeline, deps?: ReadonlyArray<unknown>): RefObject<Timeline | null>;

export function useGesture(ref: RefObject<Element | null>, kind: 'swipe', handler: (info: SwipeInfo) => void, options?: { threshold?: number; maxTime?: number; axis?: 'x' | 'y' | 'both' }): void;
export function useGesture(ref: RefObject<Element | null>, kind: 'tap' | 'doubleTap' | 'longPress', handler: (info: PointInfo) => void, options?: Record<string, number>): void;
export function useGesture(ref: RefObject<Element | null>, kind: 'pinch', handler: (info: PinchInfo) => void, options?: { wheel?: boolean; onEnd?(info: { scale: number }): void }): void;

export function useDrag(ref: RefObject<HTMLElement | null>, options?: DragOptions): void;

export function useRouteTransition(): (update: () => void, options?: TransitionOptions) => Promise<'view-transition' | 'fallback' | 'none'>;

/** Attach a carousel to a ref'd element whose children are the pages. The ref holds the controller once mounted. */
export function useCarousel(ref: RefObject<Element | null>, options?: CarouselOptions): RefObject<CarouselController | null>;

/** A frame whose children are pages. Change `index` and the page switches like an Android screen; the frame never moves. */
export function Carousel(
  props: {
    as?: ElementType; index?: number; type?: CarouselType;
    duration?: CarouselOptions['duration']; easing?: CarouselOptions['easing']; loop?: boolean;
    children?: ReactNode;
  } & Omit<HTMLAttributes<HTMLElement>, 'children'>,
): JSX.Element;
