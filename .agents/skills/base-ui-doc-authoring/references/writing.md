# Writing

## Voice

- Address the reader as "you" and give instructions in the imperative. No "we", "our" or "I".
- Present tense. Avoid "will".
- Short sentences, one idea each. Split anything over about 30 words. Paragraphs of one or two sentences.
- Plain words. No filler ("simply", "just", "easy", "in order to", "it's important to note") and no selling ("powerful", "seamless", "robust").
- Say what happens, not how it feels: name the prop, the element, the key, the outcome.
- Contractions are fine.
- No comparisons with other libraries or native elements unless the reader needs them to choose.
- No em dashes. Use a period or a comma.
- Use the Oxford comma.

## Terms

- One term per concept across the page, its JSDoc and sibling pages: "typeahead" (not "keyboard text navigation"), "labeling" (not "labelling"), "popup", "trigger", "anchor", "positioner". `GLOSSARY.md` at the repository root lists the shared terms and the words to avoid.
- Use the part's word for the thing: "item" on a list whose part is `Item`, not "row" or "option".
- Name things by what the developer does with them, not by how they work. A technical term such as "displacement" or "treegrid" doesn't belong in part names, headings or descriptions when a plain one exists.
- Name what you refer to: write the prop, method or part, not "this method" or "the clear button".
- Keep a feature's name in every heading and sentence about it.

## Writing parts, props and values

| Thing                          | Write                            | Example                                                   |
| ------------------------------ | -------------------------------- | --------------------------------------------------------- |
| A part                         | Tag in code                      | "on `<Slider.Root>`"                                      |
| A function on the namespace    | Call form in code                | "`Listbox.createItems()`"                                 |
| A method                       | Call form in code                | "the `add()` method"                                      |
| An option of a function        | Code plus "option"               | "the `priority` option of `add()`"                        |
| A prop                         | Code plus "prop"                 | "the `multiple` prop"                                     |
| A prop with a value            | Code                             | "`nativeButton={false}`", "`multiple="opt-in"`"           |
| A literal value                | Code                             | "`true`", "`null`", "`'none'`"                            |
| An HTML element                | Tag in code                      | "renders a `<span>` element"                              |
| A data attribute               | Code, as a selector when styling | "`data-highlighted`", "the `[data-highlighted]` selector" |
| A CSS variable                 | Code                             | "the `--toast-index` CSS variable"                        |
| A component                    | Plain Title Case                 | "Prefer Combobox for large lists", "Navigation Menu"      |
| The component in running prose | Lowercase noun                   | "the dialog closes"                                       |

When a sentence names a prop, it also names the part that takes it: "add the `openOnHover` prop to `<Menu.Trigger>`".

## Keys

These rules cover keys in prose. The Keyboard interactions table writes them its own way, with arrow symbols and spaced `+` signs (see [pages.md](pages.md#keyboard-interactions)).

- Every key in `<kbd>`: <kbd>Enter</kbd>, <kbd>Space</kbd>, <kbd>Esc</kbd> (not Escape), <kbd>Tab</kbd>, <kbd>Home</kbd>, <kbd>End</kbd>, <kbd>Arrow Down</kbd>, <kbd>Page Up</kbd>.
- Combinations with `+` between the keys: <kbd>Shift</kbd>+<kbd>Tab</kbd>.
- Prettier wraps lines at 100 columns and can break a combination after the `+`, which renders as "Shift+ Tab". After formatting, check that no line ends with `+`, and shorten or split the sentence if one does.
- Platform modifiers: the Windows and Linux key first, the macOS key in parentheses: `<kbd>Ctrl</kbd>+<kbd>A</kbd> (<kbd>Cmd</kbd>+<kbd>A</kbd> on macOS)`. For several keys: `<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Home</kbd> (<kbd>Cmd</kbd> instead of <kbd>Ctrl</kbd> on macOS)`.
- Clicks follow the same pattern: "<kbd>Ctrl</kbd>+click (<kbd>Cmd</kbd>+click on macOS)". Ctrl+click on macOS opens the context menu, so the macOS form matters.

## Links

- Internal links are absolute paths with no extension: `[Combobox](/react/components/combobox)`. Same-page links use the anchor: `[Labeling a select](#labeling-a-select)`.
- Link text is the component name or the heading text.
- Props aren't linked to their API table row.
- External links: MDN for platform features and types (`Intl.*`, `hidden="until-found"`), the WAI-ARIA Authoring Practices for a pattern. Use them sparingly.
- Stock phrases: "See the [forms guide](/react/handbook/forms)." "See [JavaScript animations](/react/handbook/animation#javascript-animations) for animating it with Motion and for manual control."

## Caveats

There's no callout component. A caveat is a plain sentence after the example it belongs to: the constraint, its consequence, and what to do.

- "Avoid `display: none` here: an element without a box never intersects the viewport, so `loading="lazy"` would never fetch the image."
- "Base UI does not ship these strings. Translate them together with the rest of your interface."

Use "Note that" rarely.

## Lint rules that bite

Vale (`pnpm valelint`, errors fail CI; `pnpm vale:fix` fixes some automatically):

- Brand names take a non-breaking space (U+00A0) in page prose: "Base UI", "Tailwind CSS", "CSS Modules", "Material UI". Code, code block titles and JSDoc keep a normal space; the docs build converts JSDoc. Rewriting a whole file with a write tool turns them into normal spaces, including the `'Base UI'` keyword in `metadata`. Prefer targeted edits, and type the non-breaking space in their match strings too, or the match fails. After editing, no prose line outside code fences should contain `Base UI` with a normal space.
- "for example" and "that is", never "e.g." or "i.e.".
- US spelling: "labeled", "canceled", "behavior".
- Casing: API, JavaScript, TypeScript, npm, GitHub.
- Warnings for "we", first person, "will" and a missing Oxford comma.

remark-lint (`pnpm eslint`):

- ATX headings in sentence case, with no trailing punctuation and no skipped levels.
- Every code fence has a language. Use `bash`, not `sh`.
- Straight quotes only. The site renders typographic quotes.
