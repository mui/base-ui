# Pages

Paths are relative to `docs/src/app/(docs)/react/`.

## Component page skeleton

````mdx
# Component Name

<Subtitle>A <noun phrase saying what it is>.</Subtitle>
<Meta
  name="description"
  content="A high-quality, unstyled React component name component that <does X>."
/>

> **Note:** Component Name is currently in preview. Its API may change before it becomes stable.

import { DemoComponentNameHero } from './demos/hero';

<DemoComponentNameHero />

## Usage guidelines

- **Prefer Sibling for <case>**: <what the reader loses with this component>. Use [Sibling](/react/components/sibling) instead.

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
  keywords: ['React Component Name', 'Other Name'],
};
````

Every section except Anatomy and API reference is optional. Add the preview note only for preview components. The section order is fixed: Usage guidelines, Anatomy, concept h2s, Examples, Keyboard interactions, API reference, hook and function h2s, Additional types.

## Title, Subtitle, Meta, metadata

- **h1**: the component name in Title Case with spaces, as in the components index: `# Alert Dialog`, `# OTP Field`. Utils pages use the code name: `# mergeProps`. One h1 per page.
- **Subtitle**: one noun phrase saying what the component is, starting with "A" or "An" and ending with a period: `A two-state button that can be on or off.` Around 60 characters. It's the description on the page, in the docs search and in the section index, so make it specific.
- **Meta**: on a new page, `A high-quality, unstyled React <name> component that <does X>.` Under 170 characters, which the build enforces. On an existing page, keep it (see "Not settled yet" in SKILL.md).
- **`export const metadata`** is the last thing in the file. It holds `keywords`, which only feed the docs search. See "Not settled yet" in SKILL.md for keyword and Meta guidelines.

## Hero demo

- Right after `<Meta>` (or the preview note), with no heading and no prose before it.
- Uncontrolled `default*` props when the component has them. Use a controlled value only when the component has no uncontrolled form (Progress, Meter) or the demo needs changing app data.
- Leave out performance props and explanatory comments.
- The only demo whose `index.ts` passes `{ highlightAfter: 'init', enhanceAfter: 'init' }`.

## Usage guidelines

- Bullets shaped `- **Label**: One or two sentences.`, with the colon outside the bold.
- They cover when to pick this component over a sibling, accessibility obligations that fall on the developer, and gotchas. They don't list features or setup steps.
- A guideline holds for every example on the page. Before writing "one", "always" or "never", check that no example does otherwise.
- Labels are short directives: "Prefer Select for forms", "Avoid for site navigation", "Provide an accessible name".
- When sending readers to a sibling, say what they'd lose with this component, and link the sibling by name.
- Accessibility guidance lives here. There's no separate Accessibility section. Explain a trade-off in plain words with what to do; labels such as "progressive enhancement" read as excuses.
- Guidance about a single part goes in that part's JSDoc, not here.
- Form controls open with a "Form controls must have an accessible name" bullet. Copy it from a sibling page with the same labeling mechanism, and name the label part and the part that takes `aria-label`.
- Add a "Closing animations" bullet only when the closest sibling page has one, with these words:

  ```mdx
  - **Closing animations**: The popup stays rendered until its closing animation finishes. See [JavaScript animations](/react/handbook/animation#javascript-animations) for animating it with Motion and for manual control.
  ```

- Form integration details live in the Forms handbook. Link to it from here instead of documenting it on the page.

## Anatomy

- Intro: "Import the component and assemble its parts:", or "Import the component and use it as a single part:" for single-part components.
- One ` ```jsx title="Anatomy" ` block: the import, a blank line, then the part tree from the outermost part inward, ending with `;`.
- Include every exported part, optional ones too. Providers don't count as parts here: on an existing page, keep the providers the anatomy already shows and don't add others. On a new page, show the ones the closest sibling's anatomy shows. Parts are empty and self-closing where they can be. Show groups nested the way they're used.
- No props, no render functions, no native elements or labels. Demos show those.
- When a provider changes the tree, a second block such as "Anatomy with controls" can follow, with one sentence before it.
- Where to render a provider the component needs, such as `<Toast.Provider>` near the root of the app, goes in one sentence after the block.
- New pages have no `## General usage` section, and no prose after the anatomy block other than that sentence.

## Concept sections

A concept section explains a model the API is built on, one the reader needs before any example makes sense, such as how items are identified or how the popup is positioned. It's an h2 between Anatomy and Examples with an explicit name: `## Item values`, `## Positioning`. Never a vague heading such as "Concepts". A feature is an example, even when every demo uses it. Few pages have a concept section, so add one only when a sibling page has the same one.

## Examples

- One h3 per example, in sentence case, named after the task, feature or prop: "Labeling a checkbox", "Multiple selection", "Hidden until found". Name a new demo's folder after its heading. Don't rename existing folders.
- Keep the feature's name in related headings: "Auto-scroll direction" and "Auto-scroll speed", not "Direction" and "Speed".
- h4 only splits a long example. h4s don't show in the sidebar or the quick nav.
- Open with one or two sentences in the imperative that name the prop and the part: "Add the `multiple` prop to `<Listbox.Root>` to allow multiple selections." "Use the `step` prop to …". Avoid "You can …".
- Then a demo or a snippet. Import the demo right before rendering it, with a blank line on each side. Use a snippet instead of a demo for a single prop or a pattern with no visible UI.
- Order: foundational examples first ("Labeling a X", "Typed wrapper component"), then related examples next to each other, simple before advanced. Examples where combining with another component is the point, such as opening a dialog from a menu, go last.
- An example that would only be a shortcut or a one-line variant joins its parent example.
- When a sibling page has the same example (labeling, a typed wrapper, detached triggers, animating), copy its heading and its opening sentence, changing only the component name.
- Examples describe pointer and touch behavior. Keys go in Keyboard interactions, linked with "See [Keyboard interactions](#keyboard-interactions) for the keyboard shortcuts."
- Refer to the hero as "the example at the top of this page".

## Keyboard interactions

Every component with keyboard behavior gets this section, in the format of the Listbox page (#5115). New pages have it, covering the keys the component handles itself, not what native elements already do. When you add keys to a page that doesn't have it yet, describe them where the page describes keys today.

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

- `## Keyboard interactions` after Examples, before API reference.
- A table with a Key column and a Description column, both left-aligned, inside `<KeyboardTable>` with a blank line on each side. The wrapper styles the table, and the markdown export drops it. Until #5115 merges, `<KeyboardTable>` only exists on its branch: copy its changes to `docs/src/mdx-components.tsx`, `docs/src/css/mdx-components.css` and `docs/scripts/generateLlmTxt/mdxToMarkdown.mjs` into your PR unchanged, so the branches merge cleanly.
- One row per key, or per pair of keys that do the same thing in opposite directions. Order the rows: moving focus, typeahead, selecting or activating, <kbd>Tab</kbd>, then the rows that need a prop, grouped by prop.
- **Key column:**
  - Arrow keys as symbols: <kbd>↓</kbd>, <kbd>↑</kbd>, <kbd>→</kbd>, <kbd>←</kbd>. Other keys by name, as in prose: <kbd>Home</kbd>, <kbd>Page Up</kbd>, <kbd>Esc</kbd>.
  - A spaced slash between the keys of a pair, and a spaced plus sign between the keys of a shortcut. Write each shortcut of a pair in full: `<kbd>Shift</kbd> + <kbd>↓</kbd> / <kbd>Shift</kbd> + <kbd>↑</kbd>`.
  - When macOS uses another modifier, write each platform's shortcut in full on its own line, Windows and Linux first, then macOS with a label: `<kbd>Ctrl</kbd> + <kbd>A</kbd><br /><kbd>Cmd</kbd> + <kbd>A</kbd> <small>(macOS)</small>`.
  - The column doesn't wrap. When a pair of long shortcuts makes it wide, give each shortcut its own row, as Listbox does for <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Home</kbd> and <kbd>End</kbd>.
  - Typeahead is a row whose key is "Characters".
- **Description column:**
  - Starts with a verb, without a subject, in the present tense: "Moves focus to the first or last item." A pair's row covers both keys: "next or previous", "first or last".
  - A row that only works with a prop starts with the prop: "With `multiple`, selects every item." When a prop changes what a key does, add it after the default: "Selects the focused item. With `multiple`, toggles it."
  - One sentence, two at most. Write "toggles" for adding or removing. Leave out algorithm details: where focus stops at the ends, how a range anchor is chosen, case matching, timeouts, fallbacks.
  - Use the part's word for things ("item", not "row" or "option").
- After the table, one or two sentences for what applies to several rows: how a prop changes them all ("With `multiple="opt-in"`, moving focus also moves the selection."), disabled items, and right-to-left swaps ("In right-to-left layouts, <kbd>→</kbd> and <kbd>←</kbd> swap.").
- A part with keys of its own, such as an input, gets its own table after a lead line ending in a colon: "In `<Tree.Input>`:". A sub-case of the whole component, such as items with controls, can be an h3 with its own table.

## API reference

- `## API reference`, then the types import on the next line.
- Multi-part components: one `### Part` with `<TypesX.Part />` per part, in anatomy order. Parts the anatomy doesn't show keep their current place. Single-part components: `<TypesX />` with no h3.
- No prose per part. The JSDoc renders.
- Hooks, functions and `createHandle` each get an h2 after the API reference, never an h3: the markdown export drops every h3 between the types import and the next h2. A hook or function h2 can open with one sentence, then `<TypesX.useFilter hideDescription />` so the JSDoc isn't repeated.
- `createHandle` pattern: `## createHandle`, `<TypesX.createHandle />`, `[//]: # '@exclude-table-of-contents'`, `### Handle`, `<TypesX.Handle />`.
- Additional types, only when there's something to list: `[//]: # '@exclude-table-of-contents'`, `## Additional types`, `<TypesXAdditional showAdditionalTypes={['typename']} />`. Never leave the section empty. When type links are broken, render `<TypesXAdditional />` without a heading.
- A new part needs its `### Part` entry added by hand.

## Preview and New status

- **Preview component**: the export is `XPreview`, and snippets import it as `import { XPreview as X } from '@base-ui/react/x';`. Add `[Preview]` to its entry in `components/page.mdx`, and the note `> **Note:** X is currently in preview. Its API may change before it becomes stable.` after Meta.
- **Leaving preview**: the index tag becomes `[New]` and the note goes. A later release removes `[New]`.
- **Preview feature in a stable component**: a trailing ` [Preview]` on its h2 or h3, such as `### Filtering [Preview]`, plus the same tag wherever the feature appears. h1s are never tagged.

## What MDX the markdown export accepts

`docs/scripts/generateLlmTxt/mdxToMarkdown.mjs` turns each page into markdown. Anything outside this list throws `Unknown component` and breaks `docs:build`, the deploy preview and the package preview:

- Components: `Subtitle`, `Meta`, any `Demo*`, any `Types*`, `PropsReferenceTable`, `ReleaseTimeline`, `InstallationBlock`, `KeyboardTable` (see [Keyboard interactions](#keyboard-interactions) until #5115 merges), `link`.
- Inline HTML: `a`, `abbr`, `b`, `br`, `code`, `del`, `em`, `i`, `img`, `kbd`, `mark`, `s`, `small`, `span`, `strong`, `sub`, `sup`, `time`.

There's no callout, tabs or details component. Write a caveat as a plain sentence. Blockquotes, GitHub tables and `<kbd>` survive the export. Demo source is inlined in the markdown, so it has to read well on its own.

## Handbook pages

- h1 is a single noun: "Styling", "Forms". Subtitle: "A guide to <gerund> Base UI components."
- Optional one or two sentence intro, then task or topic h2s with h3 subtopics. No Anatomy or API reference.
- Code block titles are file names: `switch.tsx`, `popover.css`.
- Keep them focused on Base UI. Third-party libraries and long walkthroughs make them long and costly to maintain.

## Generated files

Never edit these by hand:

- `types.md` next to each page (`pnpm docs:api`).
- Anything below the autogenerated marker in index pages such as `components/page.mdx`. Above it, only order, titles and `[Tag]`s change.
- `docs/public/react/**` and `llms.txt`.
- Release notes (`pnpm release:changelog:docs`).
