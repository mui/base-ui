import { DialogHandle } from '../dialog/store/DialogHandle';

/**
 * Controls an alert dialog imperatively and associates detached `<AlertDialog.Trigger>` parts with
 * an `<AlertDialog.Root>`. Create one with `AlertDialog.createHandle()` and pass it to the `handle`
 * prop of the root and of any triggers rendered outside of it.
 *
 * Call its methods while a root that uses this handle is mounted: calls made before a root mounts
 * or after it unmounts are ignored.
 */
export class AlertDialogHandle<Payload> extends DialogHandle<Payload> {
  // Nominal brand: makes this handle type distinct from `DialogHandle` and sibling handles so they
  // can't be passed interchangeably. Type-only; has no runtime presence.
  declare private readonly __alertDialogBrand: never;
}

/**
 * Creates a new handle to connect `<AlertDialog.Root>` with detached `<AlertDialog.Trigger>` parts.
 */
export function createAlertDialogHandle<Payload>(): AlertDialogHandle<Payload> {
  return new AlertDialogHandle<Payload>();
}
