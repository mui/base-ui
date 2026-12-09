import type { TooltipStore, TooltipHandleStore } from './TooltipStore';
import { createNullTooltipStore } from './TooltipStore';
import { BasePopupHandle } from '../../utils/popups/popupHandle';

/**
 * Controls a tooltip imperatively and associates detached `<Tooltip.Trigger>` parts with a
 * `<Tooltip.Root>`. Create one with `Tooltip.createHandle()` and pass it to the `handle` prop of
 * the root and of any triggers rendered outside of it.
 *
 * Call its methods while a root that uses this handle is mounted: calls made before a root mounts
 * or after it unmounts are ignored.
 */
export class TooltipHandle<Payload> extends BasePopupHandle<
  TooltipHandleStore<Payload>,
  TooltipStore<Payload>
> {
  constructor() {
    super(createNullTooltipStore<Payload>(), 'Tooltip');
  }

  /**
   * Opens the tooltip and associates it with the trigger with the given id.
   *
   * Call it in an event handler or an effect, not during rendering.
   *
   * @param triggerId ID of the trigger to associate with the tooltip. The trigger must be a
   * `<Tooltip.Trigger>` with this handle in its `handle` prop.
   */
  open(triggerId: string) {
    this.openByTrigger(triggerId);
  }

  /**
   * Closes the tooltip.
   *
   * Call it in an event handler or an effect, not during rendering.
   */
  close() {
    this.closePopup();
  }

  /**
   * Whether the tooltip is currently open. Returns `false` while no root is attached to the handle.
   */
  get isOpen() {
    return this.attachedStore?.select('open') ?? false;
  }
}

/**
 * Creates a new handle to connect `<Tooltip.Root>` with detached `<Tooltip.Trigger>` parts.
 */
export function createTooltipHandle<Payload>(): TooltipHandle<Payload> {
  return new TooltipHandle<Payload>();
}
