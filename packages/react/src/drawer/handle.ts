import { DialogHandle } from '../dialog/store/DialogHandle';

/**
 * Controls a drawer imperatively and associates detached `<Drawer.Trigger>` parts with a
 * `<Drawer.Root>`. Create one with `Drawer.createHandle()` and pass it to the `handle` prop of the
 * root and of any triggers rendered outside of it.
 *
 * Call its methods while a root that uses this handle is mounted: calls made before a root mounts
 * or after it unmounts are ignored.
 */
export class DrawerHandle<Payload> extends DialogHandle<Payload> {
  // Nominal brand: makes this handle type distinct from `DialogHandle` and sibling handles so they
  // can't be passed interchangeably. Type-only; has no runtime presence.
  declare private readonly __drawerBrand: never;
}

/**
 * Creates a new handle to connect `<Drawer.Root>` with detached `<Drawer.Trigger>` parts.
 */
export function createDrawerHandle<Payload>(): DrawerHandle<Payload> {
  return new DrawerHandle<Payload>();
}
