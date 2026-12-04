---
name: base-ui-doc-authoring
description: 'How to write Base UI documentation. Use whenever you write, edit or review docs content: a page.mdx under docs/src/app/(docs)/, a docs demo, a handbook page, or public JSDoc in packages/react/src or packages/utils/src that the API reference renders (part, prop, State, data attribute, CSS variable, event details, hook or function descriptions). Also use when a code change makes existing docs or JSDoc stale. Not for experiments, code comments or generated release notes.'
---

# Base UI doc authoring

The docs are read by developers wiring a component into their app, and by agents. Every page is also exported to markdown, shipped in the npm package and listed in `llms.txt`, so the same text serves both. Write for the developer: a page explains how to use a component in an app, not how the component works inside.

## Modes

Pick a mode before you start, and name it in the PR description.

- **Add content** (the default): the PR adds or changes a feature, or fixes something specific in the docs. Write what the change needs (its example, sentences, demo and JSDoc) and update the text it makes stale. Match the page around it, even where the page doesn't follow this skill yet. Don't move, merge or add sections, don't rewrite text the change doesn't touch, and don't restyle existing demos. List what else you noticed in the PR description instead of fixing it.
- **Rework the page**: only when you're asked to rework, align or clean up a page. Apply the whole skill to the page, its demos and the component's JSDoc, and add the standard sections the page lacks (Usage guidelines, Keyboard interactions). Keep the page's sections and examples unless one breaks a rule, and fix it with the smallest move: a paragraph goes to the closest existing section or example, and an example that uses something explained later gets a link to it. Don't create a section to collect moved content, and don't split one section across several. List each restructure under "To discuss" in the PR description, so reviewers can revert one without the others.

  Ask before adding anything the page doesn't document yet, and do it only once the user agrees:
  - **New sections** other than the standard ones, concept sections included.
  - **New advice** the page doesn't give yet, such as a new usage guideline about when to use the component. Moving existing advice into Usage guidelines is part of the rework. An obligation the code puts on the developer isn't advice: state it (core rule 9).
  - **New examples or demos**, including ones a sibling page has and this page lacks, and a missing CSS Modules or Tailwind variant. Fixing an existing demo is part of the rework.
  - **New public API**: a data attribute or CSS variable that isn't declared yet, a new export, or any change to `packages/` other than JSDoc that describes existing behavior. Ask whether it belongs in this PR or a separate one.

  When you can't ask, list them as proposals in your report and the PR description instead.

When the request doesn't say, add content.

## Workflow

1. **Read the sibling pages first** (see [Sibling pages](#sibling-pages)), and copy their structure, wording, level of detail, and what they leave out. If a section, sentence shape or demo has no equivalent on any other page, assume it doesn't belong. The standard sections are the exception: they're being added to every page.
2. **Write**, following the rules below and the reference file for what you're touching:
   - [references/pages.md](references/pages.md): page skeleton and each section, Keyboard interactions, preview status, what MDX the export accepts.
   - [references/writing.md](references/writing.md): voice, terms, how to write parts, props, keys and links, lint rules.
   - [references/demos.md](references/demos.md): demos and code snippets.
   - [references/jsdoc.md](references/jsdoc.md): public JSDoc and the generated API reference.
3. **Cut.** Go through each sentence and each clause in it: every sentence on the page when reworking, the sentences you wrote and the ones they now repeat when adding content. Ask whether a developer would do something differently after reading it, and whether it covers a common use. If not, delete it, or move it to a code comment when it records a decision. Rewrite a sentence that says what the component doesn't do, or that rules things out with "only", into what the developer should do (core rule 9). This includes sentences you move. Where the page names a prop or attribute, first find what the reader needs to follow the sentence or the snippet next to it: the condition, the meaning, the default a demo relies on (core rule 10). Keep that, and what the rendered API reference doesn't show, such as the values behind a type alias. Then delete the rest of what the reference already says: value formats, defaults, edge cases. Then read the page top to bottom as a newcomer: each concept should be introduced before the first example that relies on it. When one isn't, link to where it's explained.
4. **Run the checks** below and look at the rendered page.
5. **Report** what you couldn't settle (see [Not settled yet](#not-settled-yet), or a conflict between sibling pages) instead of inventing a convention. When adding content, also list the problems you saw and left alone. When reworking, list the restructures you made.

## Sibling pages

The rules below hold for every page. For everything else, follow the component's siblings: the components that share a pattern with it, such as Dialog, Alert Dialog and Drawer, or Select, Combobox and Autocomplete. Before you document something (a section, a guideline, an example, a JSDoc sentence), find how the closest sibling documents the same thing and do the same. When no sibling covers it, look at the most recently reworked pages. When siblings disagree, follow the closest one and flag the difference in the PR. Siblings decide structure and what to document. The rules here decide wording, even where a sibling page breaks them, except in a shared paragraph (core rule 3). Don't turn what you find into a new rule in this skill.

## Core rules

1. **Users, not internals.** Document what a developer needs to wire the component in: which part to render, which prop to set, what their users get. Leave out how it works inside: stores, effects, focus algorithms, the order handlers run in, ARIA and HTML attributes the component manages on its own (`aria-hidden`, `inert`), why the API has its shape. When it matters to the developer that a part is hidden from assistive technology, its JSDoc says so in those words, without naming the attribute. Documented internals become something people rely on, and they make pages intimidating. Rationale goes in a code comment, or a blog post when it's worth telling.
2. **Parts and guarantees.** Describe behavior through the parts the developer renders, not the options or data those parts display. State what the component guarantees and what the developer should do about it, not what it leaves out or how it gets there. Write "Screen readers announce `<Dialog.Title>` and `<Dialog.Description>` when the dialog opens", not "The popup's `aria-labelledby` and `aria-describedby` point at the title and description". A guarantee can cover less than the code does today, as long as it holds for the common use. A guarantee survives a change of implementation. An exclusion or a mechanism doesn't, and users come to rely on it.
3. **Same as the other pages.** Use the sections, headings, sentence shapes and level of detail the other pages use. Don't add a section type no other component page has (testing, error behavior, native form mechanics, framework notes) unless the component needs different treatment, and say why in the PR. Sibling pages describe a shared feature with the same sentences, adapted only where the behavior differs: the popup handle paragraph, the Dialog and Drawer guidelines that point at each other. A shared paragraph is one that appears on several pages with only the component name changed. When you change one copy, change every copy. When adding content, leave a shared paragraph alone unless the change needs it. When reworking, change a shared paragraph only when it's wrong or stale, then change every copy and list the pages in the PR. Propose a rewrite for style alone in the PR instead of editing the other pages.
4. **Short.** One idea per sentence, one or two sentences per paragraph. When something has to be added, prefer one sentence in an existing paragraph over a new section. If the page already says it, add nothing.
5. **The happy path.** Pages show the common uses of the component. Edge cases, stress tests, unusual combinations and recipes go in `docs/src/app/(private)/experiments/`. A component page can show this component with another one when that combination is a common use, after the simpler examples. Product-specific patterns don't go on component pages, where they'd read as officially supported. General composition techniques belong in the Composition handbook.
6. **Self-contained.** A reader shouldn't need another component's page to use this one. When two components share a feature, document it on both, with a demo adapted to each. Linking a sibling as an alternative is fine.
7. **Shipped features only.** Don't document, demo or hint at features cut from the release or planned as follow-ups. Don't name unreleased products. Say "a data grid", not a product name.
8. **Accurate today.** Describe what the code does now, including odd behavior that isn't changing yet. Don't describe history ("previously", "no longer", "now also"). When behavior changes, update the page, the demos, the JSDoc and the generated `types.md` in the same PR, and delete examples that only existed as workarounds.
9. **Limitations.** When a limitation changes what the developer must do (an accessibility obligation, unsupported input, a pointer-only feature), lead with what to do: "Also render a `<Drawer.Trigger>`, since keyboard and screen reader users can't swipe." Name what fails only when the instruction doesn't make sense without it, and don't list everything the component leaves out. Internal trade-offs and known gaps go in a code comment and the PR's "Known issues", not on the page.
10. **One place per detail.** The page says what to do, names the part or prop, and keeps the condition or meaning the instruction depends on: "Style the trigger with the `[data-popup-open]` selector, which matches while its popup is open." The full contract of a prop (every value, defaults, edge cases, when a part is hidden from assistive technology) goes in its JSDoc, which the API reference renders. Keys go in `## Keyboard interactions`.

## Quick reference

**Page**

- Order: `# Title`, `<Subtitle>`, `<Meta>`, preview note, hero demo, `## Usage guidelines`, `## Anatomy`, concept h2s, `## Examples`, `## Keyboard interactions`, `## API reference`, hook and function h2s, `## Additional types`, `export const metadata`.
- Anatomy lists every exported part, optional ones too, nested as used, with no props and no render functions. On an existing page, keep the providers it already shows.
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
- Declare every data attribute a part renders; ask before declaring one that isn't declared yet. Value attributes get an `@type`.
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

After rewriting a page, check three things the tools don't catch: no prose line outside code fences has `Base UI` with a normal space, prettier didn't split a key combination (no line ends with `+`), and every sentence you wrote or moved that contains "only", "not" or "doesn't" still leads with what the developer should do and needs the exclusion to make sense (core rule 9). Code inside MDX fences isn't typechecked or linted, so check snippets against the current API by hand. Then look at the page in `pnpm docs:dev` (port 3005) or the deploy preview, in light and dark mode, and open "View as Markdown" when you changed structure.

## Not settled yet

Don't write rules for these. Follow the latest sibling page and flag the choice in the PR.

- **What the hero demo is for**: the simplest use of the component, or its range (discussed on #5115).
- **Server Component guidance**: no page has it. Whether it gets a dedicated section is open (#5115).
- **Meta and keywords**: keep a page's existing ones unless the PR is about them. #6216 proposes guidelines (longer, specific Meta descriptions; no `Base UI`, `Headless React Components` or title words in keywords). Once it merges, follow `CONTRIBUTING.md`.
- **CSS notes in feature examples**: whether an example explains the CSS it needs. Don't add CSS prose.
