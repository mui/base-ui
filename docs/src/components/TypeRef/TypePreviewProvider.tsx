'use client';

import * as React from 'react';
import { Popover } from '@base-ui/react/popover';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { Popup } from '../Popup';
import {
  PreviewedTypeSlugsContext,
  RegisterTypeDeclarationsContext,
  TypeDeclarationsContext,
  toIdentifier,
} from './TypePreviewContext';
import type { TypeDeclaration, TypeDeclarations } from './TypePreviewContext';
import { NO_PREVIEWS, typePreviewReducer } from './typePreviewReducer';
import type { TypePreviewAction, TypePreviews } from './typePreviewReducer';

import './TypeRef.css';

const OPEN_DELAY = 300;
// Long enough for the pointer to cross the gap between the link and the popup.
const CLOSE_DELAY = 100;

const DEPTH_ATTRIBUTE = 'data-type-preview-depth';

function getTrigger(event: Event) {
  return closest(
    getTarget(event) as Element | null,
    'a.TypeRefTrigger',
  ) as HTMLAnchorElement | null;
}

function getSlug(trigger: HTMLAnchorElement) {
  return trigger.hash.slice(1);
}

/** The number of previews that contain the element. */
function getDepth(element: Element | null) {
  const popup = closest(element, `[${DEPTH_ATTRIBUTE}]`);
  return popup ? Number(popup.getAttribute(DEPTH_ATTRIBUTE)) + 1 : 0;
}

/**
 * Previews the additional types rendered on the page in popovers for every `TypeRef`.
 * The links are plain anchors, so delegated listeners open the popovers for them.
 * Links inside a preview open nested previews.
 */
export function TypePreviewProvider({ children }: { children: React.ReactNode }) {
  const [declarations, setDeclarations] = React.useState<TypeDeclarations>(() => new Map());
  const [previews, dispatch] = React.useReducer(typePreviewReducer, NO_PREVIEWS);
  const openTimeout = useTimeout();
  const leaveTimeout = useTimeout();
  const pointerDepthRef = React.useRef(0);

  const registerDeclarations = React.useCallback((added: TypeDeclaration[]) => {
    setDeclarations(
      (prev) =>
        new Map([...prev, ...added.map((type) => [toIdentifier(type.name), type] as const)]),
    );
    return () => {
      setDeclarations((prev) => {
        const next = new Map(prev);
        added.forEach((type) => next.delete(toIdentifier(type.name)));
        return next;
      });
    };
  }, []);

  const handleMouseOver = useStableCallback((event: MouseEvent) => {
    const trigger = getTrigger(event);
    const triggerDepth = getDepth(getTarget(event) as Element | null);
    const onOpenTrigger = trigger !== null && previews[triggerDepth]?.anchor === trigger;
    // The link of an open preview belongs to that preview.
    pointerDepthRef.current = onOpenTrigger ? triggerDepth + 1 : triggerDepth;

    const leaveCloses =
      typePreviewReducer(previews, { type: 'leave', depth: pointerDepthRef.current }) !== previews;
    if (!leaveCloses) {
      leaveTimeout.clear();
    } else if (!leaveTimeout.isStarted()) {
      leaveTimeout.start(CLOSE_DELAY, () =>
        dispatch({ type: 'leave', depth: pointerDepthRef.current }),
      );
    }

    if (!trigger || onOpenTrigger) {
      openTimeout.clear();
      return;
    }

    openTimeout.start(OPEN_DELAY, () => {
      if (trigger.isConnected) {
        leaveTimeout.clear();
        dispatch({
          type: 'hover',
          depth: triggerDepth,
          slug: getSlug(trigger),
          anchor: trigger,
          time: performance.now(),
        });
      }
    });
  });

  const handleMouseLeave = useStableCallback(() => {
    openTimeout.clear();
    dispatch({ type: 'leave', depth: 0 });
  });

  const handleClick = useStableCallback((event: MouseEvent) => {
    const trigger = getTrigger(event);
    if (
      !trigger ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    openTimeout.clear();
    leaveTimeout.clear();
    dispatch({
      type: 'press',
      depth: getDepth(trigger),
      slug: getSlug(trigger),
      anchor: trigger,
      time: performance.now(),
    });
  });

  // The links open a dialog, so they also respond to Space like a button.
  const handleKeyDown = useStableCallback((event: KeyboardEvent) => {
    const trigger = event.key === ' ' ? getTrigger(event) : null;
    if (trigger) {
      event.preventDefault();
      trigger.click();
    }
  });

  React.useEffect(
    () =>
      mergeCleanups(
        addEventListener(document, 'mouseover', handleMouseOver),
        addEventListener(document.documentElement, 'mouseleave', handleMouseLeave),
        addEventListener(document, 'click', handleClick),
        addEventListener(document, 'keydown', handleKeyDown),
      ),
    [handleMouseOver, handleMouseLeave, handleClick, handleKeyDown],
  );

  return (
    <RegisterTypeDeclarationsContext.Provider value={registerDeclarations}>
      <TypeDeclarationsContext.Provider value={declarations}>
        {children}
        <TypePreviewPopover
          previews={previews}
          depth={0}
          declarations={declarations}
          dispatch={dispatch}
        />
      </TypeDeclarationsContext.Provider>
    </RegisterTypeDeclarationsContext.Provider>
  );
}

interface TypePreviewPopoverProps {
  previews: TypePreviews;
  depth: number;
  declarations: TypeDeclarations;
  dispatch: React.Dispatch<TypePreviewAction>;
}

/**
 * Renders the preview at `depth` and, inside it, the previews opened from it, so they form one
 * popover tree: Escape and outside presses close the innermost preview first.
 */
function TypePreviewPopover(props: TypePreviewPopoverProps) {
  const { previews, depth, declarations } = props;
  const preview = previews[depth];
  const declaration =
    preview && Array.from(declarations.values()).find((type) => type.slug === preview.slug);

  if (!preview || !declaration) {
    return null;
  }

  return (
    <TypePreviewPopoverLevel
      // A preview for another link is another popover.
      key={preview.openedAt}
      {...props}
      anchor={preview.anchor}
      pinned={preview.status === 'pinned'}
      declaration={declaration}
    />
  );
}

function TypePreviewPopoverLevel({
  previews,
  depth,
  declarations,
  dispatch,
  anchor,
  pinned,
  declaration,
}: TypePreviewPopoverProps & {
  anchor: HTMLAnchorElement;
  pinned: boolean;
  declaration: TypeDeclaration;
}) {
  const popupRef = React.useRef<HTMLDivElement>(null);
  const tabbedOutRef = React.useRef(false);
  const close = React.useCallback(() => dispatch({ type: 'close', depth }), [dispatch, depth]);

  const outerSlugs = React.useContext(PreviewedTypeSlugsContext);
  const previewedSlugs = React.useMemo(
    () => new Set([...outerSlugs, declaration.slug]),
    [outerSlugs, declaration.slug],
  );

  React.useEffect(() => {
    anchor.setAttribute('aria-expanded', 'true');

    // Navigating away or scrolling a highlighted code block out of view replaces the link.
    const observer = new MutationObserver(() => {
      if (!anchor.isConnected) {
        close();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      anchor.setAttribute('aria-expanded', 'false');
      observer.disconnect();
    };
  }, [anchor, close]);

  // `initialFocus` only applies when the popover opens, not when a click pins a hovered preview.
  React.useEffect(() => {
    tabbedOutRef.current = false;
    if (pinned) {
      popupRef.current?.focus({ preventScroll: true });
    }
  }, [pinned]);

  // The popup is portaled to the end of the page, so tabbing out of it continues from the link.
  function handlePopupKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Tab') {
      return;
    }

    const popup = event.currentTarget;
    const tabbable = popup.querySelectorAll('a[href], [tabindex="0"]');
    const edge = event.shiftKey ? tabbable[0] : tabbable[tabbable.length - 1];
    const focused = activeElement(popup.ownerDocument);
    const leaves = focused === edge || !edge || (event.shiftKey && focused === popup);

    if (leaves) {
      anchor.focus();
      if (event.shiftKey) {
        event.preventDefault();
      } else {
        tabbedOutRef.current = true;
        close();
      }
    }
  }

  return (
    <Popover.Root
      open
      onOpenChange={(open, eventDetails) => {
        // Closing on the press would make the click that follows it reopen the preview.
        if (contains(anchor, getTarget(eventDetails.event) as Element | null)) {
          eventDetails.cancel();
        } else if (!open) {
          close();
        }
      }}
    >
      <Popover.Portal>
        <Popover.Positioner anchor={anchor} sideOffset={8}>
          <Popover.Popup
            ref={popupRef}
            initialFocus={pinned}
            finalFocus={() => (pinned && !tabbedOutRef.current ? anchor : false)}
            onKeyDown={handlePopupKeyDown}
            render={<Popup className="TypeRefPopup" {...{ [DEPTH_ATTRIBUTE]: depth }} />}
          >
            <Popover.Arrow className="TypeRefArrow">
              <PopoverArrowSvg />
            </Popover.Arrow>
            <div className="TypeRefInner">
              <Popover.Title className="bui-sr-only">{declaration.name}</Popover.Title>
              <PreviewedTypeSlugsContext.Provider value={previewedSlugs}>
                <div className="TypeRefContent">{declaration.formattedCode}</div>
                <TypePreviewPopover
                  previews={previews}
                  depth={depth + 1}
                  declarations={declarations}
                  dispatch={dispatch}
                />
              </PreviewedTypeSlugsContext.Provider>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PopoverArrowSvg() {
  return (
    <svg width="20" height="10" viewBox="0 0 20 10" fill="none">
      <path
        d="M9.66437 2.60207L4.80758 6.97318C4.07308 7.63423 3.11989 8 2.13172 8H0V10H20V8H18.5349C17.5468 8 16.5936 7.63423 15.8591 6.97318L11.0023 2.60207C10.622 2.2598 10.0447 2.25979 9.66437 2.60207Z"
        className="TypeRefArrowFill"
      />
      <path
        d="M8.99542 1.85876C9.75604 1.17425 10.9106 1.17422 11.6713 1.85878L16.5281 6.22989C17.0789 6.72568 17.7938 7.00001 18.5349 7.00001L15.89 7L11.0023 2.60207C10.622 2.2598 10.0447 2.2598 9.66436 2.60207L4.77734 7L2.13171 7.00001C2.87284 7.00001 3.58774 6.72568 4.13861 6.22989L8.99542 1.85876Z"
        className="TypeRefArrowStroke"
      />
      <path
        d="M10.3333 3.34539L5.47654 7.71648C4.55842 8.54279 3.36693 9 2.13172 9H0V8H2.13172C3.11989 8 4.07308 7.63423 4.80758 6.97318L9.66437 2.60207C10.0447 2.25979 10.622 2.2598 11.0023 2.60207L15.8591 6.97318C16.5936 7.63423 17.5468 8 18.5349 8H20V9H18.5349C17.2998 9 16.1083 8.54278 15.1901 7.71648L10.3333 3.34539Z"
        className="TypeRefArrowStrokeDark"
      />
    </svg>
  );
}
