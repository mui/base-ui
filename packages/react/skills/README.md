# Base UI agent skills

Skills for people who build with Base UI. Skills for working on this repository (review, release) live in `.agents/skills/`, are marked `metadata.internal: true`, and are never published.

## Layout

```text
packages/react/skills/           # plugin root, copied into @base-ui/react on build
├── <skill-name>/SKILL.md        # one folder per skill
├── .claude-plugin/plugin.json   # Claude Code plugin manifest
├── .codex-plugin/plugin.json    # Codex plugin manifest
└── assets/logo.svg
.claude-plugin/marketplace.json  # Claude Code marketplace, points here
.agents/plugins/marketplace.json # generic agent marketplace, points here
skills.sh.json                   # tells `npx skills add` to look here
```

## Distribution

This folder is the single source for every channel:

- **npm:** copied into `@base-ui/react` at `skills/`. `npx skills experimental_sync` links it from `node_modules`, so the skill matches the installed version.
- **`skills` CLI:** `npx skills add mui/base-ui` installs from the default branch (latest).
- **Plugin marketplaces:** `claude plugin marketplace add mui/base-ui`, then `claude plugin install base-ui@base-ui`. Codex reads `.agents/plugins/marketplace.json`. Also installs from the default branch.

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

1. Create `<kebab-case-name>/SKILL.md` in this folder with `name` and `description` frontmatter.
2. Add `./<kebab-case-name>` to `skills` in `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json`.
