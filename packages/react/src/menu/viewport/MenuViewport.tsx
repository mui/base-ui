'use client';
import * as React from 'react';
import { inertValue } from '@base-ui/utils/inertValue';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useMenuRootContext } from '../root/MenuRootContext';
import { useMenuPositionerContext } from '../positioner/MenuPositionerContext';
import {
  DRILLDOWN_CONTENTS_STYLE,
  DRILLDOWN_HIDDEN_STYLE,
  useMenuDrilldownContext,
} from '../drilldown/MenuDrilldownContext';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import {
  popupViewportStateMapping,
  usePopupViewport,
} from '../../utils/popups/viewport/usePopupViewport';

/**
 * A viewport for displaying content transitions.
 * This component is required if one popup can be opened by multiple triggers and switching between
 * them is animated, or to animate transitions between inline drilldown submenus.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Menu](https://base-ui.com/react/components/menu)
 */
export const MenuViewport = React.forwardRef(function MenuViewport(
  componentProps: MenuViewport.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, children, ...elementProps } = componentProps;

  const { store } = useMenuRootContext();
  const { side } = useMenuPositionerContext();
  const direction = useDirection();
  const drilldown = useMenuDrilldownContext(true);

  const instantType = store.useState('instantType');

  const setViewportOwnsHost = drilldown?.setViewportOwnsHost;
  useIsoLayoutEffect(() => {
    if (!setViewportOwnsHost) {
      return undefined;
    }
    setViewportOwnsHost(true);
    return () => {
      setViewportOwnsHost(false);
    };
  }, [setViewportOwnsHost]);

  const hasDrilldown = drilldown?.hasDrilldownSubmenus ?? false;
  const activeDepth = drilldown?.activeDepth ?? 0;
  const topEntry =
    drilldown && drilldown.stack.length > 0
      ? drilldown.stack[drilldown.stack.length - 1]
      : undefined;

  let transitionKey: string | undefined;
  let transitionDirection: string | undefined;
  let viewportChildren: React.ReactNode = children;

  if (hasDrilldown && drilldown) {
    transitionKey = topEntry ? topEntry.id : 'root';
    if (drilldown.lastDirection === 'forward') {
      transitionDirection = direction === 'rtl' ? 'left' : 'right';
    } else if (drilldown.lastDirection === 'backward') {
      transitionDirection = direction === 'rtl' ? 'right' : 'left';
    }

    viewportChildren = (
      <React.Fragment>
        <div
          style={activeDepth > 0 ? DRILLDOWN_HIDDEN_STYLE : DRILLDOWN_CONTENTS_STYLE}
          inert={inertValue(activeDepth > 0)}
        >
          {children}
        </div>
        <div ref={drilldown.setHostElement} style={DRILLDOWN_CONTENTS_STYLE} />
      </React.Fragment>
    );
  }

  const { children: childrenToRender, state: viewportState } = usePopupViewport({
    store,
    side,
    transitionKey,
    transitionDirection,
    children: viewportChildren,
  });

  const state: MenuViewportState = { ...viewportState, instant: instantType };

  return useRenderElement('div', componentProps, {
    state,
    ref: forwardedRef,
    props: [elementProps, { children: childrenToRender }],
    stateAttributesMapping: popupViewportStateMapping,
  });
});

export interface MenuViewportState {
  /**
   * The activation direction of the transitioned content.
   */
  activationDirection: string | undefined;
  /**
   * Whether the viewport is currently transitioning between contents.
   */
  transitioning: boolean;
  /**
   * Present if animations should be instant.
   */
  instant: 'dismiss' | 'click' | 'group' | 'trigger-change' | undefined;
}

export interface MenuViewportProps extends BaseUIComponentProps<'div', MenuViewportState> {
  /**
   * The content to render inside the transition container.
   */
  children?: React.ReactNode;
}

export namespace MenuViewport {
  export type Props = MenuViewportProps;
  export type State = MenuViewportState;
}
