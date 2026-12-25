'use client';
import * as React from 'react';
import type { CompositeMetadata } from '../../internals/composite/list/CompositeList';
import type { UseFieldValidationReturnValue } from '../../field/root/useFieldValidation';
import { useIsHydrating } from '../../utils/useIsHydrating';
import type { ThumbMetadata } from '../thumb/SliderThumb';
import type { SliderRoot, SliderRootState } from './SliderRoot';

export interface SliderRootContext {
  /**
   * The index of the most recently interacted thumb.
   */
  lastUsedThumbIndex: number;
  controlRef: React.RefObject<HTMLElement | null>;
  validation: UseFieldValidationReturnValue;
  /**
   * Options to format the value.
   */
  format: Intl.NumberFormatOptions | undefined;
  handleInputChange: (
    valueInput: number,
    index: number,
    event: React.KeyboardEvent | React.ChangeEvent,
  ) => void;
  inset: boolean;
  renderBeforeHydration: boolean;
  /**
   * Whether the slider value is an array, including single-thumb arrays.
   */
  isArrayValue: boolean;
  labelId?: string | undefined;
  rootLabelId?: string | undefined;
  /**
   * The large step value of the slider when incrementing or decrementing while the shift key is held,
   * or when using Page-Up or Page-Down keys. Snaps to multiples of this value.
   * @default 10
   */
  largeStep: number;
  /**
   * The locale used by `Intl.NumberFormat` when formatting the value.
   * Defaults to the user's runtime locale.
   */
  locale?: Intl.LocalesArgument | undefined;
  form: string | undefined;
  name: string | undefined;
  /**
   * Function to be called when drag ends and the pointer is released.
   */
  onValueCommitted: (
    newValue: number | readonly number[],
    data: SliderRoot.CommitEventDetails,
  ) => void;
  registerFieldControlRef: React.RefCallback<Element> | null;
  setActive: (index: number) => void;
  setDragging: React.Dispatch<React.SetStateAction<boolean>>;
  setLabelId: React.Dispatch<React.SetStateAction<string | undefined>>;
  /**
   * Applies a new value through `onValueChange` for keyboard, input, track-press,
   * and drag interactions. Returns `true` when the value was applied, or `false`
   * when it was invalid (NaN), unchanged, or the change was canceled.
   */
  setValue: (newValue: number | number[], details: SliderRoot.ChangeEventDetails) => boolean;
  /**
   * The root state. Parts read `disabled`, `dragging`, `max`, `min`, `minStepsBetweenValues`,
   * `orientation`, `step`, `values` and `activeThumbIndex` from here.
   */
  state: SliderRootState;
  thumbCollisionBehavior: 'push' | 'swap' | 'none';
  thumbMap: Map<Node, CompositeMetadata<ThumbMetadata>>;
  thumbRefs: React.RefObject<(HTMLElement | null)[]>;
}

// The first composite list flush publishes a new map, even for a detached portal.
export const INITIAL_THUMB_MAP: SliderRootContext['thumbMap'] = new Map();

export const SliderRootContext = React.createContext<SliderRootContext | undefined>(undefined);

export function useSliderRootContext() {
  const context = React.useContext(SliderRootContext);
  if (context === undefined) {
    throw new Error(
      'SliderRootContext is missing. Slider parts must be placed within <Slider.Root>.',
    );
  }
  return context;
}

// Each part can hydrate separately, including inside a Suspense boundary.
export function useSliderVisibility(
  context: SliderRootContext,
  position: number,
): React.CSSProperties['visibility'] {
  const hydrating = useIsHydrating();
  if (!context.inset) {
    return undefined;
  }

  // `min === max` has no valid position.
  if (!Number.isFinite(position) || (hydrating && !context.renderBeforeHydration)) {
    return 'hidden';
  }

  // The script hides incomplete ranges until all thumbs are parsed or React takes over.
  return hydrating && context.state.values.length > 1
    ? ('var(--base-ui-slider-pending)' as React.CSSProperties['visibility'])
    : undefined;
}
