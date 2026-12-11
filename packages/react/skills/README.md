# Base UI agent skills

Skills for people who build with Base UI. Skills for working on this repository (review, release) live in `.agents/skills/`, are marked `metadata.internal: true`, and are never published.

## Layout

```text
packages/react/skills/       # copied into @base-ui/react on build
└── <skill-name>/SKILL.md    # one folder per skill
skills.sh.json               # tells `npx skills add` to look in packages/react/skills
```

## Distribution

- **npm:** copied into `@base-ui/react` at `skills/`. `npx skills sync` links it from `node_modules` into the project's agent folders (`.agents/skills/`, `.claude/skills/`, …), so the skill matches the installed version.
- **`skills` CLI:** `npx skills add mui/base-ui` installs from the default branch, which can be ahead of the latest release.

## Guidelines

Use skills for:

- Multi-step workflows: setting up and composing components, upgrades between versions.
- Fix guides that runtime error codes link to.
- Pointing the agent to the right bundled doc for a task (`node_modules/@base-ui/react/docs/…`), instead of repeating its content.

Don't use skills for:

- API reference or anything version-specific: that belongs in the docs, which ship with the package. Skills installed from GitHub are the latest version, not the installed one.
- Styling guidance or styled examples.
- MCP configuration.

How to write them:

- Work at any installed version: read the installed version from `package.json` first, then use that version's docs in `node_modules`.
- Link to the docs instead of copying them, so skills don't drift.
- Write the `description` around when to use the skill, so agents actually invoke it.

## Adding a skill

Create `<kebab-case-name>/SKILL.md` in this folder with `name` and `description` frontmatter. Both channels pick it up without a manifest entry.
