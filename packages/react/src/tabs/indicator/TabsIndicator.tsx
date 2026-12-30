'use client';
import * as React from 'react';
import { useForcedRerendering } from '@base-ui/utils/useForcedRerendering';
import { ownerWindow } from '@base-ui/utils/owner';
import { script as prehydrationScript } from '#prehydration/tabs/indicator';
import { PrehydrationScript } from '../../internals/PrehydrationScript';
import { useRenderElement } from '../../internals/useRenderElement';
import { getCssDimensions } from '../../utils/getCssDimensions';
import { getElementTransform } from '../../utils/getElementTransform';
import { getLayoutOffset } from '../../internals/composite/composite';
import type { BaseUIComponentProps } from '../../internals/types';
import type { TabsRoot, TabsRootState } from '../root/TabsRoot';
import { findTab, useTabsRootContext } from '../root/TabsRootContext';
import type { TabMap } from '../root/TabsRootContext';
import { tabsStateAttributesMapping } from '../root/stateAttributesMapping';
import { useTabsListContext } from '../list/TabsListContext';
import type { TabsTab } from '../tab/TabsTab';
import * as TabsIndicatorCssVars from './TabsIndicatorCssVars';

const stateAttributesMapping = {
  ...tabsStateAttributesMapping,
  activeTabPosition: () => null,
  activeTabSize: () => null,
};

// `offsetLeft`/`offsetTop` are rounded to whole pixels and the error can compound
// across the offset parent chain.
const MAX_LAYOUT_ROUNDING_ERROR = 2;

/**
 * A visual indicator that can be styled to match the position of the currently active tab.
 * Renders a `<span>` element.
 *
 * Documentation: [Base UI Tabs](https://base-ui.com/react/components/tabs)
 */
export const TabsIndicator = React.forwardRef(function TabsIndicator(
  componentProps: TabsIndicator.Props,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
) {
  const { renderBeforeHydration = false, ...elementProps } = componentProps;

  const { orientation, tabActivationDirection, tabMap, value } = useTabsRootContext();
  const { tabsListElement } = useTabsListContext();

  const rerender = useForcedRerendering();
  const observeTabsRef = React.useRef<((tabs: TabMap) => void) | null>(null);

  React.useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !tabsListElement) {
      return undefined;
    }

    const resizeObserver = new ResizeObserver(rerender);
    resizeObserver.observe(tabsListElement);

    // Re-observing unchanged tabs would deliver a fresh resize notification for each one.
    let previousTabs: TabMap | undefined;
    observeTabsRef.current = (tabs) => {
      previousTabs?.forEach((_, tab) => {
        if (!tabs.has(tab)) {
          resizeObserver.unobserve(tab as HTMLElement);
        }
      });
      tabs.forEach((_, tab) => {
        if (!previousTabs?.has(tab)) {
          resizeObserver.observe(tab as HTMLElement);
        }
      });
      previousTabs = tabs;
    };

    return () => {
      observeTabsRef.current = null;
      resizeObserver.disconnect();
    };
  }, [rerender, tabsListElement]);

  React.useEffect(() => {
    observeTabsRef.current?.(tabMap);
  }, [tabMap, tabsListElement]);

  let activeTabPosition: TabsTab.Position | null = null;
  let activeTabSize: TabsTab.Size | null = null;
  let style: React.CSSProperties | undefined;

  if (value != null && tabsListElement != null) {
    const activeTab = findTab(tabMap, value)?.[0];

    if (activeTab != null) {
      const { width, height } = getCssDimensions(activeTab);
      const { width: tabListWidth, height: tabListHeight } = getCssDimensions(tabsListElement);
      const tabRect = activeTab.getBoundingClientRect();
      const tabsListRect = tabsListElement.getBoundingClientRect();
      const scaleX = tabListWidth > 0 ? tabsListRect.width / tabListWidth : 1;
      const scaleY = tabListHeight > 0 ? tabsListRect.height / tabListHeight : 1;

      // Layout offsets are immune to transforms, but lose sub-pixel precision.
      let { left, top } = getLayoutOffset(activeTab, tabsListElement);

      const rectLeft =
        (tabRect.left - tabsListRect.left) / scaleX +
        tabsListElement.scrollLeft -
        tabsListElement.clientLeft;
      const rectTop =
        (tabRect.top - tabsListRect.top) / scaleY +
        tabsListElement.scrollTop -
        tabsListElement.clientTop;

      // The rect-based offset is sub-pixel-precise but is derived from projected viewport
      // geometry: a rotation, skew, flip, perspective, or 3D transform on the tab or any
      // ancestor warps it beyond what the scale division can undo. When it agrees with the
      // layout offset (up to layout rounding), no distortion is in effect and the more
      // precise value is safe to use. A tab list scaled to zero divides by zero just above,
      // and the resulting `NaN`/`Infinity` fails this same check, leaving the layout offset
      // in place — so a degenerate scale needs no guard of its own.
      //
      // The active tab's own translation moves the rect but not the layout offset, so
      // strip it from the comparison. This lets the indicator follow tab-local animations
      // (e.g. `transform: translateX(12px)` on the selected tab) — the indicator is a
      // sibling of the tab and does not inherit its transform.
      const tabTranslation = getActiveTabTranslation(activeTab);
      if (
        Math.abs(rectLeft - tabTranslation.x - left) <= MAX_LAYOUT_ROUNDING_ERROR &&
        Math.abs(rectTop - tabTranslation.y - top) <= MAX_LAYOUT_ROUNDING_ERROR
      ) {
        left = rectLeft;
        top = rectTop;
      }

      const right = tabsListElement.scrollWidth - left - width;
      const bottom = tabsListElement.scrollHeight - top - height;

      activeTabPosition = { left, right, top, bottom };
      activeTabSize = { width, height };
      style = {
        [TabsIndicatorCssVars.activeTabLeft]: `${left}px`,
        [TabsIndicatorCssVars.activeTabRight]: `${right}px`,
        [TabsIndicatorCssVars.activeTabTop]: `${top}px`,
        [TabsIndicatorCssVars.activeTabBottom]: `${bottom}px`,
        [TabsIndicatorCssVars.activeTabWidth]: `${width}px`,
        [TabsIndicatorCssVars.activeTabHeight]: `${height}px`,
      } as React.CSSProperties;
    }
  }

  const displayIndicator =
    activeTabSize != null && activeTabSize.width > 0 && activeTabSize.height > 0;

  const state: TabsIndicatorState = {
    orientation,
    activeTabPosition,
    activeTabSize,
    tabActivationDirection,
  };

  const element = useRenderElement('span', elementProps, {
    state,
    ref: forwardedRef,
    props: [
      {
        role: 'presentation',
        style,
        hidden: !displayIndicator, // do not display the indicator before the layout is settled
      },
      elementProps,
      {
        suppressHydrationWarning: true,
      },
    ],
    stateAttributesMapping,
  });

  if (value == null) {
    return null;
  }

  return (
    <React.Fragment>
      {element}
      {renderBeforeHydration && <PrehydrationScript script={prehydrationScript} />}
    </React.Fragment>
  );
});

export interface TabsIndicatorState extends TabsRootState {
  /**
   * The active tab position.
   */
  activeTabPosition: TabsTab.Position | null;
  /**
   * The active tab size.
   */
  activeTabSize: TabsTab.Size | null;
  /**
   * The component orientation.
   */
  orientation: TabsRoot.Orientation;
}

export interface TabsIndicatorProps extends BaseUIComponentProps<'span', TabsIndicatorState> {
  /**
   * Whether to render itself before React hydrates.
   * This minimizes the time that the indicator isn't visible after server-side rendering.
   * @default false
   */
  renderBeforeHydration?: boolean | undefined;
}

export namespace TabsIndicator {
  export type State = TabsIndicatorState;
  export type Props = TabsIndicatorProps;
}

// Returns the active tab's own 2D translation, in CSS pixels: the translation component of
// the computed `transform` matrix plus the `translate` longhand. CSS composes the two as
// `translate → rotate → scale → transform`, so adding them is only exact when no rotation or
// scale is in play. That is enough here: with either of those present the caller's agreement
// check rejects the rect-based offset regardless of the translation, and the tab's layout
// slot is used instead.
function getActiveTabTranslation(element: HTMLElement) {
  const computedStyle = ownerWindow(element).getComputedStyle(element);
  let { x, y } = getElementTransform(element, computedStyle);

  // The `translate` longhand is a separate property and is not reflected in the
  // computed `transform` matrix that `getElementTransform` reads. `getComputedStyle`
  // resolves absolute and font-relative lengths to pixels but keeps percentages, which
  // resolve against the tab's border box.
  const { translate } = computedStyle;
  if (translate && translate !== 'none') {
    const parts = translate.split(' ');
    x += resolveTranslateLength(parts[0], element.offsetWidth);
    y += resolveTranslateLength(parts[1], element.offsetHeight);
  }

  return { x, y };
}

// Resolves a single `translate` longhand component to pixels. Percentages resolve against
// the given border-box size; anything that isn't a plain number or percentage (e.g.
// `calc(...)`) is treated as no translation, so the indicator falls back to the tab's
// layout slot rather than guessing.
function resolveTranslateLength(value: string | undefined, referenceSize: number): number {
  if (!value) {
    return 0;
  }
  const numeric = parseFloat(value);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return value.endsWith('%') ? (numeric / 100) * referenceSize : numeric;
}
