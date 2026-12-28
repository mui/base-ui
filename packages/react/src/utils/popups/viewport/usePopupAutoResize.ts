'use client';
import * as React from 'react';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import type { Dimensions } from '../positioning/types';
import { useAnimationsFinished } from '../../../internals/useAnimationsFinished';
import { getCssDimensions } from '../../getCssDimensions';
import type { Side } from '../../../internals/useAnchorPositioning';
import * as CommonPopupCssVars from './CommonPopupCssVars';
import * as CommonPositionerCssVars from '../positioning/CommonPositionerCssVars';

/**
 * Allows the element to automatically resize based on its content while supporting animations.
 */
export function usePopupAutoResize(parameters: UsePopupAutoResizeParameters) {
  const {
    popupElement,
    positionerElement,
    content,
    mounted,
    onMeasureLayout,
    onMeasureLayoutComplete,
    side,
    direction,
  } = parameters;

  const runOnceAnimationsFinish = useAnimationsFinished(popupElement, true);

  const animationFrame = useAnimationFrame();

  const committedDimensionsRef = React.useRef<Dimensions | null>(null);

  const anchoringStyles = React.useMemo(
    () => getPopupAnchoringStyles(side, direction),
    [side, direction],
  );

  useIsoLayoutEffect(() => {
    // Reset the state when the popup is closed.
    if (!mounted) {
      committedDimensionsRef.current = null;
      return undefined;
    }

    if (!popupElement || !positionerElement) {
      return undefined;
    }

    const restoreAnchoringStyles = applyElementStyles(
      popupElement,
      anchoringStyles as Record<string, string>,
    );

    // Measure the rendered size to enable transitions:
    setPopupCssSize(popupElement, 'auto');

    const restorePopupStyles = applyElementStyles(popupElement, {
      position: 'static',
      transform: 'none',
      scale: '1',
    });
    const restorePositionerStyles = applyElementStyles(positionerElement, {
      [CommonPositionerCssVars.availableWidth]: 'max-content',
      [CommonPositionerCssVars.availableHeight]: 'max-content',
    });

    onMeasureLayout();

    setPositionerCssSize(positionerElement, 'max-content');

    // `null` on the first measurement of each open.
    const previousDimensions = committedDimensionsRef.current;
    const newDimensions = getCssDimensions(popupElement);

    // Commit immediately so future content changes have a stable previous size.
    committedDimensionsRef.current = newDimensions;

    if (previousDimensions) {
      setPopupCssSize(popupElement, previousDimensions);
    }

    restorePopupStyles();
    restorePositionerStyles();
    onMeasureLayoutComplete(previousDimensions);

    setPositionerCssSize(positionerElement, newDimensions);

    if (!previousDimensions) {
      return restoreAnchoringStyles;
    }

    const abortController = new AbortController();

    animationFrame.request(() => {
      setPopupCssSize(popupElement, newDimensions);

      runOnceAnimationsFinish(() => {
        setPopupCssSize(popupElement, 'auto');
      }, abortController.signal);
    });

    return () => {
      abortController.abort();
      animationFrame.cancel();
      restoreAnchoringStyles();
    };
  }, [
    content,
    popupElement,
    positionerElement,
    runOnceAnimationsFinish,
    animationFrame,
    mounted,
    onMeasureLayout,
    onMeasureLayoutComplete,
    anchoringStyles,
  ]);
}

interface UsePopupAutoResizeParameters {
  /**
   * Element to resize.
   */
  popupElement: HTMLElement | null;
  /*
   * Positioner element (parent of the popup)
   */
  positionerElement: HTMLElement | null;
  /**
   * Whether the popup is mounted.
   */
  mounted: boolean;
  /*
   * Content that may change and trigger a resize.
   * This doesn't have to be the actual content of the popup, but a value that triggers a resize.
   */
  content: unknown;
  /**
   * Callback fired immediately before measuring the dimensions of the new content. Must be stable.
   */
  onMeasureLayout: () => void;
  /**
   * Callback fired after the new dimensions have been measured. Must be stable.
   *
   * @param previousDimensions Dimensions before the change, or `null` if this is the first measurement.
   */
  onMeasureLayoutComplete: (previousDimensions: Dimensions | null) => void;

  side: Side;
  direction: 'ltr' | 'rtl';
}

function getPopupAnchoringStyles(side: Side, direction: 'ltr' | 'rtl'): React.CSSProperties {
  // Ensure popup size transitions correctly when anchored to `bottom` (side=top) or `right` (side=left).
  const isPhysicalTop = side === 'top';
  const isPhysicalLeft =
    side === 'left' || side === (direction === 'rtl' ? 'inline-end' : 'inline-start');

  if (!isPhysicalTop && !isPhysicalLeft) {
    return EMPTY_OBJECT;
  }

  return {
    position: 'absolute',
    [isPhysicalTop ? 'bottom' : 'top']: '0',
    [isPhysicalLeft ? 'right' : 'left']: '0',
  };
}

function applyElementStyles({ style }: HTMLElement, styles: Record<string, string>) {
  const originalValues = Object.keys(styles).map((property) => {
    const originalValue = style.getPropertyValue(property);
    style.setProperty(property, styles[property]);
    return [property, originalValue];
  });

  return () => {
    originalValues.forEach(([property, value]) => style.setProperty(property, value));
  };
}

function setPopupCssSize(popupElement: HTMLElement, size: Dimensions | 'auto') {
  setCssSize(popupElement, size, CommonPopupCssVars.popupWidth, CommonPopupCssVars.popupHeight);
}

function setPositionerCssSize(positionerElement: HTMLElement, size: Dimensions | 'max-content') {
  setCssSize(
    positionerElement,
    size,
    CommonPositionerCssVars.positionerWidth,
    CommonPositionerCssVars.positionerHeight,
  );
}

function setCssSize(
  element: HTMLElement,
  size: Dimensions | string,
  widthVar: string,
  heightVar: string,
) {
  const isKeyword = typeof size === 'string';
  element.style.setProperty(widthVar, isKeyword ? size : `${size.width}px`);
  element.style.setProperty(heightVar, isKeyword ? size : `${size.height}px`);
}
