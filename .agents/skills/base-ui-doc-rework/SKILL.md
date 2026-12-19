---
name: base-ui-doc-rework
description: 'Rework an existing Base UI docs page as a whole: align the page, its demos and the component JSDoc with the docs guides, add the standard sections it lacks, and restructure it with the smallest moves. Use only when the user runs /base-ui-doc-rework or $base-ui-doc-rework. Docs that ship with a feature or a fix follow the guides that AGENTS.md lists, without this skill.'
argument-hint: '<component or page>'
disable-model-invocation: true
---

# Base UI doc rework

Rework an existing docs page as a whole: the page, its demos and the component's JSDoc. The writing rules live in three guides. This skill sets the scope and the steps of a rework.

Before you start, read these completely:

- `.github/writing-style.md`
- `.github/docs-authoring.md`
- `docs/AUTHORING.md`

When the user didn't name a page, ask which one.

## Scope

Apply the guides to the page, its demos and the component's JSDoc, including the text the page already has. This scope replaces "Editing an existing page" in `.github/docs-authoring.md`. Say in the PR description that the PR reworks the page, so reviewers and `/base-ui-review` check the whole page.

- **Standard sections.** Add Usage guidelines and Keyboard interactions when the page lacks them, and turn a Keyboard interactions list into the table from `docs/AUTHORING.md`. Keyboard interactions covers the keys the component handles itself, not what native elements already do.
- **Smallest moves.** Keep the page's sections and examples unless one breaks a rule, and fix it with the smallest move: a paragraph goes to the closest existing section or example, and the first example that uses something explained later gets a link to it. When the page says something twice, keep the copy next to the demo that shows it. Don't create a section to collect moved content, and don't split one section across several.
- **General usage.** A reworked page has no `## General usage` section, and no prose after the anatomy block other than the sentence about where to render a provider. Move that content to where it belongs: setup after the anatomy block, keys to Keyboard interactions, the rest to the closest related example. When no example fits, propose a new one instead of creating it, and keep the content in the closest example meanwhile.
- **Features before Examples.** When the sections before `## Examples` document features, make them the first examples by moving the `## Examples` heading above them.
- **Shared text.** Fix every shared paragraph on the page that is wrong, stale or breaks a rule in the guides, even if nothing else on the page needs it, and change every copy on the other pages. Do the same for JSDoc the component shares with its siblings, such as an inherited type, a handle, or a house sentence they copy, even when the fix changes their API reference. JSDoc that every component inherits, such as the props from `BaseUIComponentProps`, stays a proposal. Removing information from shared text also stays a proposal: rewording it is a fix, cutting it isn't. List the pages and components you changed in the PR. This replaces the sentences in `docs/AUTHORING.md` that say to propose the same fix for the sibling. A rewrite for style alone, which no rule asks for, stays a proposal.
- **Meta and keywords.** Rewrite them with the description and keyword rules in `.github/docs-authoring.md`, as `docs/AUTHORING.md` says for reworks.
- **Demos.** Apply the demo rules of both docs guides ("Demos and snippets" in `.github/docs-authoring.md` and "What a demo shows" in `docs/AUTHORING.md`) to every demo on the page: a reader copies a wrong pattern whether it's new or old. "Code style" and "Styling" in `docs/AUTHORING.md` still apply only to the code you change. Leave placeholder content that only describes the component alone, and don't invent a new scenario to replace it.

## Ask first

Ask before adding anything the page doesn't document yet, and do it only once the user agrees:

- **New sections** other than the standard ones, concept sections included.
- **New advice** the page doesn't give yet, such as a new usage guideline about when to use the component. Moving existing advice into Usage guidelines is part of the rework. An obligation the code puts on the developer isn't advice: state it, as "Limitations lead with what to do" in `.github/docs-authoring.md` says.
- **New examples or demos**, including ones a sibling page has and this page lacks, and a missing CSS Modules or Tailwind variant. Fixing an existing demo is part of the rework.
- **New public API**: a data attribute or CSS variable that isn't declared yet, a new export, or any change to `packages/` other than JSDoc that describes existing behavior. Ask whether it belongs in this PR or a separate one.

When you can't ask, list them as proposals in your report and the PR description instead.

## Steps

1. **Read** the closest sibling pages (see "Sibling pages" in `docs/AUTHORING.md`), then the page, its demos and the component's JSDoc.
2. **Rework** the page, its demos and its JSDoc within the scope above.
3. **Cut.** Go through every sentence on the page, not only the ones you wrote, with "Before you finish" in `.github/docs-authoring.md`. Where the page names a prop or attribute, keep what the reader needs to follow the sentence or the snippet next to it, and delete what the API reference already says. In shared text, list the cuts as proposals instead.
4. **Check.** Run the checks in `docs/AUTHORING.md` and look at the rendered page.
5. **Report.** In the PR description, list each restructure under "To discuss", so reviewers can revert one without the others. Also list the proposals still waiting for an answer, what you couldn't settle (a "Not settled yet" topic in `docs/AUTHORING.md`, or sibling pages that disagree), and the problems you saw and left alone.
