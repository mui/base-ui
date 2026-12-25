<!-- Copied from mui/mui-public#2188 (0bd7d96), with the changes Base UI proposes there. Replace it with a link to mui-public once that pull request merges. -->

# Docs authoring

How to write the docs of MUI products: docs pages, demos, and the public JSDoc that the API reference renders.
It builds on the [writing style](./writing-style.md), which covers all prose, and is stricter where docs need it; it never contradicts it.
Like the writing style, it is written for people and agents alike, and its rules describe intent.

Each product adds a short conventions file in its own repository for what differs between products, such as:

- how components and their parts are written in prose;
- callouts, and the page skeleton;
- the first words of a boolean prop or an event handler in JSDoc;
- whether pages have a section for keyboard shortcuts, and where planned features may be mentioned.

A product file adds conventions; it doesn't relax a rule here.
When a product needs a different rule, change it here, so every product sees the difference.

## Who reads the docs

Developers building an app with the product, and the agents they work with.
Pages are also exported to Markdown for AI tools, so the same text serves both.
They want to get something done: which component to render, which prop to set, and what their users get.

## What a page documents

### Users, not internals

Document what a developer needs to use the component.
Leave out how it works inside: stores, effects, the order handlers run in, the ARIA and HTML attributes it manages on its own, and why the API has its shape.
Documented internals become something people rely on, and they make a page intimidating.
A rationale goes in a code comment, or in a blog post when it's worth telling.

### Guarantees, not mechanisms

State what the component guarantees and what the developer should do about it, not how it gets there.
Write "screen readers announce the dialog's title when it opens", not "the popup's `aria-labelledby` points at the title".
A guarantee survives a change of implementation; a mechanism doesn't.
A guarantee can cover less than the code does today, as long as it holds for the common uses.

### The common uses

Pages show how most people use the component.
Edge cases, stress tests, and unusual combinations go elsewhere, such as in experiments or tests, where they don't read as recommended patterns.

### Accurate today

Describe what the code does now, including odd behavior that isn't changing yet.
Don't describe history ("previously", "no longer", "now also"), and don't hint at planned work, such as "not supported yet", in running text.
Don't document or demo a feature cut from a release, and don't name products that aren't released yet.
When behavior changes, update the page, its demos, and the JSDoc in the same pull request, and delete the examples that only worked around the old behavior.

### Limitations lead with what to do

When a limitation changes what the developer must do, start with the instruction: "Also render a trigger, because keyboard users can't swipe."
Name what fails only when the instruction doesn't make sense without it, and don't list everything the component leaves out.
Known gaps go in the issue tracker, not on the page.

### One place per detail

A page says what to do, names the prop, and keeps the condition the instruction depends on.
The full contract of a prop, with every value, its default, and its edge cases, lives in its JSDoc, which the API reference renders.
The page still says what the API reference doesn't show, such as the values behind a type alias.
When a page has a section for keyboard shortcuts, they all live there, not scattered through the examples.

### Match the sibling pages

Before writing, read the pages of components that share a pattern with this one, and use their sections, sentence shapes, and level of detail.
A paragraph that appears on several pages with only the component name changed stays identical where the components behave the same.
When you change one copy, change every copy the change applies to, and let a copy differ only where its component behaves differently.
List the pages you changed in the pull request.
A rewrite for style alone touches every copy, so propose it instead of making it.
A component's page is self-contained: when two components share a feature, document it on both, even though the detail then appears twice.

Sibling pages decide the structure and what to document; this guide decides the wording, even where a sibling breaks it.
When siblings disagree, follow the closest one and say so in the pull request.
Don't add a kind of section that no other page has unless the component needs it, and say why in the pull request.

## Sentences and paragraphs

- **One idea per sentence.**
  Split a sentence over about 25 words, or one that chains a cause and its effect with ", so".
- **One to three sentences per paragraph.**
  When something has to be added, prefer a sentence in an existing paragraph to a new section, and add nothing the page already says.
- **Start from the reader's goal:** "To open the menu on hover, set the `openOnHover` prop on the menu's trigger."
- **State defaults with "By default"**, then say how to change them.
- **Follow a general rule with an example** that uses a real prop or component.
- **No filler and no selling:** leave out "simply", "just", "easy", "in order to", "it's important to note", "powerful", and "seamless".
- **A caveat says what to do:** the constraint, its consequence, and the fix, right after the example it belongs to.
  Use "Note that" rarely.
- **Compare with other libraries or native elements only when it helps the reader choose.**

## Terms

- Use one term per concept across a page, its JSDoc, and its sibling pages.
- Use the API's word for a thing: "item" for a list whose prop is `items`, not "row" or "option".
- Prefer the plain term to the technical one in headings and descriptions.
- Keep a feature's name in every heading about it: "Auto-scroll direction" and "Auto-scroll speed", not "Direction" and "Speed".
  The table of contents and search results show headings without the page around them.
- Name what you refer to: write the prop or method, not "this method" or "the clear button".
- Write a prop in code followed by "prop" (the `multiple` prop), and name the component that takes it.
- Write values, HTML elements, data attributes, and CSS variables in code: `true`, `'none'`, `<button>`, `data-highlighted`, `--toast-index`.

## Keys

- Put every key in `<kbd>`: <kbd>Enter</kbd>, <kbd>Space</kbd>, <kbd>Esc</kbd> (not Escape), <kbd>Tab</kbd>, <kbd>Arrow Down</kbd>.
- Join a combination with `+`: <kbd>Shift</kbd>+<kbd>Tab</kbd>.
- Write the Windows and Linux modifier first, and the macOS one in parentheses: <kbd>Ctrl</kbd>+<kbd>A</kbd> (<kbd>Cmd</kbd>+<kbd>A</kbd> on macOS).
- Clicks work the same way: <kbd>Ctrl</kbd>+click (<kbd>Cmd</kbd>+click on macOS).

## Links

- Link text is the name of the page or the heading it points to.
- Link to MDN for platform features, and to the WAI-ARIA Authoring Practices for a pattern, sparingly.

## Demos and snippets

People and agents copy demos into their apps.

- Show only correct patterns, which follow the page's own guidelines.
- Show one feature per demo, in a scenario where developers would use it, and make its effect visible compared with the default.
  Split a demo that teaches two things.
- Keep the simplest version that shows the feature: leave out props set to their default value, and controls that exist only to explain the demo.
- Put text that tells the reader what to try in a sentence above the demo, not inside it.
  A label that makes an otherwise invisible control findable is part of the UI, so it stays.
- The code shown is the code that renders.
- Import only from public packages and entry points, never from internals.
- Label every control, and hide decorative icons from assistive technology.
- Render components as elements instead of calling them as functions, and keep object and array props stable.
- Comments describe the code as it is, never why it changed or how it worked before: readers never saw the earlier version.
- A snippet shows the lines that matter and elides the rest.
  A snippet that excerpts a demo matches it, with the same formulas and guards, and doesn't repeat all of it.
  A snippet can also show what the demo doesn't, such as the controlled form of a prop the demo leaves uncontrolled.
- Check snippets in Markdown against the current API by hand: nothing type-checks them.

## Public JSDoc

The API reference renders it, and editors show it on hover.
It has the same readers as the page, and it holds the full contract of each prop.
Implementation notes go in code comments next to the code.

Start each description by saying what it is:

| Kind                      | First sentence                                 | Example                                                     |
| :------------------------ | :--------------------------------------------- | :---------------------------------------------------------- |
| Component or part         | What it does                                   | "Groups all parts of the accordion."                        |
| Prop, field, CSS variable | What the value is                              | "The maximum allowed value of the slider."                  |
| Function prop             | What it returns, and how the component uses it | "Returns the label the screen reader announces for a step." |
| Data attribute            | When it's present, or what it holds            | "Present when the item is selected."                        |
| Exported type             | What a value of this type stands for           | "A legend item that stands for one of the chart's series."  |

Booleans and event handlers follow the product's conventions file.

Then:

- **List the values of a prop that takes a few options**, one per line: "- `false`: user interaction with the rest of the document is allowed."
- **Point to a better prop when there is one:** "To render a controlled popover, use the `open` prop instead."
- **Say why someone would change the prop** when it isn't obvious.
- **Say when a value is `undefined` or `null`** in a sentence of its own.
- **Explain every term**, because readers see each description on its own.
- **Don't restate the signature**: the API reference shows the type.
- **Put a literal default in `@default`**, such as `@default false`.
  A default that is a behavior or is computed at runtime goes in the description instead: "Defaults to the user's runtime locale."
- **Reuse the sibling component's sentence** for a prop with the same purpose, changing only the noun, and keep the description about as long as the sibling's.
- **Write shared JSDoc for every component that inherits it:** a description on a base or shared props type reads correctly on each of their pages.
- **Fix every copy of a wrong description**, in every component that has it.
- **Document every public prop, field, and type**, including the fields of inline object types.

The [writing style](./writing-style.md) applies to JSDoc text too: present tense, "for example", and US spelling.

## Page description and keywords

Search engines, link previews, the docs search, and `llms.txt` use them.

**Description:**

- Say what the reader can do with the page, in one or two sentences, with the main point in the first 120 characters.
- Use the reader's words, such as "line chart", even when the page and the API say "plot".
  This is the one exception to using one term per concept, because the description is read before the page.
- Be specific to the page: name what makes it worth reading, not what any library could claim.
- Name features, not performance.
- Don't start with the page title or "This page".

**Keywords** are for the docs search, not for SEO.
A keyword helps only when it brings people who search for a word that appears in neither the title, the headings, nor the API names.

- Add other names for the topic ("Donut chart" on the pie chart page), and ideas the page covers under different words ("Pan" on the zoom page).
- Leave out words that fit every page, the page title in any form, generic terms such as "Props", and other pages' topics.

## Editing an existing page

A pull request that adds or changes a feature writes what the change needs: its example, sentences, demo, and JSDoc, and the text it makes stale.
Match the page around it, even where the page doesn't follow this guide yet.
Don't move, merge, or add sections, don't rewrite text the change doesn't touch, and don't restyle existing demos; list what else you noticed in the pull request instead.
Reviewers can then check the change itself, and pages don't churn each time someone documents a feature.

Reworking a whole page is a pull request of its own.
Its description says so, and reviewers then read the whole page, not only the changed lines.

## Before you finish

- Read every sentence you wrote and ask whether a developer would do something differently after reading it.
  If not, delete it.
- Reread each sentence that rules something out, with words such as "only", "not", "doesn't", "can't", or "never": it leads with what the developer should do, and keeps the exclusion only when the instruction needs it.
- Read the page from the top as a newcomer: each concept comes before the first example that relies on it.
- Look at the rendered page, not only the source.
- List in the pull request what you couldn't settle, such as sibling pages that disagree, instead of inventing a convention.
