# Migrate from Radix UI

Migrate one component at a time, keeping the app working in between.

1. Install `@base-ui/react` with the project's package manager. If a release-age policy blocks the install, stop and ask the user instead of changing it.
2. List the `@radix-ui/*` imports in the project (shadcn/ui components import them too). Map each primitive with the table below. Primitives without a Base UI equivalent stay on Radix.
3. For each component, read its page in `node_modules/@base-ui/react/docs/react/components/` and rewrite it: parts, props, then styles. Use the page for the current API; the tables below only say where to look.
4. Type-check and run the tests after each component.
5. Remove a `@radix-ui/*` package once nothing imports it.

## Components

| Radix                                             | Base UI                                               |
| ------------------------------------------------- | ----------------------------------------------------- |
| `DropdownMenu`                                    | `Menu`                                                |
| `HoverCard`                                       | `PreviewCard`                                         |
| `Label`                                           | `Field.Label` inside `Field.Root`                     |
| `Form`                                            | `Form` with `Field`                                   |
| `RadioGroup` with `RadioGroup.Item`               | `RadioGroup` with `Radio.Root`                        |
| `ToggleGroup` with `ToggleGroup.Item`             | `ToggleGroup` with `Toggle`                           |
| `Tabs.Trigger`, `Tabs.Content`                    | `Tabs.Tab`, `Tabs.Panel`                              |
| `Collapsible.Content`, `Accordion.Content`        | `Collapsible.Panel`, `Accordion.Panel`                |
| `Slider.Range`                                    | `Slider.Indicator`, inside `Slider.Control`           |
| `Slot`, `asChild`                                 | `render` prop, or `useRender` for your own components |
| `AspectRatio`, `VisuallyHidden`, `AccessibleIcon` | None                                                  |

Other primitives keep their name: `Accordion`, `AlertDialog`, `Avatar`, `Checkbox`, `ContextMenu`, `Dialog`, `Menubar`, `NavigationMenu`, `Popover`, `Progress`, `ScrollArea`, `Select`, `Separator`, `Switch`, `Toast`, `Toolbar`, `Tooltip`. Their parts and props still differ: check each page.

## Structure

- **Floating popups** (Popover, Menu, Select, Tooltip, PreviewCard): Radix `Portal > Content` becomes `Portal > Positioner > Popup`. `side`, `align`, `sideOffset` and `collisionPadding` go on `Positioner`. `Arrow` goes inside `Popup`.
- **Dialog and AlertDialog**: Radix `Overlay` and `Content` become `Backdrop` and `Popup`.
- **Submenus**: Radix `Sub`, `SubTrigger`, `SubContent` become `Menu.SubmenuRoot`, `Menu.SubmenuTrigger`, and a nested `Portal > Positioner > Popup`.
- **Menu labels and indicators**: `DropdownMenu.Label` becomes `Menu.GroupLabel`; `ItemIndicator` becomes `Menu.CheckboxItemIndicator` or `Menu.RadioItemIndicator`.
- **Toast** is driven by a manager: add toasts with `Toast.useToastManager()`, not by rendering `<Toast.Root open>`.

## Props

- `asChild` → `render={<MyComponent />}`. The component must forward its ref and spread its props.
- Accordion `type="single" | "multiple"` → `multiple` (default `false`). `value` is always an array. `collapsible` is gone: an open item always closes on click.
- ToggleGroup `type` → `multiple`. `value` is always a `string[]`.
- Checkbox `checked="indeterminate"` → `indeterminate`.
- `forceMount` → `keepMounted`, on the popup's `Portal` or on the panel.
- Change handlers get `eventDetails` as a second argument: `onOpenChange(open, eventDetails)`.
- `onEscapeKeyDown`, `onPointerDownOutside`, `onInteractOutside` → handle `onOpenChange`, check `eventDetails.reason` (`'escape-key'`, `'outside-press'`, …) and call `eventDetails.cancel()` to stay open.
- Menu item `onSelect` → `onClick`. To keep the menu open, set `closeOnClick={false}` instead of calling `event.preventDefault()`.

## Styles

| Radix                                                               | Base UI                                                                   |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `[data-state="open"]`, `[data-state="closed"]` on popups and panels | `[data-open]`, `[data-closed]`                                            |
| `[data-state="open"]` on a trigger                                  | `[data-popup-open]`, or `[data-panel-open]` for Accordion and Collapsible |
| `[data-state="checked"]`, `"unchecked"`, `"indeterminate"`          | `[data-checked]`, `[data-unchecked]`, `[data-indeterminate]`              |
| `[data-state="on"]` (Toggle)                                        | `[data-pressed]`                                                          |
| `[data-state="active"]` (Tabs)                                      | `[data-active]`                                                           |
| `[data-state="checked"]` (Select item)                              | `[data-selected]`                                                         |
| `--radix-*-trigger-width`                                           | `--anchor-width`                                                          |
| `--radix-*-content-available-height`                                | `--available-height`                                                      |
| `--radix-*-content-transform-origin`                                | `--transform-origin`                                                      |
| `--radix-accordion-content-height`                                  | `--accordion-panel-height`                                                |
| `--radix-collapsible-content-height`                                | `--collapsible-panel-height`                                              |

`data-highlighted`, `data-disabled`, `data-side`, `data-align`, `data-orientation` and `data-placeholder` keep their names. Accordion items and panels have `data-open` but no `data-closed`.

## Animation

Radix keyframes on `[data-state="open"]` and `[data-state="closed"]` port directly to `[data-open]` and `[data-closed]`. Prefer CSS transitions with `[data-starting-style]` and `[data-ending-style]`: they can reverse midway. Read `docs/react/handbook/animation.md`.
