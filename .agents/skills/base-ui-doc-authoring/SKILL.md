---
name: base-ui-doc-authoring
description: 'How to write Base UI documentation. Use whenever you write, edit or review docs content: a page.mdx under docs/src/app/(docs)/, a docs demo, a handbook page, or public JSDoc in packages/react/src or packages/utils/src that the API reference renders (part, prop, State, data attribute, CSS variable, event details, hook or function descriptions). Also use when a code change makes existing docs or JSDoc stale. Not for experiments, code comments or generated release notes.'
---

# Base UI doc authoring

The docs are read by developers wiring a component into their app, and by agents. Every page is also exported to markdown, shipped in the npm package and listed in `llms.txt`, so the same text serves both. Write for the developer: a page explains how to use a component in an app, not how the component works inside.

## Workflow

1. **Open the reference pages first.** Before writing, read the closest existing pages and copy their structure, wording, level of detail, and what they leave out. Sibling components must read the same. If a section, sentence shape or demo has no equivalent on any other page, assume it doesn't belong.
2. **Write**, following the rules below and the reference file for what you're touching:
   - [references/pages.md](references/pages.md): page skeleton and each section, Keyboard interactions, preview status, what MDX the export accepts.
   - [references/writing.md](references/writing.md): voice, terms, how to write parts, props, keys and links, lint rules.
   - [references/demos.md](references/demos.md): demos and code snippets.
   - [references/jsdoc.md](references/jsdoc.md): public JSDoc and the generated API reference.
3. **Cut.** Go through every sentence on the page, including the ones you didn't rewrite, and each clause in it. Ask whether a developer would do something differently after reading it, and whether it covers a common use. If not, delete it, or move it to a code comment when it records a decision. Where the page names a prop or attribute, open its JSDoc and delete what the page repeats: value formats, defaults, conditions. Then read the page top to bottom as a newcomer: each concept should be introduced before the first example that relies on it.
4. **Run the checks** below and look at the rendered page.
5. **Report** what you couldn't settle (see [Not settled yet](#not-settled-yet), or a conflict between sibling pages) instead of inventing a convention, and the restructures you'd propose.

On an existing page, make small fixes directly. Propose restructures first: moving, merging or removing sections, replacing a demo, adding a section type.

## Reference pages

| For                                                                                    | Copy from                          |
| -------------------------------------------------------------------------------------- | ---------------------------------- |
| Anatomy with groups, a concept h2 before Examples, introducing demos, `useFilter`      | Combobox                           |
| Usage guidelines that send readers to a sibling component                              | Select, Combobox, Autocomplete     |
| Accessibility guidance                                                                 | Tooltip, Combobox, Preview Card    |
| Popup examples (detached triggers, handles, animating)                                 | Dialog, Popover, Menu              |
| Form controls (labeling, native button, forms guide)                                   | Checkbox, Switch, Slider           |
| List components: items, groups, selection modes, virtualization, Keyboard interactions | Listbox (on #5115 until it merges) |
| Additional types                                                                       | Toast, Avatar                      |

## Core rules

1. **Users, not internals.** Document what a developer needs to wire the component in: which part to render, which prop to set, what their users get. Leave out how it works inside: stores, effects, focus algorithms, the order handlers run in, ARIA and HTML attributes the component manages on its own (`aria-hidden`, `inert`), why the API has its shape. Documented internals become something people rely on, and they make pages intimidating. Rationale goes in a code comment, or a blog post when it's worth telling.
2. **Parts and guarantees.** Describe behavior through the parts the developer renders, not the options or data those parts display. State what the component guarantees and what the developer should do about it, not what it leaves out or how it gets there. Write "Screen readers announce `<Toast.Title>` and `<Toast.Description>`, so put the content users need to hear in those parts", not "Screen readers announce a high priority toast from the `title` and `description` options, and other content isn't announced until users navigate to the viewport". A guarantee survives a change of implementation. An exclusion or a mechanism doesn't, and users come to rely on it.
3. **Same as the other pages.** Use the sections, headings, sentence shapes and level of detail the other pages use. Don't add a section type no other component page has (testing, error behavior, native form mechanics, framework notes) unless the component needs different treatment, and say why in the PR. Sibling pages describe a shared feature with the same sentences: the popup handle paragraph, the swipe-ignore attribute on Toast and Drawer, the Dialog and Drawer guidelines that point at each other. When you change one copy, change every copy.
4. **Short.** One idea per sentence, one or two sentences per paragraph. When something has to be added, prefer one sentence in an existing paragraph over a new section. If the page already says it, add nothing.
5. **The happy path.** Pages show the common uses of the component. Edge cases, stress tests, unusual combinations and recipes go in `docs/src/app/(private)/experiments/`. A component page can show this component with another one when that combination is a common use, after the simpler examples. Product-specific patterns don't go on component pages, where they'd read as officially supported. General composition techniques belong in the Composition handbook.
6. **Self-contained.** A reader shouldn't need another component's page to use this one. When two components share a feature, document it on both, with a demo adapted to each. Linking a sibling as an alternative is fine.
7. **Shipped features only.** Don't document, demo or hint at features cut from the release or planned as follow-ups. Don't name unreleased products. Say "a data grid", not a product name.
8. **Accurate today.** Describe what the code does now, including odd behavior that isn't changing yet. Don't describe history ("previously", "no longer", "now also"). When behavior changes, update the page, the demos, the JSDoc and the generated `types.md` in the same PR, and delete examples that only existed as workarounds.
9. **Limitations.** When a limitation changes what the developer must do (an accessibility obligation, unsupported input, a pointer-only feature), state it plainly with what to do instead. Internal trade-offs and known gaps go in a code comment and the PR's "Known issues", not on the page.
10. **One place per detail.** The page says what to do and names the part or prop. The full contract of a prop (every value, every condition, when a part is hidden from assistive technology) goes in its JSDoc, which the API reference renders. Keys go in `## Keyboard interactions`.

## Quick reference

**Page**

- Order: `# Title`, `<Subtitle>`, `<Meta>`, preview note, hero demo, `## Usage guidelines`, `## Anatomy`, concept h2s, `## Examples`, `## Keyboard interactions`, `## API reference`, hook and function h2s, `## Additional types`, `export const metadata`.
- Anatomy lists every part, nested as used, with no props and no render functions.
- An example is an h3 named after the task or prop, one or two sentences that name the prop and the part, then a demo or a snippet.
- API reference parts follow the anatomy order. Hooks and functions get their own h2 after it, never an h3.
- Use only the MDX components the markdown export accepts. Anything else breaks `docs:build`.

**Prose**

- Parts as tags in code: `` `<Tree.Group>` ``. Props as code plus "prop": the `` `multiple` `` prop. Components in plain Title Case: "Prefer Combobox".
- Keys: `<kbd>Ctrl</kbd>+<kbd>A</kbd> (<kbd>Cmd</kbd>+<kbd>A</kbd> on macOS)`, and `<kbd>Esc</kbd>`.
- "Base UI" takes a non-breaking space in page prose. Write "for example", never "e.g.". US spelling. Sentence-case headings. No "we".
- No em dashes. Use a period or a comma.

**Demos**

- The CSS Modules and Tailwind variants match, part for part, fix for fix.
- The code shown is exactly what renders, styles included.
- People and LLMs copy demos into apps: correct patterns only, following the page's own guidelines, with every control labeled.

**JSDoc**

- Booleans start with "Whether", `on…` props with "Event handler called when". Other function props say what they return and how the component uses it.
- Reuse the sibling component's sentence for the same prop or attribute, changing only the noun.
- Declare every data attribute a part renders. Value attributes get an `@type`.
- `@deprecated` and `@see` aren't rendered. Say it in the text.

## Checks

| When                                                         | Run                                                                          |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Any JSDoc or prop change                                     | `pnpm docs:api`, and commit the regenerated `types.md`                       |
| Adding, removing or renaming a heading, Subtitle or keywords | `pnpm docs:validate "(docs)/react/components"` (or the section you changed)  |
| New JSX in a page, new page, moved headings                  | `pnpm docs:build` (generates the markdown export, checks links and anchors)  |
| Any docs change                                              | `pnpm prettier`, `pnpm eslint` (remark-lint on MDX), `pnpm valelint`         |
| Demo changes                                                 | `pnpm typescript`, `pnpm stylelint`                                          |
| Shared JSDoc wording (Accordion, DirectionProvider tables)   | `pnpm test:jsdom mdxToMarkdown --no-watch`, then `-u` to update the snapshot |

After rewriting a page, check two things the tools don't catch: no prose line outside code fences has `Base UI` with a normal space, and prettier didn't split a key combination (no line ends with `+`). Code inside MDX fences isn't typechecked or linted, so check snippets against the current API by hand. Then look at the page in `pnpm docs:dev` (port 3005) or the deploy preview, in light and dark mode, and open "View as Markdown" when you changed structure.

## Not settled yet

Don't write rules for these. Follow the latest sibling page and flag the choice in the PR.

- **What the hero demo is for**: the simplest use of the component, or its range (discussed on #5115).
- **Server Component guidance**: no page has it. Whether it gets a dedicated section is open (#5115).
- **Subtitle, Meta and keywords**: #6216 proposes guidelines (longer, specific Meta descriptions; no `Base UI`, `Headless React Components` or title words in keywords). Once it merges, follow `CONTRIBUTING.md`.
- **CSS notes in feature examples**: whether an example explains the CSS it needs. Don't add CSS prose.
