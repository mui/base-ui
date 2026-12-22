'use client';
import * as React from 'react';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { closest, getTarget } from '@base-ui/utils/shadowDom';
import { getHoverIntent } from '../../utils/popups/interactions/hoverIntent';
import { useDismiss } from '../../utils/popups/interactions/useDismiss';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import { CompositeRoot } from '../../internals/composite/root/CompositeRoot';
import { useNavigationMenuRootContext } from '../root/NavigationMenuRootContext';
import { NAVIGATION_MENU_TRIGGER_IDENTIFIER } from '../utils/constants';
import { NavigationMenuDismissContext } from './NavigationMenuDismissContext';
import { getEmptyRootStore } from '../../utils/popups/floating-root/getEmptyRootStore';
import { useRenderElement } from '../../internals/useRenderElement';

/**
 * Contains a list of navigation menu items.
 * Renders a `<ul>` element.
 *
 * Documentation: [Base UI Navigation Menu](https://base-ui.com/react/components/navigation-menu)
 */
export const NavigationMenuList = React.forwardRef(function NavigationMenuList(
  componentProps: NavigationMenuList.Props,
  forwardedRef: React.ForwardedRef<HTMLUListElement>,
) {
  const { render, className, style, ...elementProps } = componentProps;

  const { orientation, open, floatingRootStore, positionerElement, value, nested } =
    useNavigationMenuRootContext();

  const fallbackStore = React.useMemo(() => getEmptyRootStore(), []);
  const store = floatingRootStore || fallbackStore;
  const interactionsEnabled = positionerElement != null || value == null;

  useIsoLayoutEffect(() => {
    if (!floatingRootStore) {
      return undefined;
    }
    const hoverIntent = getHoverIntent(floatingRootStore);
    hoverIntent.setOwnsPopup(true);
    return () => hoverIntent.setOwnsPopup(false);
  }, [floatingRootStore]);

  const dismiss = useDismiss(store, {
    enabled: interactionsEnabled,
    outsidePressEvent: 'intentional',
    outsidePress(event) {
      const target = getTarget(event) as HTMLElement | null;
      return closest(target, `[${NAVIGATION_MENU_TRIGGER_IDENTIFIER}]`) === null;
    },
  });

  const dismissProps = floatingRootStore ? dismiss : undefined;

  const state: NavigationMenuListState = { open };

  // `stopEventPropagation` won't stop the propagation if the end of the list is reached,
  // but we want to block it in this case.
  // When nested, skip this handler so arrow keys can reach the parent CompositeRoot.
  const defaultProps: HTMLProps = nested
    ? EMPTY_OBJECT
    : {
        onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
          if (
            (orientation === 'horizontal' &&
              (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) ||
            (orientation === 'vertical' && (event.key === 'ArrowUp' || event.key === 'ArrowDown'))
          ) {
            event.stopPropagation();
          }
        },
      };

  const props = [dismissProps?.floating || EMPTY_OBJECT, defaultProps, elementProps];

  // When nested, skip the CompositeRoot wrapper so that triggers can participate
  // in the parent Content's composite navigation context. The key propagation
  // guard is already omitted through `defaultProps` above.
  const element = useRenderElement('ul', componentProps, {
    state,
    ref: forwardedRef,
    props,
    enabled: nested,
  });

  return (
    <NavigationMenuDismissContext.Provider value={dismissProps}>
      {nested ? (
        element
      ) : (
        <CompositeRoot
          render={render}
          className={className}
          style={style}
          state={state}
          refs={[forwardedRef]}
          props={props}
          loopFocus={false}
          orientation={orientation}
          tag="ul"
        />
      )}
    </NavigationMenuDismissContext.Provider>
  );
});

export interface NavigationMenuListState {
  /**
   * If `true`, the popup is open.
   */
  open: boolean;
}

export interface NavigationMenuListProps extends BaseUIComponentProps<
  'ul',
  NavigationMenuListState
> {}

export namespace NavigationMenuList {
  export type State = NavigationMenuListState;
  export type Props = NavigationMenuListProps;
}
