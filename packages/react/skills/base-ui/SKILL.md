---
name: base-ui
<<<<<<< HEAD
description: Builds React interfaces with Base UI (`@base-ui/react`), unstyled and accessible components. Covers choosing and composing components, styling them from their state, forms, animation, upgrading `@base-ui/react`, and migrating from Radix UI. Use whenever a project has `@base-ui/react` installed or the user mentions Base UI.
=======
description: Builds React interfaces with Base UI (`@base-ui/react`), unstyled and accessible components. Covers choosing and composing components, styling them from their state, forms, animation, and upgrading `@base-ui/react`. Use whenever a project has `@base-ui/react` installed or the user mentions Base UI.
>>>>>>> origin/code-infra/agent-skills
---

# Build with Base UI

Base UI is a library of unstyled React components that handle keyboard navigation, focus, dismissal, positioning and ARIA. You bring the styles.

## Read first

The docs for the installed version ship in the package, as Markdown:

1. Read the installed `@base-ui/react` version from `package.json`. Don't rely on what you remember about the API: it may be from another version.
2. Read `node_modules/@base-ui/react/docs/index.md`. It lists every page.
3. Read only the pages your task needs: the component pages (`docs/react/components/<name>.md`) and the handbook pages for what you're doing (`docs/react/handbook/styling.md`, `composition.md`, `forms.md`, `animation.md`).

The same docs are online at https://base-ui.com. Prefer the installed copy: it matches the version in the project.

## Pick your path

- **Build an interface**: follow the rules below.
- **Upgrade `@base-ui/react`**: read [references/upgrade.md](references/upgrade.md).
- **Migrate from Radix UI**: read [references/migrate-from-radix.md](references/migrate-from-radix.md).

## Rules

- **Don't hand-roll what Base UI ships.** Before writing a `role=` attribute, keyboard handler or positioning code, look for the component in `docs/index.md`. A custom listbox, menu, dialog or tooltip next to an installed `@base-ui/react` is almost always a bug.
- **Import each component from its own entry**, like `import { Menu } from '@base-ui/react/menu'`, and compose the parts as the component page's anatomy shows.
- **Change the element with `render`**, never by wrapping. `render={<MyButton />}` merges the part's props onto your component, which must forward its ref and spread its props. See `composition.md`.
- **Default or controlled.** Use `defaultValue` or `defaultOpen` to start, or `value` with `onValueChange` (`open` with `onOpenChange`) to control it. Change handlers receive `eventDetails` as their second argument, with the `reason` and a `cancel()` method. See `customization.md`.
- **Style from state.** Use the data attributes and CSS variables each component page lists, like `[data-open]`, `[data-highlighted]` or `var(--anchor-width)`, or pass `className` a function of the state. Never inline styles for state.
- **Animate with `[data-starting-style]` and `[data-ending-style]`** for enter and exit transitions. Base UI keeps popups mounted until the exit animation ends. See `animation.md`.
- **Name every control.** Use `Field.Label`, `Select.Label`, `Dialog.Title` and the other label parts, or `aria-label` when there's no visible text. `forms.md` lists the label each control needs.
- **Set up popups once per app.** Popups render in a portal: the app root needs `isolation: isolate`. Read the Set up section of `docs/react/overview/quick-start.md`.

## When you're done

1. Type-check the project and run its tests.
2. Report each command you ran with its result, and anything the docs or types got wrong or left out.

## Errors

Production builds replace Base UI error messages with a code. `docs/errors.md` has the full message for each code.
