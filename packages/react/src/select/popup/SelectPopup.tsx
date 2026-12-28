'use client';
import * as React from 'react';
import {
  getComputedStyle,
  getNearestOverflowAncestor,
  getParentNode,
  isElement,
} from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { platform } from '@base-ui/utils/platform';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { clamp } from '@base-ui/utils/clamp';
import { platform as floatingPlatform } from '@floating-ui/dom';
import { FloatingFocusManager } from '../../utils/popups/focus/FloatingFocusManager';
import { usePopupOpenComplete } from '../../utils/popups/popupStoreUtils';
import type { FloatingFocusManagerProps } from '../../utils/popups/focus/FloatingFocusManager';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import { useSelectRootContext } from '../root/SelectRootContext';
import { popupTransitionStateMapping } from '../../utils/popups/popupStateMapping';
import type { Side, Align } from '../../internals/useAnchorPositioning';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { useSelectPositionerContext } from '../positioner/SelectPositionerContext';
import { styleDisableScrollbar } from '../../utils/styles';
import { useRenderElement } from '../../internals/useRenderElement';
import { clearStyles, getMaxScrollTop, LIST_FUNCTIONAL_STYLES } from './utils';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { useToolbarRootContext } from '../../toolbar/root/ToolbarRootContext';
import { COMPOSITE_KEYS } from '../../internals/composite/composite';
import { getDisabledMountTransitionStyles } from '../../internals/getDisabledMountTransitionStyles';
import { SCROLL_EDGE_TOLERANCE_PX } from '../../utils/scrollEdges';
import { useCSPContext } from '../../internals/csp-context/CSPContext';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import * as SelectPositionerCssVars from '../positioner/SelectPositionerCssVars';
import { useSelectFilterImpl } from '../filter-root/SelectFilterContext';

const TRANSFORM_STYLE_RESETS = [
  ['transform', 'none'],
  ['scale', '1'],
  ['translate', '0 0'],
] as const;

interface SelectPopupPlainProps extends SelectPopupProps {
  /** A filter root's own initial focus target; the plain default focuses the highlighted item. */
  initialFocus?: FloatingFocusManagerProps['initialFocus'] | undefined;
}

export const SelectPopupPlain = React.forwardRef(function SelectPopup(
  componentProps: SelectPopupPlainProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { finalFocus, initialFocus, ...elementProps } = componentProps;

  const store = useSelectRootContext();
  const multiple = store.useState('multiple');
  const readOnly = store.useField('readOnly');
  const highlightItemOnHover = store.useField('highlightItemOnHover');
  const { side, align, alignItemWithTriggerActive, isPositioned, setAlignment } =
    useSelectPositionerContext();
  const insideToolbar = useToolbarRootContext(true) != null;
  const direction = useDirection();

  const { nonce, disableStyleElements } = useCSPContext();

  const id = store.useField('id');
  const open = store.useState('open');
  const openMethod = store.useField('openMethod');
  const instantType = store.useField('instantType');
  const mounted = store.useState('mounted');
  const popupProps = store.useField('popupProps');
  const transitionStatus = store.useState('transitionStatus');
  const triggerElement = store.useField('triggerElement');
  const positionerElement = store.useState('positionerElement');
  const listElement = store.useField('listElement');
  const reachedMaxHeightRef = React.useRef(false);
  const initialPlacedRef = React.useRef(false);
  // The positioner's inline styles before alignment overwrote them, while it is aligned.
  const originalPositionerStylesRef = React.useRef<React.CSSProperties | null>(null);

  const scrollArrowFrame = useAnimationFrame();

  const handleScroll = useStableCallback((scroller: HTMLDivElement) => {
    const popupElement = store.context.popupRef.current;
    if (!positionerElement || !popupElement || !initialPlacedRef.current) {
      return;
    }

    const { style: inlineStyle } = positionerElement;
    const isTopPositioned = inlineStyle.top === '0px';

    if (
      alignItemWithTriggerActive &&
      !reachedMaxHeightRef.current &&
      (isTopPositioned || inlineStyle.bottom === '0px')
    ) {
      const scale = getPositionerScale(positionerElement);
      const currentHeight = positionerElement.getBoundingClientRect().height / scale.y;
      const positionerStyles = getComputedStyle(positionerElement);
      const maxHeight = Math.min(
        getViewportSize(positionerElement).height -
          parseFloat(positionerStyles.marginTop) -
          parseFloat(positionerStyles.marginBottom),
        getMaxPopupHeight(getComputedStyle(popupElement)),
      );

      const { scrollTop } = scroller;
      const maxScrollTop = getMaxScrollTop(scroller);
      const distanceToEdge = isTopPositioned ? maxScrollTop - scrollTop : scrollTop;
      let nextHeight: number;

      if (distanceToEdge <= SCROLL_EDGE_TOLERANCE_PX) {
        nextHeight = currentHeight + clamp(distanceToEdge, 0, maxHeight - currentHeight);
        if (nextHeight > currentHeight) {
          // Consume the remaining scroll in height.
          inlineStyle.height = `${nextHeight}px`;
        }
        scroller.scrollTop = isTopPositioned ? maxScrollTop : 0;
      } else {
        nextHeight = Math.min(currentHeight + distanceToEdge, maxHeight);

        // `Infinity` requests a scroll to the recomputed maximum offset.
        let nextScrollTop: number | null = null;
        if (maxHeight - nextHeight > SCROLL_EDGE_TOLERANCE_PX) {
          nextScrollTop = isTopPositioned ? Infinity : 0;
        } else if (!isTopPositioned && scrollTop < maxScrollTop) {
          nextScrollTop = scrollTop - (maxHeight - currentHeight);
        }

        nextHeight = Math.ceil(nextHeight);
        if (nextHeight !== 0) {
          inlineStyle.height = `${nextHeight}px`;
        }

        if (nextScrollTop != null) {
          // Recompute bounds after resizing (clientHeight likely changed).
          const target = clamp(nextScrollTop, 0, getMaxScrollTop(scroller));

          // Avoid adjustments that re-trigger scroll events forever.
          if (Math.abs(scroller.scrollTop - target) > SCROLL_EDGE_TOLERANCE_PX) {
            scroller.scrollTop = target;
          }
        }
      }

      if (nextHeight >= maxHeight - SCROLL_EDGE_TOLERANCE_PX) {
        reachedMaxHeightRef.current = true;
      }
    }

    store.syncScrollArrows(scroller);
  });

  // A suspended replacement must leave the visible popup's scroll handler in place.
  React.useImperativeHandle(store.context.scrollHandlerRef, () => handleScroll, [handleScroll]);

  usePopupOpenComplete(store, open);

  const state: SelectPopupState = {
    open,
    transitionStatus,
    side,
    align,
    instant: instantType,
  };

  useIsoLayoutEffect(() => {
    if (!open && !alignItemWithTriggerActive) {
      initialPlacedRef.current = false;
      reachedMaxHeightRef.current = false;
      restorePositionerStyles(positionerElement, originalPositionerStylesRef);
    }

    const popupElement = store.context.popupRef.current;

    // Wait for Floating UI's first positioning pass before reading DOM geometry.
    // We replace the final coordinates for aligned selects, but still need middleware
    // like `size()` to set CSS variables such as `--anchor-width`.
    if (
      !open ||
      !triggerElement ||
      !positionerElement ||
      !popupElement ||
      (alignItemWithTriggerActive && !isPositioned) ||
      store.state.transitionStatus === 'ending'
    ) {
      return;
    }

    initialPlacedRef.current = true;
    popupElement.style.removeProperty(SelectPositionerCssVars.transformOrigin);

    if (!alignItemWithTriggerActive) {
      // The wrapper supplies the scroller: the list owns scrolling once it has mounted, and
      // this effect re-runs (cancelling the stale frame) when that happens.
      scrollArrowFrame.request(() => store.syncScrollArrows(listElement || popupElement));
      return;
    }

    const restorePopup = unsetTransformStyles(popupElement);
    let restorePositioner: (() => void) | undefined;

    try {
      const { selectedIndex } = store.state;
      const itemTextRefs = store.context.itemTextRefsRef.current;
      let textElement = selectedIndex === null ? null : itemTextRefs[selectedIndex]?.current;

      // Without a selected value, the trigger's placeholder lines up with the first item.
      if (!textElement && !store.select('hasSelectedValue')) {
        textElement = itemTextRefs[0]?.current;
      }

      const valueElement = store.context.valueRef.current;

      const win = ownerWindow(positionerElement);
      const positionerStyles = win.getComputedStyle(positionerElement);
      const popupStyles = win.getComputedStyle(popupElement);

      // Static transforms affect the selected text's offset. Opening animations and
      // the positioner's own transform must be excluded from its layout measurements.
      let staticTextRect: DOMRect | undefined;
      if (TRANSFORM_STYLE_RESETS.some(([property]) => positionerStyles[property] !== 'none')) {
        if (valueElement && !hasTransformAnimation(positionerElement)) {
          staticTextRect = textElement?.getBoundingClientRect();
        }
        restorePositioner = unsetTransformStyles(positionerElement);
      }

      const scale = getPositionerScale(positionerElement);
      const triggerRect = triggerElement.getBoundingClientRect();
      const positionerRect = positionerElement.getBoundingClientRect();
      const positionerHeight = positionerRect.height / scale.y;
      const scroller = listElement || popupElement;
      const scrollHeight = scroller.scrollHeight;

      const borderBottom = parseFloat(popupStyles.borderBottomWidth);
      // The `|| N` fallbacks cover an unset/`auto` value (parses to `NaN`). Note a literal `0`
      // also resolves to the fallback, so an explicit `margin: 0` or `min-height: 0` still takes
      // the default below.
      const marginTop = parseFloat(positionerStyles.marginTop) || 10;
      const marginBottom = parseFloat(positionerStyles.marginBottom) || 10;
      const minHeight = parseFloat(positionerStyles.minHeight) || 100;
      const maxPopupHeight = getMaxPopupHeight(popupStyles);

      const horizontalPadding = 5;
      const triggerCollisionThreshold = 20;

      const viewport = getViewportSize(positionerElement);
      const viewportHeight = viewport.height - marginTop - marginBottom;

      // Compute the alignment in viewport coordinates, then convert the result to CSS pixels.
      let alignedLeft =
        direction === 'rtl' ? triggerRect.right - positionerRect.width : triggerRect.left;
      let alignedTop = triggerRect.top;
      let textOffset: number | undefined;
      if (textElement && valueElement) {
        const valueRect = valueElement.getBoundingClientRect();
        const textRect = staticTextRect ?? textElement.getBoundingClientRect();
        const edge = direction === 'rtl' ? 'right' : 'left';
        alignedLeft = positionerRect.left + (valueRect[edge] - textRect[edge]);
        textOffset = centerY(textRect) - positionerRect.top;
        alignedTop = centerY(valueRect) - textOffset;
      }

      const idealHeight = viewport.height - marginTop - alignedTop / scale.y + borderBottom;
      let height = Math.min(viewportHeight, idealHeight);
      const scrollTop = idealHeight - height;

      const { style: inlineStyle } = positionerElement;
      originalPositionerStylesRef.current ??= {
        // Fallback positioning translates from the viewport origin.
        top: inlineStyle.top || '0',
        left: inlineStyle.left || '0',
        bottom: inlineStyle.bottom,
        height: inlineStyle.height,
        maxHeight: inlineStyle.maxHeight,
        marginTop: inlineStyle.marginTop,
        marginBottom: inlineStyle.marginBottom,
      };

      inlineStyle.left = `${clamp(
        alignedLeft / scale.x,
        horizontalPadding,
        viewport.width - horizontalPadding - positionerRect.width / scale.x,
      )}px`;
      inlineStyle.height = `${height}px`;
      // `none` (not the invalid `auto`) so the explicit height governs in align mode and isn't
      // clamped by a `max-height` from user CSS.
      inlineStyle.maxHeight = 'none';
      inlineStyle.marginTop = `${marginTop}px`;
      inlineStyle.marginBottom = `${marginBottom}px`;
      popupElement.style.height = '100%';

      const maxScrollTop = getMaxScrollTop(scroller);
      const isTopPositioned = scrollTop >= maxScrollTop - SCROLL_EDGE_TOLERANCE_PX;

      if (isTopPositioned) {
        height = Math.min(viewportHeight, positionerHeight) - (scrollTop - maxScrollTop);
      }

      // When the trigger is too close to the top or bottom of the viewport, or the minHeight is
      // reached, we fallback to aligning the popup to the trigger as the UX is poor otherwise.
      const fallbackToAlignPopupToTrigger =
        triggerRect.top / scale.y < triggerCollisionThreshold ||
        triggerRect.bottom / scale.y > viewportHeight - triggerCollisionThreshold ||
        Math.ceil(height) + SCROLL_EDGE_TOLERANCE_PX < Math.min(scrollHeight, minHeight);

      // Safari doesn't position the popup correctly when pinch-zoomed.
      const isPinchZoomed = (win.visualViewport?.scale ?? 1) !== 1 && platform.engine.webkit;

      if (fallbackToAlignPopupToTrigger || isPinchZoomed) {
        restorePositionerStyles(positionerElement, originalPositionerStylesRef);
        setAlignment({
          alignItemWithTrigger: false,
          fallbackBoundary: isPinchZoomed
            ? undefined
            : getFallbackBoundary(positionerElement, triggerElement, viewport.zoom),
        });
        return;
      }

      // Only pin one edge. The scroll handler uses it to decide which way to grow.
      if (isTopPositioned) {
        const topOffset = Math.max(0, viewportHeight - idealHeight);
        inlineStyle.bottom = '';
        inlineStyle.top = positionerHeight >= viewportHeight ? '0' : `${topOffset}px`;
        inlineStyle.height = `${height}px`;
        scroller.scrollTop = getMaxScrollTop(scroller);
      } else {
        inlineStyle.top = '';
        inlineStyle.bottom = '0';
        scroller.scrollTop = scrollTop;
      }

      if (textOffset !== undefined) {
        const clampedY =
          positionerRect.height > 0
            ? clamp((textOffset / positionerRect.height) * 100, 0, 100)
            : 50;
        popupElement.style.setProperty(SelectPositionerCssVars.transformOrigin, `50% ${clampedY}%`);
      }

      if (Math.max(minHeight, height) === viewportHeight || height >= maxPopupHeight) {
        reachedMaxHeightRef.current = true;
      }

      store.syncScrollArrows(scroller);

      if (
        highlightItemOnHover &&
        store.state.selectedIndex === null &&
        store.state.activeIndex === null &&
        store.context.listRef.current[0] != null
      ) {
        store.set('activeIndex', 0);
      }
    } finally {
      restorePositioner?.();
      restorePopup();
    }
  }, [
    store,
    open,
    positionerElement,
    triggerElement,
    alignItemWithTriggerActive,
    setAlignment,
    scrollArrowFrame,
    listElement,
    highlightItemOnHover,
    direction,
    isPositioned,
  ]);

  React.useEffect(() => {
    if (!alignItemWithTriggerActive || !positionerElement || !open) {
      return undefined;
    }

    const win = ownerWindow(positionerElement);

    function handleResize(event: UIEvent) {
      store.setOpen(false, createChangeEventDetails(REASONS.windowResize, event));
    }

    return addEventListener(win, 'resize', handleResize);
  }, [store, alignItemWithTriggerActive, positionerElement, open]);

  const defaultProps: HTMLProps = {
    ...(listElement
      ? {
          role: 'presentation',
        }
      : {
          role: 'listbox',
          'aria-multiselectable': multiple || undefined,
          'aria-readonly': readOnly || undefined,
          id: `${id}-list`,
        }),
    onKeyDown(event) {
      if (insideToolbar && COMPOSITE_KEYS.has(event.key)) {
        event.stopPropagation();
      }
    },
    onScroll(event) {
      if (listElement) {
        return;
      }
      handleScroll(event.currentTarget);
    },
    ...(alignItemWithTriggerActive && {
      style: listElement ? { height: '100%' } : LIST_FUNCTIONAL_STYLES,
    }),
    className:
      !listElement && alignItemWithTriggerActive ? styleDisableScrollbar.className : undefined,
  };

  const element = useRenderElement('div', elementProps, {
    ref: [forwardedRef, store.context.popupRef, store.useStateSetter('popupElement')],
    state,
    stateAttributesMapping: popupTransitionStateMapping,
    props: [
      popupProps,
      defaultProps,
      getDisabledMountTransitionStyles(transitionStatus),
      elementProps,
    ],
  });

  return (
    <React.Fragment>
      {!disableStyleElements && styleDisableScrollbar.getElement(nonce)}
      <FloatingFocusManager
        store={store}
        modal={false}
        disabled={!mounted}
        openInteractionType={openMethod}
        initialFocus={initialFocus}
        returnFocus={finalFocus}
        restoreFocus
        previousFocusableElement={triggerElement}
      >
        {element}
      </FloatingFocusManager>
    </React.Fragment>
  );
});

/**
 * A container for the select list.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Select](https://base-ui.com/react/components/select)
 */
export const SelectPopup = React.forwardRef(function SelectPopup(
  props: SelectPopup.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const Popup = useSelectFilterImpl()?.Popup ?? SelectPopupPlain;
  return <Popup {...props} ref={forwardedRef} />;
});

export interface SelectPopupProps extends BaseUIComponentProps<'div', SelectPopupState> {
  children?: React.ReactNode;
  /**
   * Determines the element to focus when the select popup is closed.
   *
   * - `false`: Do not move focus.
   * - `true`: Move focus based on the default behavior (trigger or previously focused element).
   * - `RefObject`: Move focus to the ref element.
   * - `function`: Called with the interaction type (`mouse`, `touch`, `pen`, or `keyboard`).
   *   Return an element to focus, `true` to use the default behavior, or `false`/`undefined` to do nothing.
   *
   * If an outside press closes the popup and moves focus to another control or popup, focus stays there.
   */
  finalFocus?:
    | boolean
    | React.RefObject<HTMLElement | null>
    | ((closeType: InteractionType) => boolean | HTMLElement | null | void)
    | undefined;
}

export interface SelectPopupState {
  /**
   * The side of the anchor the component is placed on.
   */
  side: Side | 'none';
  /**
   * The alignment of the component relative to the anchor.
   */
  align: Align;
  /**
   * Whether the component is open.
   */
  open: boolean;
  /**
   * The transition status of the component.
   */
  transitionStatus: TransitionStatus;
  /**
   * Whether transitions should be skipped.
   */
  instant: 'click' | 'dismiss' | undefined;
}

export namespace SelectPopup {
  export type Props = SelectPopupProps;
  export type State = SelectPopupState;
}

function getMaxPopupHeight(popupStyles: CSSStyleDeclaration) {
  const maxHeightStyle = popupStyles.maxHeight;
  return maxHeightStyle.endsWith('px') ? parseFloat(maxHeightStyle) || Infinity : Infinity;
}

function restorePositionerStyles(
  positionerElement: HTMLElement | null,
  originalStylesRef: React.RefObject<React.CSSProperties | null>,
) {
  clearStyles(positionerElement, originalStylesRef.current);
  originalStylesRef.current = null;
}

function getViewportSize(element: HTMLElement) {
  const { documentElement } = ownerDocument(element);
  // Transforms affect element rects but leave the layout viewport unchanged. In browsers
  // without currentCSSZoom, accumulate only the CSS zoom factors along the element's ancestry.
  let zoom = element.currentCSSZoom;
  if (!zoom) {
    zoom = 1;
    let node: Node = element;
    while (isElement(node)) {
      zoom *= parseFloat(getComputedStyle(node).zoom) || 1;
      const parent = getParentNode(node);
      if (parent === node) {
        break;
      }
      node = parent;
    }
  }

  return {
    zoom,
    width: documentElement.clientWidth / zoom,
    height: documentElement.clientHeight / zoom,
  };
}

// Older WebKit excludes CSS zoom from client rects. Only constrain anchored placement
// when both elements share that coordinate system and the viewport is the clipping ancestor.
function getFallbackBoundary(positioner: HTMLElement, trigger: HTMLElement, zoom: number) {
  if (
    !platform.engine.webkit ||
    positioner.currentCSSZoom ||
    zoom <= 1 ||
    getViewportSize(trigger).zoom !== zoom ||
    getNearestOverflowAncestor(positioner) !== ownerDocument(positioner).body
  ) {
    return undefined;
  }

  // Anchored placement stays open across resizes, which can also change the CSS zoom.
  return {
    x: 0,
    y: 0,
    get width() {
      return getViewportSize(positioner).width;
    },
    get height() {
      return getViewportSize(positioner).height;
    },
  };
}

function getPositionerScale(positioner: HTMLElement) {
  // The platform API is async-capable, but the DOM platform returns a plain scale object.
  return floatingPlatform.getScale(positioner) as { x: number; y: number };
}

function centerY(rect: DOMRect) {
  return rect.top + rect.height / 2;
}

function hasTransformAnimation(element: HTMLElement) {
  const win = ownerWindow(element);
  return element
    .getAnimations?.()
    .some(
      ({ effect }) =>
        effect instanceof win.KeyframeEffect &&
        effect
          .getKeyframes()
          .some((frame) => TRANSFORM_STYLE_RESETS.some(([property]) => property in frame)),
    );
}

function unsetTransformStyles(element: HTMLElement) {
  const { style } = element;
  const originalStyles = TRANSFORM_STYLE_RESETS.map(([property, reset]) => {
    const value = style.getPropertyValue(property);
    const priority = style.getPropertyPriority(property);
    style.setProperty(property, reset, 'important');
    return [property, value, priority] as const;
  });

  return () => {
    for (const [property, value, priority] of originalStyles) {
      style.setProperty(property, value, priority);
    }
  };
}
