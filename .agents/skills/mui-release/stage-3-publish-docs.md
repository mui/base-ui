# Stage 3 — Publish the docs

Requires stage 2 complete (packages published — docs must reference versions that exist on npm).

`pnpm docs:deploy` pushes the tip of the upstream default branch to the repo's docs deployment target — a versioned `docs-vX` branch or a dedicated docs repo/branch, mapped to the live docs domain. Force-pushing is expected. Deploys run on Netlify; follow progress on the site's Netlify dashboard. The README documents the branch scheme and URLs.

That tip is the release commit only while the merge freeze holds. Right after the push, check that the deploy branch points at the release PR's merge commit:

```bash
git ls-remote upstream <docs-branch>     # must equal the merge commit
gh pr view <number> --json mergeCommit
```

**Stage complete when:** the deploy branch points at the release merge commit, the Netlify deploy has finished, and the docs are live.

## Troubleshooting

- **The deploy branch points at an unrelated commit:** older deploy scripts push `FETCH_HEAD`, which any concurrent `git fetch` overwrites (an editor's auto-fetch, a `git pull` in another terminal). On a branch checked out with `gh pr checkout`, that leaves the PR's head in it. Push the release commit directly: `git push -f upstream <merge-commit-sha>:<docs-branch>`.
