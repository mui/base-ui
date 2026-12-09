import type { PopoverStore, PopoverHandleStore } from './PopoverStore';
import { createNullPopoverStore } from './PopoverStore';
import { BasePopupHandle } from '../../utils/popups/popupHandle';

/**
 * Controls a popover imperatively and associates detached `<Popover.Trigger>` parts with a
 * `<Popover.Root>`. Create one with `Popover.createHandle()` and pass it to the `handle` prop of
 * the root and of any triggers rendered outside of it.
 *
 * Call its methods while a root that uses this handle is mounted: calls made before a root mounts
 * or after it unmounts are ignored.
 */
export class PopoverHandle<Payload> extends BasePopupHandle<
  PopoverHandleStore<Payload>,
  PopoverStore<Payload>
> {
  constructor() {
    super(createNullPopoverStore<Payload>(), 'Popover');
  }

  /**
   * Opens the popover and associates it with the trigger with the given id.
   *
   * Call it in an event handler or an effect, not during rendering.
   *
   * @param triggerId ID of the trigger to associate with the popover. The trigger must be a
   * `<Popover.Trigger>` with this handle in its `handle` prop.
   */
  open(triggerId: string) {
    this.openByTrigger(triggerId);
  }

  /**
   * Closes the popover.
   *
   * Call it in an event handler or an effect, not during rendering.
   */
  close() {
    this.closePopup();
  }

  /**
   * Whether the popover is currently open. Returns `false` while no root is attached to the handle.
   */
  get isOpen() {
    return this.attachedStore?.select('open') ?? false;
  }
}

/**
 * Creates a new handle to connect `<Popover.Root>` with detached `<Popover.Trigger>` parts.
 */
export function createPopoverHandle<Payload>(): PopoverHandle<Payload> {
  return new PopoverHandle<Payload>();
}
