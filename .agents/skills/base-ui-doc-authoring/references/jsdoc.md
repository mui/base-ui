# Public JSDoc

`pnpm docs:api` turns JSDoc into the API reference tables and `types.md`, which also feed the markdown export. These rules cover everything it renders: part descriptions, props, State fields, data attributes, CSS variables, event details, hooks and functions. Paths are relative to `packages/react/src/`.

## What goes in

- The same audience as the page: what a developer needs to use the prop. Implementation notes go in `//` comments next to the code.
- This is where the full contract lives: every value, every condition that sets an attribute, when a part is hidden from assistive technology or isn't focusable, how a part differs from a same-named part in a sibling component.
- Say why someone would change the prop when it isn't obvious. Select's `highlightItemOnHover` says why you'd turn it off.
- A caveat says what to do: "To submit from code, call `form.requestSubmit()`", not only what fails.
- Keep descriptions about as long as the sibling component's, and don't repeat other props' docs. Combobox's `items` takes four lines.
- Shared JSDoc (a base type, a shared constant, a shared props type) must read correctly for every component that inherits it.
- Describe the code as it is. When a description is wrong, fix every copy of it, in every component.

## Shapes

**Part:**

```ts
/**
 * Groups all parts of the accordion.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Accordion](https://base-ui.com/react/components/accordion)
 */
```

A part that renders nothing says "Doesn't render its own HTML element." The `Documentation:` line is stripped from the site but shows in editors; update it when a page is renamed.

**Boolean prop:** "Whether …". Use "Whether to <verb> …" for opt-in behavior and "Whether the <noun> …" for state: "Whether multiple items can be open at the same time." Not "If `true`", "When `true`" or "Determines if".

**Event handler (`on…` prop):**

- "Event handler called when …".
- `onOpenChange`: "Event handler called when the dialog is opened or closed."
- `onOpenChangeComplete`: "Event handler called after any animations complete when the dialog is opened or closed."
- Don't restate the signature; the Type column shows it.
- When behavior depends on the reason, list the reasons as ``- `'input-change'` for …``.
- Parameter names show in the Type column, so name them like the siblings do (`highlightedValue`).

**Other function props** (getters, predicates, formatters, render callbacks): say what the function returns and how the component uses it, as Select's `isItemEqualToValue` and Slider's `getAriaLabel` do.

**Controlled and uncontrolled pairs:**

- Uncontrolled: "Whether the dialog is initially open.\n\nTo render a controlled dialog, use the `open` prop instead."
- Controlled: "The controlled value of … To render an uncontrolled …, use the `defaultValue` prop instead."

**Enumerated options:** a list, one value per line, as on Dialog's `modal`: ``- `false`: user interaction with the rest of the document is allowed.``

**Data attributes**, in `<Part>DataAttributes.ts`:

- A presence attribute: "Present when the item is selected.", with no `@type`.
- A value attribute: "Indicates …" plus `@type {'top' | 'bottom'}`. Without `@type`, the table prints `-`.
- Field states end with "(when wrapped in Field.Root)".
- Declare every attribute the part renders for styling and export the enum, including those another part sets on it from code (search for `setAttribute`, `toggleAttribute` and `style.setProperty`). Markers the component only queries internally stay undeclared. Declaring one that isn't declared yet adds public API, so outside a PR that adds the attribute, ask first (see Scope in SKILL.md). When several things set an attribute, name them all: a `data-highlighted` set by both focus and the pointer says so. Remove attributes the part no longer renders.
- Reuse the existing sentences: `data-open`, `data-closed`, `data-disabled`, `data-starting-style` ("begins animating in"), `data-ending-style` ("is animating out"), `data-side`.

**CSS variables**, in `<Part>CssVars.ts`: a noun phrase plus an `@type`. A missing `@type` renders an empty cell. Keep an existing `@type` as it is, even `{CSS length}`, which renders as "CSS": that's a generator issue to report, not to work around.

**State fields:** documented like props. The reference prints them in a code block, tags included.

**Event details:** shared members are documented once in `internals/createBaseUIEventDetails.ts`. A new member needs a description and property syntax, so it renders inline.

## House sentences

Reuse these when the prop has the same purpose, changing only the noun:

| Prop                 | Sentence                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------- |
| `disabled`           | "Whether the component should ignore user interaction."                                           |
| `name`               | "Identifies the field when a form is submitted."                                                  |
| `form`               | "Identifies the form that owns the hidden input. Useful when the X is rendered outside the form." |
| `container`          | "A parent element to render the portal element into."                                             |
| portal `keepMounted` | "Whether to keep the portal mounted in the DOM while the popup is hidden."                        |
| `delay`              | "How long to wait before … Specified in milliseconds."                                            |

For anything else, find the sibling component's prop with the same goal and copy its wording. When that wording breaks a rule here ("Determines if", a function name outside code), write the fixed sentence and propose the same fix for the sibling in the PR.

## Tags

| Tag                  | Use                                                                                                                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@default`           | Static literal defaults only: `@default false`, `@default 'horizontal'`. No `@default` on controlled props, computed defaults ("Defaults to the user's runtime locale." in prose instead), `null` or `undefined`. |
| `@type`              | Data attributes and CSS variables.                                                                                                                                                                                |
| `@example`           | A fenced `tsx` block. Rendered on the site.                                                                                                                                                                       |
| `@param`, `@returns` | Functions and hooks.                                                                                                                                                                                              |
| `@internal`          | Keeps an export out of the docs.                                                                                                                                                                                  |
| `@ignore`            | Hides a prop from the table. With `@deprecated This prop has no effect on X.` for an inherited prop that doesn't apply.                                                                                           |
| `@deprecated`        | Not rendered. Say it in the text too: "Deprecated following the [link](url) to …". Only deprecate once a migration target exists.                                                                                 |
| `@see`               | Not rendered.                                                                                                                                                                                                     |

A non-native default (`autoComplete="current-password"`) is a declared prop with `@default`, so it shows in the table instead of a usage guideline.

## Style

- One or two sentences, each ending with a period. Present tense, no "will", no "we". "for example", never "e.g.".
- Values in backticks: `` `true` ``, `` `'none'` ``, `` `<button>` ``. Parts as `` `<Select.Item>` ``.
- The component as a lowercase noun: "the preview card".
- Links are markdown links with absolute URLs, and rare: base-ui.com pages, MDN for platform features and ARIA attributes. `{@link X}` only works when X is on the same page.
- Don't redeclare `className`, `style` or `render`; they come from `BaseUIComponentProps`.
- "Base UI" keeps a normal space in JSDoc.

## Tooling

- Run `pnpm docs:api` after any JSDoc change and commit the regenerated `types.md`. CI ("Validating Docs") fails when it's stale.
- Read the regenerated rows: the Type column is documentation too. `{CSS length}` renders as "CSS", and the generator drops `readonly`, so say "Treat it as read-only." in the text when it matters.
- Members of a named parameter type (an options object) aren't rendered. When users need them, explain them on the page.
- Namespaced types need flat exports named after the namespace path (`ListboxPreviewRootState`) for the reference to show the right names.
- New error messages follow the error rules in `AGENTS.md`.
