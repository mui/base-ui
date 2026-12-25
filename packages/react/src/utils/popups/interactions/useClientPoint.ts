'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { contains, getTarget } from '@base-ui/utils/shadowDom';
import { rectToClientRect } from '@floating-ui/utils';
import { getWindow } from '@floating-ui/utils/dom';
import type { ElementProps, PopupInteractionContext, PopupInteractionStore } from '../types';
import { isMouseLikePointerType } from '../event';

function createVirtualElement(
  domElement: Element | null | undefined,
  {
    axis,
    storeContext,
    pointerType,
  }: {
    axis: 'x' | 'y' | 'both';
    storeContext: Pick<PopupInteractionContext, 'openEvent'>;
    pointerType: string | undefined;
  },
  { clientX: x, clientY: y }: Pick<MouseEvent, 'clientX' | 'clientY'>,
) {
  const trackX = axis !== 'y';
  const trackY = axis !== 'x';
  let offsetX = 0;
  let offsetY = 0;
  let firstRead = true;

  return {
    contextElement: domElement ?? undefined,
    getBoundingClientRect() {
      const rect = domElement?.getBoundingClientRect() ?? { x: 0, y: 0, width: 0, height: 0 };
      const followCursor =
        firstRead ||
        (['mouseenter', 'mousemove'].includes(storeContext.openEvent?.type || '') &&
          pointerType !== 'touch');

      if (firstRead) {
        // Keep the original offsets for later updates that follow the reference element.
        offsetX = trackX ? rect.x - x : 0;
        offsetY = trackY ? rect.y - y : 0;
        firstRead = false;
      }

      return rectToClientRect({
        x: followCursor && trackX ? x : rect.x - offsetX,
        y: followCursor && trackY ? y : rect.y - offsetY,
        width: trackX ? 0 : rect.width,
        height: trackY ? 0 : rect.height,
      });
    },
  };
}

function canTrackEvent(event: Event | undefined) {
  return !event || (event as MouseEvent).clientX != null;
}

export interface UseClientPointProps {
  /**
   * Whether the Hook is enabled, including all internal Effects and event
   * handlers.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * Whether to restrict the client point to an axis and use the reference
   * element (if it exists) as the other axis. This can be useful if the
   * floating element is also interactive.
   * @default 'both'
   */
  axis?: 'x' | 'y' | 'both' | undefined;
}

/**
 * Positions the floating element relative to a client point (in the viewport),
 * such as the mouse position. By default, it follows the mouse cursor.
 * @see https://floating-ui.com/docs/useClientPoint
 */
export function useClientPoint(
  store: PopupInteractionStore,
  props: UseClientPointProps = {},
): ElementProps {
  const { enabled = true, axis = 'both' } = props;

  const open = store.useState('open');
  const floating = store.useState('positionerElement');
  const domReference = store.useState('anchorElement');

  const storeContext = store.context;

  const pausedRef = React.useRef(false);
  const cleanupListenerRef = React.useRef<null | (() => void)>(null);

  const [pointerType, setPointerType] = React.useState<string | undefined>();
  const [reactive, setReactive] = React.useState([]);

  const setReference = useStableCallback(
    (event: MouseEvent | React.MouseEvent, referenceElement?: Element) => {
      // A focus-opened popup should stay anchored to its element when the pointer enters.
      if (pausedRef.current || !canTrackEvent(storeContext.openEvent)) {
        return;
      }

      store.set(
        'anchorOverride',
        createVirtualElement(
          referenceElement ?? domReference,
          {
            axis,
            storeContext,
            pointerType,
          },
          event,
        ),
      );
    },
  );

  const handleReferenceEnterOrMove = useStableCallback((event: React.MouseEvent<Element>) => {
    if (open && cleanupListenerRef.current) {
      return;
    }

    setReference(event, event.currentTarget);
    if (open) {
      // Restore the listener after the pointer returns from an interactive popup.
      setReactive([]);
    }
  });

  // If the pointer is a mouse-like pointer, we want to continue following the
  // mouse even if the floating element is transitioning out. On touch
  // devices, this is undesirable because the floating element will move to
  // the dismissal touch point.
  const openCheck = isMouseLikePointerType(pointerType) ? floating : open;

  React.useEffect(() => {
    if (enabled && !openCheck) {
      return undefined;
    }

    if (!enabled || !canTrackEvent(storeContext.openEvent)) {
      store.set('anchorOverride', domReference);
      return undefined;
    }

    function cleanupListener() {
      cleanupListenerRef.current?.();
      cleanupListenerRef.current = null;
    }

    function handleMouseMove(event: MouseEvent) {
      const target = getTarget(event) as Element | null;

      if (!contains(floating, target)) {
        setReference(event);
      } else {
        cleanupListener();
      }
    }

    cleanupListenerRef.current = addEventListener(
      getWindow(floating),
      'mousemove',
      handleMouseMove,
    );
    return cleanupListener;
  }, [openCheck, enabled, floating, storeContext, domReference, store, setReference, reactive]);

  // Clear virtual cursor references when the hook unmounts. Enabled flips are handled above.
  React.useEffect(
    () => () => {
      store.set('anchorOverride', null);
    },
    [store],
  );

  React.useEffect(() => {
    if (enabled && !floating) {
      pausedRef.current = false;
    } else if (!enabled && open) {
      pausedRef.current = true;
    }
  }, [enabled, floating, open]);

  return React.useMemo(() => {
    if (!enabled) {
      return {};
    }

    function handlePointerType(event: React.PointerEvent) {
      setPointerType(event.pointerType);
    }

    return {
      reference: {
        onPointerDown: handlePointerType,
        onPointerEnter: handlePointerType,
        onMouseMove: handleReferenceEnterOrMove,
        onMouseEnter: handleReferenceEnterOrMove,
      },
    };
  }, [enabled, handleReferenceEnterOrMove]);
}
