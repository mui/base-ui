# Upgrade `@base-ui/react`

1. Note the installed version from `package.json` and the lockfile.
2. Upgrade `@base-ui/react` with the project's package manager. If a release-age policy blocks the install, stop and ask the user instead of changing it.
3. List the release notes between the old and the new version in `node_modules/@base-ui/react/docs/index.md` (`docs/react/overview/releases/v<x>-<y>-<z>.md`), and read each one, oldest first.
4. Collect every breaking change and deprecation that names a component, part, prop, data attribute or CSS variable. For each one, search the project for it and apply the change. Check the component page for the current API rather than guessing from the release note.
5. Type-check and run the tests. Fix what fails before moving on.
6. Report what changed in the project, release by release, and anything the release notes didn't explain.
