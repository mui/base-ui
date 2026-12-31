import { isElement, isHTMLElement } from '@floating-ui/utils/dom';
import { platform } from '@base-ui/utils/platform';
import { closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { FOCUSABLE_ATTRIBUTE, TYPEABLE_SELECTOR } from './constants';
import type { PopupTriggerMap } from './popupTriggerMap';
import * as TooltipTriggerDataAttributes from '../../tooltip/trigger/TooltipTriggerDataAttributes';

export function isTargetInsideEnabledTrigger(
  target: EventTarget | null,
  triggerElements: PopupTriggerMap,
) {
  if (!isElement(target)) {
    return false;
  }

  const targetElement = target as Element;

  if (triggerElements.hasElement(targetElement)) {
    return !targetElement.hasAttribute(TooltipTriggerDataAttributes.triggerDisabled);
  }

  for (const [, trigger] of triggerElements.entries()) {
    if (contains(trigger, targetElement)) {
      return !trigger.hasAttribute(TooltipTriggerDataAttributes.triggerDisabled);
    }
  }

  return false;
}

export function isEventTargetWithin(event: Event, node: Node | null | undefined) {
  if (node == null) {
    return false;
  }

  if ('composedPath' in event) {
    return event.composedPath().includes(node);
  }

  // TS thinks `event` is of type never as it assumes all browsers support composedPath, but browsers without shadow dom don't
  const eventAgain = event as Event;
  return eventAgain.target != null && contains(node as Element, eventAgain.target as Element);
}

// React also delivers events from portaled descendants outside the current target in the DOM.
export function isEventFromCurrentTarget(event: React.SyntheticEvent) {
  return (
    event.target === event.currentTarget ||
    isEventTargetWithin(event.nativeEvent, event.currentTarget)
  );
}

/**
 * Whether an event bubbled through React from a separate popup, such as a Dialog inside a Menu.
 * Submenus don't count, since their parent menus handle the keys they let through.
 */
export function isEventFromNestedPopup(event: React.SyntheticEvent) {
  const popupSelector = `[${FOCUSABLE_ATTRIBUTE}]`;
  const popup = closest(event.currentTarget, popupSelector);
  const targetPopup = closest(getTarget(event.nativeEvent) as Element | null, popupSelector);

  if (popup === targetPopup) {
    return false;
  }

  // Independent menus in the same Menubar share their owner id.
  if (!targetPopup?.hasAttribute('data-nested')) {
    return true;
  }
  const menuRootId = popup?.getAttribute('data-rootownerid');
  return !menuRootId || targetPopup.getAttribute('data-rootownerid') !== menuRootId;
}

export function isRootElement(element: Element): boolean {
  return element.matches('html,body');
}

export function isTypeableElement(element: unknown): boolean {
  return isHTMLElement(element) && element.matches(TYPEABLE_SELECTOR);
}

export function isInteractiveElement(element: Element | null, boundary?: Element | null) {
  const interactiveElement = closest(
    element,
    `button,a[href],[role="button"],select,[tabindex]:not([tabindex="-1"]),${TYPEABLE_SELECTOR}`,
  );

  if (!interactiveElement) {
    return false;
  }

  if (!boundary) {
    return true;
  }

  return interactiveElement !== boundary && contains(boundary, interactiveElement);
}

export function isTypeableCombobox(element: Element | null) {
  if (!element) {
    return false;
  }
  return element.getAttribute('role') === 'combobox' && isTypeableElement(element);
}

export function matchesFocusVisible(element: Element | null) {
  // We don't want to block focus from working with `visibleOnly`
  // (JSDOM doesn't match `:focus-visible` when the element has `:focus`)
  if (!element || platform.env.jsdom) {
    return true;
  }
  try {
    return element.matches(':focus-visible');
  } catch {
    return true;
  }
}

export function getFloatingFocusElement(
  positionerElement: HTMLElement | null | undefined,
): HTMLElement | null {
  if (!positionerElement) {
    return null;
  }
  // Try to find the element that has `{...getFloatingProps()}` spread on it.
  // This indicates the floating element is acting as a positioning wrapper, and
  // so focus should be managed on the child element with the event handlers and
  // aria props.
  return positionerElement.hasAttribute(FOCUSABLE_ATTRIBUTE)
    ? positionerElement
    : positionerElement.querySelector(`[${FOCUSABLE_ATTRIBUTE}]`) || positionerElement;
}
