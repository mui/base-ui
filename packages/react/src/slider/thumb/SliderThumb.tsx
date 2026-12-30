'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { visuallyHidden } from '@base-ui/utils/visuallyHidden';
import { ownerWindow } from '@base-ui/utils/owner';
import { script as prehydrationScript } from '#prehydration/slider/thumb';
import { clamp } from '@base-ui/utils/clamp';
import { formatNumber } from '@base-ui/utils/formatNumber';
import { contains } from '@base-ui/utils/shadowDom';
import type { BaseUIComponentProps } from '../../internals/types';
import { mergeProps } from '../../merge-props';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { useIsHydrating } from '../../utils/useIsHydrating';
import { useFormatLocale } from '../../utils/useFormatLocale';
import { useRenderElement } from '../../internals/useRenderElement';
import { valueToPercent } from '../../utils/valueToPercent';
import {
  ARROW_UP,
  ARROW_RIGHT,
  ARROW_LEFT,
  HOME,
  END,
  COMPOSITE_KEYS,
  PAGE_UP,
  PAGE_DOWN,
} from '../../internals/composite/composite';
import { useCompositeListItem } from '../../internals/composite/list/useCompositeListItem';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { PrehydrationScript } from '../../internals/PrehydrationScript';
import { useFieldRootContext } from '../../internals/field-root-context/FieldRootContext';
import { useSetFieldFocused } from '../../internals/field-root-context/useSetFieldFocused';
import { matchesFocusVisible } from '../../utils/popups/element';
import { useLabelableId } from '../../internals/labelable-provider/useLabelableId';
import { getSliderValue } from '../utils/getSliderValue';
import { getDecimalPrecision } from '../../utils/decimal';
import { roundValueToStep } from '../utils/roundValueToStep';
import type { SliderRootState } from '../root/SliderRoot';
import { useSliderRootContext } from '../root/SliderRootContext';
import { sliderStateAttributesMapping } from '../root/stateAttributesMapping';
import * as SliderThumbDataAttributes from './SliderThumbDataAttributes';

function getDefaultAriaValueText(
  values: readonly number[],
  index: number,
  format: Intl.NumberFormatOptions | undefined,
  locale: Intl.LocalesArgument | undefined,
): string | undefined {
  if (index < 0) {
    return undefined;
  }

  if (values.length === 2) {
    return `${formatNumber(values[index], locale, format)} ${index === 0 ? 'start' : 'end'} range`;
  }

  return format ? formatNumber(values[index], locale, format) : undefined;
}

function getNewValue(
  thumbValue: number,
  increment: number,
  direction: number,
  min: number,
  max: number,
): number {
  const value = thumbValue + increment * direction;
  const roundedValue = Number(
    value.toFixed(
      Math.max(
        getDecimalPrecision(thumbValue),
        getDecimalPrecision(increment),
        getDecimalPrecision(min),
      ),
    ),
  );
  return clamp(roundedValue, min, max);
}

/**
 * The draggable part of the slider at the tip of the indicator.
 * Renders a `<div>` element and a nested `<input type="range">`.
 *
 * Documentation: [Base UI Slider](https://base-ui.com/react/components/slider)
 */
export const SliderThumb = React.forwardRef(function SliderThumb(
  componentProps: SliderThumb.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    children: childrenProp,
    'aria-describedby': ariaDescribedByProp,
    'aria-label': ariaLabelProp,
    'aria-labelledby': ariaLabelledByProp,
    'aria-valuetext': ariaValueTextProp,
    disabled: disabledProp = false,
    getAriaLabel: getAriaLabelProp,
    getAriaValueText: getAriaValueTextProp,
    id: idProp,
    index: indexProp,
    inputRef: inputRefProp,
    onBlur: onBlurProp,
    onFocus: onFocusProp,
    onKeyDown: onKeyDownProp,
    tabIndex: tabIndexProp,
    ...elementProps
  } = componentProps;

  const id = useBaseUiId(idProp);

  const {
    lastUsedThumbIndex,
    controlRef,
    validation,
    format,
    handleInputChange,
    inset,
    isArrayValue,
    labelId,
    largeStep,
    locale,
    form,
    name,
    renderBeforeHydration,
    setActive,
    setIndicatorPosition,
    state,
    thumbRefs,
  } = useSliderRootContext();
  const {
    activeThumbIndex: activeIndex,
    disabled: contextDisabled,
    max,
    min,
    minStepsBetweenValues,
    orientation,
    step,
    values: sliderValues,
  } = state;
  // Resolved here rather than in Root, since this part can hydrate later, e.g. inside Suspense.
  const formatLocale = useFormatLocale(locale);

  const direction = useDirection();

  const disabled = disabledProp || contextDisabled;
  const range = sliderValues.length > 1;
  const vertical = orientation === 'vertical';
  const rtl = direction === 'rtl';

  const { setTouched, validationMode } = useFieldRootContext();

  const thumbRef = React.useRef<HTMLElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const setFocused = useSetFieldFocused(disabled, inputRef);
  const restoringFocusVisibleRef = React.useRef(false);

  const defaultInputId = useBaseUiId();
  const labelableId = useLabelableId();
  const inputId = range ? defaultInputId : labelableId;

  const thumbMetadata = React.useMemo(
    () => ({
      inputId,
      disabled,
      valueIndex: indexProp,
    }),
    [inputId, disabled, indexProp],
  );

  const { ref: listItemRef, index: compositeIndex } = useCompositeListItem<ThumbMetadata>({
    metadata: thumbMetadata,
  });

  const index = !range ? 0 : (indexProp ?? compositeIndex);
  const last = index === sliderValues.length - 1;
  const thumbValue = sliderValues[index];
  const thumbValuePercent = valueToPercent(thumbValue, min, max);

  // The furthest values the keyboard can move this thumb to.
  const minDistance = step * minStepsBetweenValues;
  const lowerBound = Number.isFinite(sliderValues[index - 1])
    ? sliderValues[index - 1] + minDistance
    : min;
  const upperBound = Number.isFinite(sliderValues[index + 1])
    ? sliderValues[index + 1] - minDistance
    : max;

  // A native range input rounds its value to the nearest step, so a value between steps is
  // submitted by a hidden input instead. The tolerance ignores floating-point noise.
  const submitsHiddenInput =
    Boolean(name) &&
    thumbValue !== undefined &&
    Math.abs(roundValueToStep(thumbValue, step, min) - thumbValue) > step * 1e-6;

  const [positionPercent, setPositionPercent] = React.useState<number | undefined>();
  const isHydrating = useIsHydrating();

  // The last position and indicator edge applied, including updates that haven't rendered yet.
  const appliedInsetRef = React.useRef<[number | undefined, number]>([undefined, -1]);

  const getInsetPosition = useStableCallback((sync?: boolean) => {
    const control = controlRef.current;
    const thumb = thumbRef.current;
    if (!control || !thumb) {
      return;
    }

    const thumbRect = thumb.getBoundingClientRect();
    const controlRect = control.getBoundingClientRect();

    const side = vertical ? 'height' : 'width';

    // A hidden control measures 0, so keep the last position until it can be measured again.
    if (!controlRect[side]) {
      return;
    }

    // the total travel distance adjusted to account for the thumb size
    const controlSize = controlRect[side] - thumbRect[side];
    // px distance from the starting edge (inline-start or bottom) to the thumb center
    const thumbOffsetFromControlEdge =
      thumbRect[side] / 2 + (controlSize * thumbValuePercent) / 100;
    const nextPositionPercent = (thumbOffsetFromControlEdge / controlRect[side]) * 100;
    // `min === max` has no valid position, which hides the thumb.
    const nextInsetPosition = Number.isFinite(nextPositionPercent)
      ? nextPositionPercent
      : undefined;

    // The indicator edge this thumb drives: 0 = start, 1 = end, -1 = none.
    let indicatorEdge = -1;
    if (index === 0) {
      indicatorEdge = 0;
    } else if (last) {
      indicatorEdge = 1;
    }

    const [appliedPosition, appliedEdge] = appliedInsetRef.current;
    if (nextInsetPosition === appliedPosition && indicatorEdge === appliedEdge) {
      return;
    }

    appliedInsetRef.current = [nextInsetPosition, indicatorEdge];

    const update = () => {
      setPositionPercent(nextInsetPosition);

      if (indicatorEdge === 0) {
        setIndicatorPosition((prevPosition) => [nextInsetPosition, prevPosition[1]]);
      } else if (indicatorEdge === 1) {
        setIndicatorPosition((prevPosition) => [prevPosition[0], nextInsetPosition]);
      }
    };

    if (sync) {
      ReactDOM.flushSync(update);
    } else {
      update();
    }
  });

  useIsoLayoutEffect(() => {
    if (inset) {
      getInsetPosition();
    }
    // `index` and `last` decide which indicator edge this thumb drives.
  }, [getInsetPosition, inset, thumbValuePercent, index, last]);

  useIsoLayoutEffect(() => {
    if (!inset) {
      return undefined;
    }

    let resizeObserver: ResizeObserver | undefined;
    let cancelled = false;

    // The control's ref attaches after this descendant's layout effect runs.
    queueMicrotask(() => {
      const control = controlRef.current;
      const thumb = thumbRef.current;

      if (cancelled || !control || !thumb) {
        return;
      }

      const ResizeObserverCtor = ownerWindow(control).ResizeObserver;
      if (typeof ResizeObserverCtor === 'function') {
        // Observer callbacks run before paint; flush so a resize never paints a stale position.
        resizeObserver = new ResizeObserverCtor(() => getInsetPosition(true));
        resizeObserver.observe(control);
        resizeObserver.observe(thumb);
      }

      // Still before the first paint, so flush to avoid a frame with the thumb hidden.
      // The observer exists first, so an unmount during this flush disconnects it.
      getInsetPosition(true);
    });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
    };
  }, [controlRef, getInsetPosition, inset]);

  const startEdge = vertical ? 'bottom' : 'insetInlineStart';
  const crossOffsetProperty = vertical ? 'left' : 'top';

  let zIndex: number | undefined;
  if (activeIndex === index) {
    zIndex = range ? 2 : 1;
  } else if (range && lastUsedThumbIndex === index) {
    zIndex = 1;
  }

  let thumbStyle: React.CSSProperties;
  if (!inset && !Number.isFinite(thumbValuePercent)) {
    thumbStyle = visuallyHidden;
  } else {
    thumbStyle = {
      position: 'absolute',
      [startEdge]: inset ? 'var(--position)' : `${thumbValuePercent}%`,
      [crossOffsetProperty]: '50%',
      translate: `${(vertical || !rtl ? -1 : 1) * 50}% ${(vertical ? 1 : -1) * 50}%`,
      zIndex,
      ...(inset && {
        ['--position' as string]: `${positionPercent ?? 0}%`,
        visibility:
          (renderBeforeHydration && isHydrating) || positionPercent === undefined
            ? ('hidden' as const)
            : undefined,
      }),
    };
  }

  let cssWritingMode: React.CSSProperties['writingMode'];
  if (vertical) {
    cssWritingMode = rtl ? 'vertical-rl' : 'vertical-lr';
  }

  let ariaLabel = ariaLabelProp;
  if (typeof getAriaLabelProp === 'function') {
    ariaLabel = thumbValue !== undefined ? getAriaLabelProp(index) : undefined;
  }

  let ariaValueText: string | undefined;
  if (typeof getAriaValueTextProp !== 'function') {
    ariaValueText =
      ariaValueTextProp ?? getDefaultAriaValueText(sliderValues, index, format, formatLocale);
  } else if (thumbValue !== undefined) {
    ariaValueText = getAriaValueTextProp(
      formatNumber(thumbValue, formatLocale, format),
      thumbValue,
      index,
    );
  }

  const inputProps = mergeProps<'input'>(
    {
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledByProp ?? (ariaLabel == null ? labelId : undefined),
      'aria-describedby': ariaDescribedByProp,
      'aria-orientation': orientation,
      // The native `min` and `max` stay the slider's own, as `min` is also the origin of the steps.
      ...(range &&
        thumbValue !== undefined && {
          'aria-valuemin': Math.min(thumbValue, lowerBound),
          'aria-valuemax': Math.max(thumbValue, upperBound),
        }),
      'aria-valuenow': thumbValue,
      'aria-valuetext': ariaValueText,
      disabled,
      form,
      id: inputId,
      max,
      min,
      name: submitsHiddenInput ? undefined : name,
      onChange(event) {
        handleInputChange(event.currentTarget.valueAsNumber, index, event);
      },
      onFocus(event) {
        const isRestoringFocusVisible = restoringFocusVisibleRef.current;
        restoringFocusVisibleRef.current = false;
        setActive(index);
        setFocused(true);

        if (isRestoringFocusVisible) {
          event.stopPropagation();
        }
      },
      onBlur(event) {
        if (restoringFocusVisibleRef.current) {
          event.stopPropagation();
          return;
        }

        setActive(-1);

        // Keep field-level blur logic from running while focus moves to another thumb
        // of the same slider, so validation doesn't commit mid-interaction.
        if (thumbRefs.current.some((thumb) => contains(thumb, event.relatedTarget))) {
          return;
        }

        setTouched(true);
        setFocused(false);

        if (validationMode === 'onBlur') {
          validation.commit(
            getSliderValue(thumbValue, index, min, max, isArrayValue, sliderValues),
          );
        }
      },
      onKeyDown(event: React.KeyboardEvent) {
        const { key } = event;
        const isPageKey = key === PAGE_UP || key === PAGE_DOWN;

        if (event.defaultPrevented || !(isPageKey || COMPOSITE_KEYS.has(key))) {
          return;
        }

        if (!isPageKey) {
          event.stopPropagation();
        }

        let newValue: number;
        if (key === END) {
          newValue = upperBound;
        } else if (key === HOME) {
          newValue = lowerBound;
        } else {
          // The remaining keys are the arrow and page keys.
          const forward =
            key === ARROW_UP || key === PAGE_UP || key === (rtl ? ARROW_LEFT : ARROW_RIGHT);
          newValue = getNewValue(
            roundValueToStep(thumbValue, step, min),
            event.shiftKey || isPageKey ? largeStep : step,
            forward ? 1 : -1,
            min,
            max,
          );
        }

        const input = event.currentTarget as HTMLInputElement;

        if (!matchesFocusVisible(input)) {
          restoringFocusVisibleRef.current = true;
          input.blur();
          input.focus({
            preventScroll: true,
            // Show `:focus-visible` after keyboard interaction, even if the
            // thumb was previously focused by a pointer.
            focusVisible: true,
          });
        }

        handleInputChange(newValue, index, event);
        event.preventDefault();
      },
      step,
      style: {
        ...visuallyHidden,
        // So that VoiceOver's focus indicator matches the thumb's position and dimensions
        top: 0,
        width: '100%',
        height: '100%',
        writingMode: cssWritingMode,
      },
      tabIndex: tabIndexProp,
      type: 'range',
      value: thumbValue ?? '',
    },
    (props) => validation.getValidationProps(disabled, props),
    {
      // Attached to the `input` (not the thumb wrapper) so `event.currentTarget` is the
      // input, matching `onKeyDown`. The synthetic blur/focus dispatched while restoring
      // `:focus-visible` is internal and must not be forwarded to the user's handlers.
      onFocus(event) {
        if (!restoringFocusVisibleRef.current) {
          onFocusProp?.(event);
        }
      },
      onBlur(event) {
        if (!restoringFocusVisibleRef.current) {
          onBlurProp?.(event);
        }
      },
      onKeyDown: onKeyDownProp,
    },
  );

  const mergedInputRef = useMergedRefs(inputRef, validation.inputRef, inputRefProp);

  return useRenderElement('div', elementProps, {
    state: { ...state, disabled },
    ref: [forwardedRef, listItemRef, thumbRef],
    props: [
      {
        [SliderThumbDataAttributes.index as string]: index,
        children: (
          <React.Fragment>
            {childrenProp}
            <input ref={mergedInputRef} {...inputProps} suppressHydrationWarning />
            {submitsHiddenInput && (
              <input type="hidden" name={name} form={form} disabled={disabled} value={thumbValue} />
            )}
            {/* Rendered with the last thumb to ensure all preceding thumbs are already in the DOM. */}
            {inset && last && renderBeforeHydration && (
              <PrehydrationScript script={prehydrationScript} />
            )}
          </React.Fragment>
        ),
        id,
        style: thumbStyle,
        suppressHydrationWarning: renderBeforeHydration || undefined,
      },
      elementProps,
    ],
    stateAttributesMapping: sliderStateAttributesMapping,
  });
});

export interface ThumbMetadata {
  inputId: string | undefined;
  disabled: boolean;
  // The `index` prop, which names the thumb's value when set.
  valueIndex: number | undefined;
}

export interface SliderThumbState extends SliderRootState {}

export interface SliderThumbProps extends Omit<
  BaseUIComponentProps<'div', SliderThumbState>,
  'onBlur' | 'onFocus' | 'onKeyDown'
> {
  /**
   * Whether the thumb should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * A string value forwarded to the [`aria-valuetext`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-valuetext) attribute of the `input`.
   * Ignored when `getAriaValueText` is provided.
   */
  'aria-valuetext'?: React.AriaAttributes['aria-valuetext'] | undefined;
  /**
   * A function which returns a string value for the [`aria-label`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-label) attribute of the `input`.
   */
  getAriaLabel?: ((index: number) => string) | null | undefined;
  /**
   * A function which returns a string value for the [`aria-valuetext`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-valuetext) attribute of the `input`.
   * This is important for screen reader users.
   */
  getAriaValueText?:
    ((formattedValue: string, value: number, index: number) => string) | null | undefined;
  /**
   * The zero-based index of the thumb in the values sorted from lowest to highest.
   * This prop is required to support server-side rendering for range sliders
   * with multiple thumbs.
   * @example
   * ```tsx
   * <Slider.Root value={[10, 20]}>
   *   <Slider.Thumb index={0} />
   *   <Slider.Thumb index={1} />
   * </Slider.Root>
   * ```
   */
  index?: number | undefined;
  /**
   * A ref to access the nested input element.
   */
  inputRef?: React.Ref<HTMLInputElement> | undefined;
  /**
   * A blur handler forwarded to the `input`.
   */
  onBlur?: React.FocusEventHandler<HTMLInputElement> | undefined;
  /**
   * A focus handler forwarded to the `input`.
   */
  onFocus?: React.FocusEventHandler<HTMLInputElement> | undefined;
  /**
   * A keydown handler forwarded to the `input`.
   */
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement> | undefined;
  /**
   * Optional tab index attribute forwarded to the `input`.
   */
  tabIndex?: number | undefined;
}

export namespace SliderThumb {
  export type State = SliderThumbState;
  export type Props = SliderThumbProps;
}
