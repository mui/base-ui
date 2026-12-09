---
name: base-ui-doc-rework
description: 'Rework an existing Base UI docs page as a whole: align the page, its demos and the component JSDoc with base-ui-doc-authoring, add the standard sections it lacks, and restructure it with the smallest moves. Use only when the user runs /base-ui-doc-rework or $base-ui-doc-rework. Docs that ship with a feature or a fix use base-ui-doc-authoring instead.'
argument-hint: '<component or page>'
disable-model-invocation: true
---

# Base UI doc rework

Rework an existing docs page as a whole: the page, its demos and the component's JSDoc. This skill sets the scope of the rework. Every writing rule lives in `base-ui-doc-authoring`.

Before you start, read `.agents/skills/base-ui-doc-authoring/SKILL.md` completely and follow it with the changes below. The scope here replaces its Scope section. When the user didn't name a page, ask which one.

## Scope

Apply the whole authoring skill to the page, its demos and the component's JSDoc, including the text the page already has. Say in the PR description that the PR reworks the page, so reviewers and `/base-ui-review` check the whole page.

- **Standard sections.** Add Usage guidelines and Keyboard interactions when the page lacks them, and turn a Keyboard interactions list into the table in `references/pages.md`. Keyboard interactions covers the keys the component handles itself, not what native elements already do.
- **Smallest moves.** Keep the page's sections and examples unless one breaks a rule, and fix it with the smallest move: a paragraph goes to the closest existing section or example, and an example that uses something explained later gets a link to it. Don't create a section to collect moved content, and don't split one section across several.
- **General usage.** A reworked page has no `## General usage` section, and no prose after the anatomy block other than the sentence about where to render a provider. Move that content to where it belongs: setup after the anatomy block, keys to Keyboard interactions, the rest to the closest related example. When no example fits, propose a new one instead of creating it.
- **Features before Examples.** When the sections before `## Examples` document features, make them the first examples by moving the `## Examples` heading above them.
- **Shared paragraphs.** Change a shared paragraph when it's wrong or stale, even if nothing else on the page needs it. Change every copy and list the pages in the PR, as core rule 3 says. A rewrite for style alone stays a proposal.
- **Demos.** Apply "What a demo shows" from the authoring skill's `references/demos.md` to every demo on the page: a reader copies a wrong pattern whether it's new or old. "Code style" and "Styling" still apply only to the code you change. Leave placeholder content that only describes the component alone, and don't invent a new scenario to replace it.

## Ask first

Ask before adding anything the page doesn't document yet, and do it only once the user agrees:

- **New sections** other than the standard ones, concept sections included.
- **New advice** the page doesn't give yet, such as a new usage guideline about when to use the component. Moving existing advice into Usage guidelines is part of the rework. An obligation the code puts on the developer isn't advice: state it (core rule 9).
- **New examples or demos**, including ones a sibling page has and this page lacks, and a missing CSS Modules or Tailwind variant. Fixing an existing demo is part of the rework.
- **New public API**: a data attribute or CSS variable that isn't declared yet, a new export, or any change to `packages/` other than JSDoc that describes existing behavior. Ask whether it belongs in this PR or a separate one.

When you can't ask, list them as proposals in your report and the PR description instead.

## Workflow changes

- **Cut** (step 3): go through every sentence on the page, not only the ones you wrote.
- **Report** (step 5): list each restructure under "To discuss" in the PR description, so reviewers can revert one without the others. Also list the proposals still waiting for an answer.
