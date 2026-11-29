import type { ComponentType, ElementType, HTMLAttributes, ReactNode } from 'react';
import type { Variant } from './index';

export function MotionRoot(props: { children?: ReactNode; threshold?: number; rootMargin?: string }): JSX.Element;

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
