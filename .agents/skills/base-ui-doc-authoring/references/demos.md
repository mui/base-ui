# Demos and snippets

"What a demo shows" applies to every demo on a page you rework: a reader copies a wrong pattern whether it's new or old. "Code style" and "Styling" apply to the demo code you write or change. Don't rewrite existing demos only to match them.

## What a demo shows

- **One concept.** A demo uses only the feature its section is about, and makes that feature's effect visible compared with the default. Split a demo that teaches two things.
- **Simple.** The simplest version that shows the feature. Otherwise keep the component's default behavior.
- **A real use case.** Pick a scenario where developers would use the component. Skip the demo when there's no real use case.
- **Only this component.** Use native elements around it, not other Base UI components, unless the combination is the point, such as opening a dialog from a menu. Those examples go last on the page. Product-specific patterns don't belong in demos.
- **Supported patterns only.** No workarounds presented as the official approach.
- **Follows the page.** A demo applies the page's own usage guidelines. Readers and LLMs copy demos as starting points, so a demo that breaks the advice teaches the wrong thing.
- **Production-correct code.**
  - Label every control. Dialogs, drawers and popovers get a visible close control, not just <kbd>Esc</kbd>. Other popups follow their hero demo: a tooltip holds no controls, and a menu closes when an item is chosen. A popup that closes on its own after a moment, such as a short confirmation, needs no close control.
  - Mark decorative icons `aria-hidden`. Don't name an element that assistive technology can't reach, and only label an element while it has the role the label describes.
  - Write the labels and status text a demo needs in the demo itself, so readers see what to translate. Don't pass a prop at its default value, strings included.
  - Don't call components as functions; render a component instead. Keep object and array props stable by hoisting or memoizing them.
  - Use the dedicated Base UI part (`Autocomplete.InputGroup`, `Select.Label`) rather than a plain element.
  - Style highlighted items with `[data-highlighted]`, not `:focus`.
  - Only style data attributes the part renders. Don't invent `data-*` attributes that look like Base UI's.
- **No hint text inside the demo.** Text that tells the reader what to try or talks about the docs ("Click again to…", "so we can verify…") goes in a sentence above it. A label that makes an otherwise invisible control findable is part of the UI, so it stays. When reworking, leave placeholder content that only describes the component alone, and don't invent a new scenario to replace it.
- **No extra UI to explain the demo.** Prefer a keyboard shortcut or a smaller scenario over buttons that exist only for the demo.
- **Edge cases, stress tests and combinations go in experiments**, at the same level of polish, not on the page.

## Structure

```
<page>/demos/
  hero/
    index.ts             # createDemoWithVariants(import.meta.url, { CssModules, Tailwind })
    css-modules/
      index.tsx
      index.module.css
    tailwind/
      index.tsx
  <kebab-demo-name>/     # same shape
```

- Every demo has both variants. `createDemoWithVariants` is the only wrapper in use; `createDemo` is legacy.
- The export is `Demo<ComponentPascal><FolderPascal>`: `DemoSliderSteps` in `slider/demos/steps`.
- Only the hero passes `{ highlightAfter: 'init', enhanceAfter: 'init' }`.
- Helper files (`data.ts`, icons, hooks) sit next to `index.tsx` and are imported relatively, so the demo still works when it's opened in CodeSandbox or StackBlitz. Move long data arrays to their own file.
- Shared CSS across a page's demos can live in `demos/_index.module.css`.

## Code style

- `import * as React from 'react';` and `React.useState`. Import Base UI per component: `import { Dialog } from '@base-ui/react/dialog';`.
- `'use client';` on line 1 when the demo uses state, effects, handlers, render functions, or a module-level `createHandle()`.
- `export default function ExampleDialog()`.
- `React.Fragment`, not `<>`.
- Handlers are named `handle…`: `const handleOpenChange = (open: boolean, eventDetails: Dialog.Root.ChangeEventDetails) => {…}`.
- Never destructure `eventDetails`. Name it and read `eventDetails.reason`. Destructuring the value argument is fine.
- Icons are local function components at the end of the file, copied from `docs/src/icons/`. No icon library.
- Heroes use uncontrolled `default*` props when the component has them. Controlled state appears in examples that teach it, and where the component has no uncontrolled form (Progress, Meter).

## Styling

- Match the hero demo and the sibling components' demos: same spacing, group label style, sizes. Don't add styling beyond the layout the example needs.
- The code shown is exactly what renders. Show the full styles or none; partial styles are inaccurate.
- **CSS Modules:** raw color values from the `@theme` block in `docs/src/css/index.css` (stylelint enforces this), one PascalCase class per part (`.Root`, `.Popup`), nested `&[data-checked]` and `&:focus-visible`, dark mode through `@media (prefers-color-scheme: dark)` inside each rule. Stick to physical properties, as the other demos do.
- **Tailwind:** utility classes inline, `dark:` variants, `data-checked:` variants. Tailwind v4's `translate-*` and `scale-*` set the `translate` and `scale` properties, so transition those, not `transform`.
- **Both variants match.** Same parts, same fixes, same animations. A change to one is a change to both.
- Animated demos respect `prefers-reduced-motion`: drop the movement, keep the opacity.
- Demos work in dark mode.
- A CSS variable that may be unset gets a fallback with a unit: `var(--x, 0px)`.
- With `user-select: none`, also add `-webkit-user-select: none`.

## Snippets in pages

- Every fence has a language and a title: ` ```tsx title="Using aria-label to label a listbox" `. Titles are sentence-case descriptions, `Anatomy`, or a file name in handbook pages.
- `tsx` when the snippet has types, `jsx` otherwise, `css` for styles, `bash` for commands.
- Show only what matters. Elide the rest with `{/* ... */}` or `...`, and leave out `className` and attributes that aren't the point, such as `aria-hidden`.
- Mark the key lines: `{/* @highlight */}` or `// @highlight` for the next line (inside JSX props, use `// @highlight`), `// @highlight-start` and `// @highlight-end` for a range, `// @highlight-text "a"` for part of a line. Check that the markers still highlight after an edit.
- Don't repeat a whole demo in a snippet. A snippet can excerpt the few lines of a long demo that the section is about. A snippet next to a demo must match it: same formulas, same guards.
- Snippets aren't typechecked. Check them against the current API by hand.
- Prettier formats code inside fences. Add `{/* prettier-ignore */}` to keep a layout you need.
