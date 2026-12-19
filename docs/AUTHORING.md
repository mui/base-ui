# Base UI docs authoring

How the Base UI docs are written: component pages, handbook pages, demos, and the public JSDoc that the API reference renders.
It is written for people and agents alike.

Two guides shared by every MUI product apply first:

- The [writing style](../.github/writing-style.md) covers all prose.
- The [docs authoring guide](../.github/docs-authoring.md) covers what a page documents, sentences, terms, keys, links, demos, JSDoc, and page descriptions.

This guide adds what is specific to Base UI: how a page is structured, how parts are written, how demos are set up, the JSDoc shapes, and the checks to run.
It adds rules to the shared guides and never relaxes one.
[GLOSSARY.md](../GLOSSARY.md) names the concepts that components share, and the words to avoid for them.

Every page is also exported to Markdown, shipped in the npm package, and listed in `llms.txt`.
Paths are relative to `docs/src/app/(docs)/react/`, except paths that start at the repository root.

## Sibling pages

Components that share a pattern are siblings, such as Dialog, Alert Dialog, and Drawer, or Select, Combobox, and Autocomplete.
The closest sibling can change from one feature to the next: Toast shares swiping and stacking with Drawer, its positioner and arrow with Popover and Tooltip, and its title and description with Dialog.
Before you document something, find how the closest sibling for that feature documents it and do the same.
When no sibling covers it, follow this guide and say so in the pull request.

## Prose

### Stricter than the writing style

- No "we", even for a recommendation: "Prefer Combobox for large lists", not "We recommend Combobox for large lists".
- No em dashes. Use a period or a comma instead.
- One or two sentences per paragraph.

### Line breaks

Pages follow the writing style and start each sentence on a new line.
A list item keeps its sentences on one line, as the usage guideline shape shows.
Pages written before these guides put each paragraph on one line: a page rework splits all of them, and other changes split only the paragraphs they edit.

### Parts, props, and values

The docs authoring guide says how to write props, values, HTML elements, data attributes, and CSS variables.
Base UI adds these:

| Thing                          | Write                  | Example                                              |
| :----------------------------- | :--------------------- | :--------------------------------------------------- |
| A part                         | Its tag, in code       | "on `<Slider.Root>`"                                 |
| A function on the namespace    | Its call, in code      | "`Listbox.createItems()`"                            |
| A method                       | Its call, in code      | "the `add()` method"                                 |
| An option of a function        | Code plus "option"     | "the `priority` option of `add()`"                   |
| A prop set to a value          | The attribute, in code | "`nativeButton={false}`", "`multiple="opt-in"`"      |
| A data attribute in a style    | The selector, in code  | "the `[data-highlighted]` selector"                  |
| A component                    | Its name in Title Case | "Prefer Combobox for large lists", "Navigation Menu" |
| The component in running prose | A lowercase noun       | "the dialog closes"                                  |

When a sentence names a prop, it also names the part that takes it: "add the `openOnHover` prop to `<Menu.Trigger>`".
Describe behavior through the parts the developer renders, not the options or data those parts display: "Screen readers announce `<Dialog.Title>` and `<Dialog.Description>` when the dialog opens."

### Terms

Use the terms in [GLOSSARY.md](../GLOSSARY.md), such as popup, trigger, anchor, and positioner, and "typeahead" rather than "keyboard text navigation".

### Links

- Internal links are absolute paths without an extension: `[Combobox](/react/components/combobox)`.
  Links within a page use the anchor: `[Labeling a select](#labeling-a-select)`.
- Don't link a prop to its row in the API reference.
- Reuse the stock sentences: "See the [forms guide](/react/handbook/forms)." and "See [JavaScript animations](/react/handbook/animation#javascript-animations) for animating it with Motion and for manual control."

### Caveats

The docs have no callout component.
A caveat is a plain sentence after the example it belongs to: the constraint, its consequence, and what to do.
For example: "Avoid `display: none` here: an element without a box never intersects the viewport, so `loading="lazy"` would never fetch the image."

### Non-breaking spaces

Page prose writes Base UI, Tailwind CSS, CSS Modules, and Material UI with a non-breaking space, as the writing style asks.
Code, code block titles, and JSDoc keep an ordinary space, and the docs build converts the JSDoc.
To edit text that contains one of these names with a tool that matches strings, type the non-breaking space in the match too, or the match fails.

## Component pages

### Skeleton

````mdx
# Component Name

<Subtitle>A <noun phrase saying what it is>.</Subtitle>
<Meta name="description" content="<What the reader can do with the component.>" />

> **Note:** Component Name is currently in preview. Its API may change before it becomes stable.

import { DemoComponentNameHero } from './demos/hero';

<DemoComponentNameHero />

## Usage guidelines

- **Prefer Sibling for <case>**: <what the reader gains or loses with this component>. Use [Sibling](/react/components/sibling) instead.

## Anatomy

Import the component and assemble its parts:

```jsx title="Anatomy"
import { ComponentName } from '@base-ui/react/component-name';

<ComponentName.Root>
  <ComponentName.Trigger />
</ComponentName.Root>;
```

## Examples

### <Sentence-case task>

Use the `someProp` prop on `<ComponentName.Root>` to <outcome>.

import { DemoComponentNameTask } from './demos/task';

<DemoComponentNameTask />

## Keyboard interactions

<KeyboardTable>

| Key                              | Description                            |
| :------------------------------- | :------------------------------------- |
| <kbd>Home</kbd> / <kbd>End</kbd> | Moves focus to the first or last item. |

</KeyboardTable>

## API reference

import { TypesComponentName } from './types';

### Root

<TypesComponentName.Root />

### Trigger

<TypesComponentName.Trigger />

export const metadata = {
  keywords: ['Other Name'],
};
````

Every section except Anatomy and API reference is optional.
A new page still has Usage guidelines, and Keyboard interactions when the component has keyboard behavior, even when its siblings don't have them yet.
The order is fixed: Usage guidelines, Anatomy, concept sections, Examples, Keyboard interactions, API reference, hook and function sections, Additional types.

### Title, Subtitle, Meta, and keywords

- The h1 is the component name in Title Case with spaces, as in the components index: `# Alert Dialog`, `# OTP Field`.
  Utils pages use the code name: `# mergeProps`.
- The `<Subtitle>` is one noun phrase saying what the component is, starting with "A" or "An" and ending with a period, around 60 characters: "A two-state button that can be on or off."
  The page, the docs search, and the section index show it, so make it specific.
- The `<Meta name="description">` is what search engines, link previews, and `llms.txt` show.
  It follows the docs authoring guide's [page description](../.github/docs-authoring.md#page-description-and-keywords) rules, in fewer than 170 characters, which the build enforces.
- `export const metadata` is the last thing in the file.
  It holds `keywords`, which only feed the docs search, and follow the same section of the docs authoring guide.
- A pull request that isn't about them keeps a page's existing Meta and keywords.
  A page rework rewrites them with these rules, and drops the keywords that fit every page, such as `'Base UI'` and `'Headless React Components'`.

### Preview and New status

- A preview component is exported as `XPreview`, and snippets import it as `import { XPreview as X } from '@base-ui/react/x';`.
  Its entry in `components/page.mdx` gets `[Preview]`, and its page gets the note `> **Note:** X is currently in preview. Its API may change before it becomes stable.` after `<Meta>`.
- When a component leaves preview, its index tag becomes `[New]` and the note goes.
  A later release removes `[New]`.
- A preview feature in a stable component gets a trailing ` [Preview]` on its h2 or h3, such as `### Filtering [Preview]`, and the same tag wherever the feature appears.
  An h1 is never tagged.

### Hero demo

- It comes right after `<Meta>`, or after the preview note, with no heading and no prose before it.
- It uses the uncontrolled `default*` props when the component has them.
  A controlled value is for components with no uncontrolled form, such as Progress and Meter, or for a demo that needs changing app data.
- It leaves out performance props and explanatory comments.
- It's the only demo whose `index.ts` passes `{ highlightAfter: 'init', enhanceAfter: 'init' }`.

### Usage guidelines

- Each guideline is a bullet shaped `- **Label**: One or two sentences.`, with the colon outside the bold.
- Labels are short directives: "Prefer Select for forms", "Avoid for site navigation", "Provide an accessible name".
- Guidelines cover when to pick this component over a sibling, the accessibility obligations that fall on the developer, and gotchas.
  They don't list features or setup steps.
- A guideline holds for every example on the page.
  Before writing "one", "always", or "never", check that no example does otherwise.
- When a guideline sends readers to a sibling, it says what they'd gain or lose with this component and links the sibling by name.
- Accessibility guidance lives here; there's no Accessibility section.
  Explain a trade-off in plain words with what to do: labels such as "progressive enhancement" read as excuses.
- Guidance about a single part goes in that part's JSDoc.
- Form controls open with a "Form controls must have an accessible name" bullet, copied from a sibling with the same labeling mechanism, naming the label part and the part that takes `aria-label`.
- Form integration lives in the [Forms handbook](/react/handbook/forms); link to it instead of documenting it on the page.
- A "Closing animations" bullet appears only when the closest sibling has one, in these words:

  ```mdx
  - **Closing animations**: The popup stays rendered until its closing animation finishes. See [JavaScript animations](/react/handbook/animation#javascript-animations) for animating it with Motion and for manual control.
  ```

### Anatomy

- The intro is "Import the component and assemble its parts:", or "Import the component and use it as a single part:" for a single-part component.
- One ` ```jsx title="Anatomy" ` block holds the import, a blank line, then the part tree from the outermost part inward, ending with `;`.
- It shows every exported part, optional ones too, nested the way they're used, empty and self-closing where they can be.
  It has no props, no render functions, no native elements, and no labels: demos show those.
- Providers don't count as parts.
  A new page shows the providers the closest sibling's anatomy shows, and an existing page keeps the ones it has.
- When a provider changes the tree, a second block such as "Anatomy with controls" can follow, after one sentence.
- Where to render a provider the component needs, such as `<Toast.Provider>` near the root of the app, is one sentence after the block.
  Nothing else follows the anatomy, and new pages have no `## General usage` section.

### Concept sections

A concept section explains a model the API is built on, which the reader needs before any example makes sense, such as how items are identified or how the popup is positioned.
It's an h2 between Anatomy and Examples with an explicit name, such as `## Item values` or `## Positioning`, never "Concepts".
A feature is an example, even when every demo uses it.
Few pages have a concept section, so add one only when a sibling page has the same one.

### Examples

- Each example is an h3 in sentence case, named after the task, feature, or prop: "Labeling a checkbox", "Multiple selection", "Hidden until found".
  A new demo's folder is named after its heading, and existing folders keep their names.
- An h4 only splits a long example: h4s don't show in the sidebar or the quick nav.
- An example opens with one or two sentences in the imperative that name the prop and the part: "Add the `multiple` prop to `<Listbox.Root>` to allow multiple selections."
  Avoid "You can…".
- Then comes a demo or a snippet.
  A demo is imported right before it renders, with a blank line on each side.
  A single prop, or a pattern with no visible UI, gets a snippet instead.
- Foundational examples come first ("Labeling a X", "Typed wrapper component"), then related examples next to each other, simple before advanced.
  Examples where combining with another component is the point, such as opening a dialog from a menu, come last.
- An example that would only be a shortcut or a one-line variant joins its parent example.
- When a sibling page has the same example, such as labeling, a typed wrapper, detached triggers, or animating, copy its heading and its opening sentence, changing only the component name.
  When that sentence breaks a rule in these guides, write the fixed sentence and propose the same fix for the sibling in the pull request.
- Examples describe pointer and touch behavior.
  Keys go in Keyboard interactions, linked with "See [Keyboard interactions](#keyboard-interactions) for the keyboard shortcuts."
- The hero is "the example at the top of this page".
- Edge cases, stress tests, unusual combinations, and recipes go in `docs/src/app/(private)/experiments/`.
  General composition techniques belong in the Composition handbook, and patterns for a specific product don't go on component pages.

### Keyboard interactions

Every component with keyboard behavior has this section, in the format of the Listbox page (#5115).
It covers the keys the component handles itself, not what native elements already do.
A focus trap counts: <kbd>Tab</kbd> in a modal popup is the component's behavior.
When a change adds keys to a page that doesn't have the section yet, it describes them where the page describes keys today.

```mdx
## Keyboard interactions

<KeyboardTable>

| Key                                                                                      | Description                                                         |
| :--------------------------------------------------------------------------------------- | :------------------------------------------------------------------ |
| <kbd>↓</kbd> / <kbd>↑</kbd>                                                              | Moves focus to the next or previous item.                           |
| Characters                                                                               | Moves focus to the next item that starts with the typed characters. |
| <kbd>Space</kbd> / <kbd>Enter</kbd>                                                      | Selects the focused item. With `multiple`, toggles it.              |
| <kbd>Ctrl</kbd> + <kbd>A</kbd><br /><kbd>Cmd</kbd> + <kbd>A</kbd> <small>(macOS)</small> | With `multiple`, selects every item.                                |

</KeyboardTable>

With `multiple="opt-in"`, moving focus also moves the selection.
```

- The table has a Key column and a Description column, both left-aligned, inside `<KeyboardTable>` with a blank line on each side.
  The wrapper styles the table, and the Markdown export drops it.
- Until #5115 merges, `<KeyboardTable>` only exists on its branch.
  A pull request that adds the table copies that branch's changes to `docs/src/mdx-components.tsx`, `docs/src/css/mdx-components.css`, and `docs/scripts/generateLlmTxt/mdxToMarkdown.mjs` unchanged, so the branches merge cleanly.
- Each row is one key, or a pair of keys that do the same thing in opposite directions.
  Rows go in this order: moving focus, typeahead, selecting or activating, closing, <kbd>Tab</kbd>, then the rows that need a prop, grouped by prop.
- The Key column writes keys its own way:
  - Arrow keys are symbols: <kbd>↓</kbd>, <kbd>↑</kbd>, <kbd>→</kbd>, <kbd>←</kbd>.
    Other keys are named as in prose: <kbd>Home</kbd>, <kbd>Page Up</kbd>, <kbd>Esc</kbd>.
  - A spaced slash separates the keys of a pair, and a spaced plus sign the keys of a shortcut.
    Each shortcut of a pair is written in full: `<kbd>Shift</kbd> + <kbd>↓</kbd> / <kbd>Shift</kbd> + <kbd>↑</kbd>`.
  - When macOS uses another modifier, each platform's shortcut is written in full on its own line, Windows and Linux first, then macOS with a label: `<kbd>Ctrl</kbd> + <kbd>A</kbd><br /><kbd>Cmd</kbd> + <kbd>A</kbd> <small>(macOS)</small>`.
  - The column doesn't wrap.
    When a pair of long shortcuts makes it wide, each shortcut gets its own row, as Listbox does for <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Home</kbd> and <kbd>End</kbd>.
  - Typeahead is a row whose key is "Characters".
- The Description column:
  - Starts with a verb in the present tense, without a subject: "Moves focus to the first or last item."
    A pair's row covers both keys: "next or previous", "first or last".
  - Starts with the prop when the row only works with it: "With `multiple`, selects every item."
    When a prop changes what a key does, the prop follows the default: "Selects the focused item. With `multiple`, toggles it."
  - Has one sentence, two at most, and says "toggles" for adding or removing.
  - Leaves out algorithm details: where list navigation stops at the ends, how a range anchor is chosen, case matching, timeouts, and fallbacks.
  - Uses the part's word for things: "item", not "row" or "option".
- After the table, one or two sentences cover what applies to several rows: how a prop changes them all, disabled items, and right-to-left swaps ("In right-to-left layouts, <kbd>→</kbd> and <kbd>←</kbd> swap.").
- A part with keys of its own, such as an input, gets its own table after a lead line ending in a colon: "In `<Tree.Input>`:".
  A sub-case of the whole component, such as items with controls, can be an h3 with its own table.

### API reference

- `## API reference` is followed by the types import on the next line.
- A multi-part component has one `### Part` with `<TypesX.Part />` per part, in anatomy order.
  Parts the anatomy doesn't show keep their current place, and a new part needs its entry added by hand.
  A single-part component has `<TypesX />` with no h3.
- No prose goes with a part: its JSDoc renders.
- Hooks, functions, and `createHandle` each get an h2 after the API reference, never an h3, because the Markdown export drops every h3 between the types import and the next h2.
  Such an h2 can open with one sentence, then `<TypesX.useFilter hideDescription />` so the JSDoc isn't repeated.
- `createHandle` follows this pattern: `## createHandle`, `<TypesX.createHandle />`, `[//]: # '@exclude-table-of-contents'`, `### Handle`, `<TypesX.Handle />`.
- Additional types appear only when there's something to list: `[//]: # '@exclude-table-of-contents'`, `## Additional types`, `<TypesXAdditional showAdditionalTypes={['typename']} />`.
  The section is never empty.
  When type links are broken, render `<TypesXAdditional />` without a heading.

## Handbook pages

- The h1 is a single noun, such as "Styling" or "Forms", and the Subtitle reads "A guide to <gerund> Base UI components."
- An optional intro of one or two sentences comes first, then task or topic h2s with h3 subtopics.
  There's no Anatomy and no API reference.
- Code block titles are file names: `switch.tsx`, `popover.css`.
- Handbook pages stay focused on Base UI: third-party libraries and long walkthroughs make them long and costly to maintain.

## What the Markdown export accepts

`docs/scripts/generateLlmTxt/mdxToMarkdown.mjs` turns each page into Markdown.
Anything outside this list throws `Unknown component` and breaks `docs:build`, the deploy preview, and the package preview:

- Components: `Subtitle`, `Meta`, any `Demo*`, any `Types*`, `PropsReferenceTable`, `ReleaseTimeline`, `InstallationBlock`, `KeyboardTable` (see [Keyboard interactions](#keyboard-interactions) until #5115 merges), and `link`.
- Inline HTML: `a`, `abbr`, `b`, `br`, `code`, `del`, `em`, `i`, `img`, `kbd`, `mark`, `s`, `small`, `span`, `strong`, `sub`, `sup`, and `time`.

There's no callout, tabs, or details component.
Blockquotes, GitHub tables, and `<kbd>` survive the export.
Demo source is inlined in the Markdown, so it has to read well on its own.

## Demos

### What a demo shows

The docs authoring guide's [demo rules](../.github/docs-authoring.md#demos-and-snippets) apply, and Base UI adds these:

- A demo uses native elements around the component, not other Base UI components, unless the combination is the point, such as opening a dialog from a menu, or the other component provides behavior the demo needs, such as a button that stays focusable while disabled.
- Dialogs, drawers, and popovers have a visible close control, not only <kbd>Esc</kbd>.
  Other popups follow their hero demo: a tooltip holds no controls, and a menu closes when an item is chosen.
  A popup that closes on its own after a moment, such as a short confirmation, needs no close control.
- The labels and status text a demo needs are written in the demo, so readers see what to translate.
  A string prop isn't passed at its default value.
- A demo uses the dedicated part, such as `Autocomplete.InputGroup` or `Select.Label`, rather than a plain element.
- Highlighted items are styled with `[data-highlighted]`, not `:focus`.
- A demo styles only the data attributes the part renders, and doesn't invent `data-*` attributes that look like Base UI's.
- An element that assistive technology can't reach has no accessible name, and an element is labeled only while it has the role the label describes.
- Edge cases, stress tests, and combinations go in experiments, at the same level of polish.

### Structure

```text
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

- A new demo has a CSS Modules variant and a Tailwind variant.
  `createDemoWithVariants` is the only wrapper in use; `createDemo` is legacy.
- The export is `Demo<ComponentPascal><FolderPascal>`: `DemoSliderSteps` in `slider/demos/steps`.
- Helper files, such as `data.ts`, icons, and hooks, sit next to `index.tsx` and are imported relatively, so the demo still works when opened in CodeSandbox or StackBlitz.
  Long data arrays go in their own file.
- CSS shared across a page's demos can live in `demos/_index.module.css`.

### Code style

- `import * as React from 'react';` and `React.useState`.
  Base UI is imported per component: `import { Dialog } from '@base-ui/react/dialog';`.
- `'use client';` is on line 1 when the demo uses state, effects, handlers, render functions, or a module-level `createHandle()`.
- The component is `export default function ExampleDialog()`.
- `React.Fragment`, not `<>`.
- Handlers are named `handle…`: `const handleOpenChange = (open: boolean, eventDetails: Dialog.Root.ChangeEventDetails) => {…}`.
- `eventDetails` is never destructured: name it and read `eventDetails.reason`.
  Destructuring the value argument is fine.
- Icons are local function components at the end of the file, copied from `docs/src/icons/`, with no icon library.
- Controlled state appears in examples that teach it, and where the component has no uncontrolled form.

### Styling

- Demos match the hero and the sibling components' demos: same spacing, group label style, and sizes.
  They add no styling beyond the layout the example needs.
- The code shown is exactly what renders, so a demo shows its full styles or none: partial styles are inaccurate.
- **CSS Modules:** raw color values from the `@theme` block in `docs/src/css/index.css`, which stylelint enforces; one PascalCase class per part (`.Root`, `.Popup`); nested `&[data-checked]` and `&:focus-visible`; dark mode through `@media (prefers-color-scheme: dark)` inside each rule; physical properties, as in the other demos.
- **Tailwind:** utility classes inline, with `dark:` and `data-checked:` variants.
  Tailwind v4's `translate-*` and `scale-*` set the `translate` and `scale` properties, so transition those, not `transform`.
- **Both variants match:** same parts, same fixes, same animations.
  A change to one is a change to both.
- Animated demos respect `prefers-reduced-motion` by dropping the movement and keeping the opacity.
- Demos work in dark mode.
- A CSS variable that may be unset gets a fallback with a unit: `var(--x, 0px)`.
- With `user-select: none`, also add `-webkit-user-select: none`.

## Snippets

- Every fence has a language and a title: ` ```tsx title="Using aria-label to label a listbox" `.
  Titles are sentence-case descriptions, `Anatomy`, or a file name in handbook pages.
- The language is `tsx` when the snippet has types, `jsx` otherwise, `css` for styles, and `bash` for commands.
- Elided code is `{/* ... */}` or `...`, and `className` and attributes that aren't the point, such as `aria-hidden`, are left out.
- Key lines are marked with `{/* @highlight */}` or `// @highlight` for the next line (inside JSX props, `// @highlight`), `// @highlight-start` and `// @highlight-end` for a range, and `// @highlight-text "a"` for part of a line.
  Check that the markers still highlight after an edit.
- Prettier formats code inside fences; add `{/* prettier-ignore */}` to keep a layout you need.

## Public JSDoc

`pnpm docs:api` turns JSDoc into the API reference tables and `types.md`, which also feed the Markdown export.
This covers part descriptions, props, State fields, data attributes, CSS variables, event details, hooks, and functions.
Paths are relative to `packages/react/src/`.

### What goes in

The JSDoc holds the full contract, including when a part is hidden from assistive technology or isn't focusable, and how a part differs from a part with the same name in a sibling component.
When it matters to the developer that a part is hidden from assistive technology, say so in those words, without naming the attribute.

### Shapes

**Part:**

```ts
/**
 * Groups all parts of the accordion.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Accordion](https://base-ui.com/react/components/accordion)
 */
```

A part that renders nothing says "Doesn't render its own HTML element."
The `Documentation:` line is stripped from the site but shows in editors; update it when a page is renamed.

**Boolean prop:** "Whether…".
"Whether to <verb>…" is for opt-in behavior and "Whether the <noun>…" for state: "Whether multiple items can be open at the same time."
Not "If `true`", "When `true`", or "Determines if".

**Event handler (an `on…` prop, or an `on…` option of a function):**

- "Event handler called when…".
- `onOpenChange`: "Event handler called when the dialog is opened or closed."
- `onOpenChangeComplete`: "Event handler called after any animations complete when the dialog is opened or closed."
- When the behavior depends on the reason, list the reasons: ``- `'input-change'` for …``.
- Parameter names show in the Type column, so name them like the siblings do (`highlightedValue`).

**Other function props**, such as getters, predicates, formatters, and render callbacks, say what the function returns and how the component uses it, as Select's `isItemEqualToValue` and Slider's `getAriaLabel` do.

**Controlled and uncontrolled pairs:**

- Uncontrolled: "Whether the dialog is initially open.", then on its own line, "To render a controlled dialog, use the `open` prop instead."
- Controlled: "The controlled value of…", then "To render an uncontrolled…, use the `defaultValue` prop instead."

**Data attributes**, in `<Part>DataAttributes.ts`:

- A presence attribute: "Present when the item is selected.", with no `@type`.
- A value attribute: "Indicates…" plus `@type {'top' | 'bottom'}`.
  Without `@type`, the table prints `-`.
- Field states end with "(when wrapped in Field.Root)".
- Every attribute the part renders for styling is declared and its enum exported, including those another part sets on it from code (search for `setAttribute`, `toggleAttribute`, and `style.setProperty`).
  Markers the component only queries internally stay undeclared.
  When several things set an attribute, the description names them all: a `data-highlighted` set by both focus and the pointer says so.
  Attributes the part no longer renders are removed.
- Declaring an attribute that isn't declared yet adds public API, so outside a pull request that adds the attribute, ask first.
- Reuse the existing sentences: `data-open`, `data-closed`, `data-disabled`, `data-starting-style` ("begins animating in"), `data-ending-style` ("is animating out"), `data-side`.

**CSS variables**, in `<Part>CssVars.ts`: a noun phrase plus an `@type`.
A missing `@type` renders an empty cell.
An existing `@type` stays as it is, even `{CSS length}`, which renders as "CSS": that's a generator issue to report, not to work around.

**State fields** are documented like props.
The reference prints them in a code block, tags included.

**Event details:** shared members are documented once in `internals/createBaseUIEventDetails.ts`.
A new member needs a description and property syntax, so it renders inline.

### House sentences

Reuse these when the prop has the same purpose, changing only the noun:

| Prop                 | Sentence                                                                                          |
| :------------------- | :------------------------------------------------------------------------------------------------ |
| `disabled`           | "Whether the component should ignore user interaction."                                           |
| `name`               | "Identifies the field when a form is submitted."                                                  |
| `form`               | "Identifies the form that owns the hidden input. Useful when the X is rendered outside the form." |
| `container`          | "A parent element to render the portal element into."                                             |
| portal `keepMounted` | "Whether to keep the portal mounted in the DOM while the popup is hidden."                        |
| `delay`              | "How long to wait before… Specified in milliseconds."                                             |

For anything else, copy the wording of the sibling component's prop with the same goal.
When that wording breaks a rule, such as "Determines if" or a function name outside code, write the fixed sentence and propose the same fix for the sibling in the pull request.

### Tags

| Tag                  | Use                                                                                                                                                                                              |
| :------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@default`           | Static literal defaults only: `@default false`, `@default 'horizontal'`. Not on controlled props, computed defaults ("Defaults to the user's runtime locale." in prose), `null`, or `undefined`. |
| `@type`              | Data attributes and CSS variables.                                                                                                                                                               |
| `@example`           | A fenced `tsx` block, rendered on the site.                                                                                                                                                      |
| `@param`, `@returns` | Functions and hooks.                                                                                                                                                                             |
| `@internal`          | Keeps an export out of the docs.                                                                                                                                                                 |
| `@ignore`            | Hides a prop from the table. With `@deprecated This prop has no effect on X.` for an inherited prop that doesn't apply.                                                                          |
| `@deprecated`        | Not rendered, so say it in the text too: "Deprecated following the [link](url) to…". Deprecate only once a migration target exists.                                                              |
| `@see`               | Not rendered.                                                                                                                                                                                    |

A non-native default, such as `autoComplete="current-password"`, is a declared prop with `@default`, so it shows in the table instead of a usage guideline.

### Style

- Each sentence ends with a period.
- Parts are written as tags: `` `<Select.Item>` ``.
  The component is a lowercase noun: "the preview card".
- Links are rare Markdown links with absolute URLs, to base-ui.com pages or to MDN for platform features and ARIA attributes.
  `{@link X}` only works when X is on the same page.
- `className`, `style`, and `render` come from `BaseUIComponentProps`, so they're never redeclared.

### Tooling

- `pnpm docs:api` runs after any JSDoc change, and the regenerated `types.md` is committed.
  CI ("Validating Docs") fails when it's stale.
- Read the regenerated rows: the Type column is documentation too.
  The generator drops `readonly`, so say "Treat it as read-only." in the text when it matters.
- Members of a named parameter type, such as an options object, aren't rendered.
  When users need them, explain them on the page.
- Namespaced types need flat exports named after the namespace path (`ListboxPreviewRootState`) for the reference to show the right names.
- New error messages follow the error rules in [AGENTS.md](../AGENTS.md#errors).

## Generated files

Never edit these by hand:

- `types.md` next to each page, generated by `pnpm docs:api`.
- Anything below the autogenerated marker in index pages, such as `components/page.mdx`.
  Above it, only the order, titles, and `[Tag]`s change.
- `docs/public/react/**` and `llms.txt`.
- Release notes, generated by `pnpm release:changelog:docs`.

## Checks

| When                                                           | Run                                                                                 |
| :------------------------------------------------------------- | :---------------------------------------------------------------------------------- |
| Any JSDoc or prop change                                       | `pnpm docs:api`, and commit the regenerated `types.md`                              |
| Adding, removing, or renaming a heading, Subtitle, or keywords | `pnpm docs:validate "(docs)/react/components"`, or the section you changed          |
| New JSX in a page, a new page, or moved headings               | `pnpm docs:build`, which generates the Markdown export and checks links and anchors |
| Any docs change                                                | `pnpm prettier`, `pnpm eslint` (remark-lint on MDX), and `pnpm valelint`            |
| Demo changes                                                   | `pnpm typescript` and `pnpm stylelint`                                              |
| Shared JSDoc wording (Accordion, DirectionProvider tables)     | `pnpm test:jsdom mdxToMarkdown --no-watch`, then `-u` to update the snapshot        |

Vale fails CI on errors, and `pnpm vale:fix` fixes some of them.
remark-lint wants ATX headings in sentence case, with no trailing punctuation and no skipped levels, a language on every code fence (`bash`, not `sh`), and straight quotes: the site renders typographic ones.

The tools don't catch everything:

- No prose line outside code fences has Base UI with an ordinary space.
- Code inside MDX fences isn't typechecked or linted, so check snippets against the current API by hand.
- Look at the page in `pnpm docs:dev` (port 3005) or the deploy preview, in light and dark mode, and open "View as Markdown" when you changed the structure.
- Starting `pnpm docs:dev` writes an untracked `docs/AGENTS.md`; don't commit it.

## Not settled yet

These are open.
Follow the latest sibling page, and say in the pull request which choice you made, instead of writing a rule.

- **What the hero demo is for:** the simplest use of the component, or its range (discussed on #5115).
- **Server Component guidance:** no page has it, and whether it gets a section is open (#5115).
- **CSS notes in feature examples:** whether an example explains the CSS it needs.
  Don't add CSS prose.
