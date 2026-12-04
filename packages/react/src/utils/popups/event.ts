import { getTarget } from '@base-ui/utils/shadowDom';
import { platform } from '@base-ui/utils/platform';
import { isEventTargetWithin } from './element';

export function stopEvent(event: Event | React.SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

// Enter activates on keydown, and Space can activate on keydown or keyup. Only the element
// where the press started should act on its repeats or release.
export function guardPopupKey(
  event: KeyboardEvent,
  element: Node | null,
  origins: Partial<Record<'Enter' | ' ', EventTarget | null>>,
) {
  const { key, repeat } = event;
  if (key !== 'Enter' && key !== ' ') {
    return;
  }

  const target = getTarget(event);
  const released = event.type === 'keyup';
  if (
    (repeat || (released && key === ' ')) &&
    origins[key] !== target &&
    isEventTargetWithin(event, element)
  ) {
    stopEvent(event);
  }
  if (released) {
    origins[key] = null;
  } else if (!repeat) {
    origins[key] = target;
  }
}

export function isReactEvent(event: any): event is React.SyntheticEvent {
  return 'nativeEvent' in event;
}

// License: https://github.com/adobe/react-spectrum/blob/main/packages/@react-aria/utils/src/isVirtualEvent.ts
export function isVirtualClick(event: MouseEvent | PointerEvent): boolean {
  if ((event as PointerEvent).pointerType === '' && event.isTrusted) {
    return true;
  }

  if (platform.os.android && (event as PointerEvent).pointerType) {
    return event.type === 'click' && event.buttons === 1;
  }

  return event.detail === 0 && !(event as PointerEvent).pointerType;
}

export function isVirtualPointerEvent(event: PointerEvent) {
  if (platform.env.jsdom) {
    return false;
  }
  return (
    (!platform.os.android && event.width === 0 && event.height === 0) ||
    // Chrome synthesizes a screen reader press (TalkBack, VoiceOver, NVDA) as a 1x1 mouse
    // `pointerdown` with no pressure. TalkBack can report a pressed button, while desktop
    // mouse presses can report no pressure, so only require no pressed button off Android.
    (event.type === 'pointerdown' &&
      event.width === 1 &&
      event.height === 1 &&
      event.pressure === 0 &&
      event.detail === 0 &&
      event.pointerType === 'mouse' &&
      (platform.os.android || event.buttons === 0)) ||
    // iOS VoiceOver returns 0.333• for width/height.
    (event.width < 1 &&
      event.height < 1 &&
      event.pressure === 0 &&
      event.detail === 0 &&
      event.pointerType === 'touch')
  );
}

export function isMouseLikePointerType(pointerType: string | undefined, strict?: boolean) {
  // On some Linux machines with Chromium, mouse inputs return a `pointerType`
  // of "pen": https://github.com/floating-ui/floating-ui/issues/2015
  return (
    pointerType === 'mouse' ||
    pointerType === 'pen' ||
    (!strict && (pointerType === '' || pointerType === undefined))
  );
}

export function isClickLikeEvent(event: Event | React.SyntheticEvent, includeKeyboard = true) {
  const type = event.type;
  return (
    type === 'click' ||
    type === 'mousedown' ||
    (includeKeyboard && (type === 'keydown' || type === 'keyup'))
  );
}
