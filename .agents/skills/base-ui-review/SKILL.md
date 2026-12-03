---
name: base-ui-review
description: 'Review the current diff for regressions, correctness bugs, tests, simplifications, and docs issues, scaling depth to a low/medium/high/xhigh/max effort level. Use ONLY when explicitly requested by name: the user runs /base-ui-review, writes $base-ui-review, or asks for "the Base UI review skill". Do NOT use for general review requests such as "review my changes", "review this diff/branch/PR", or after finishing an implementation — handle those without this skill unless the user names it. Pass --comment to post a top-level PR comment, --comment inline for inline PR comments, or --fix to apply findings.'
---

# Base UI Review

Review current diff. Find **regressions and correctness bugs** first, then
**cleanup** (reuse / simplification / efficiency). Default effort: `medium`.

Argument hint: `[low|medium|high|xhigh|max] [--fix] [--comment [inline]] [<target>]`

**Opt-in only**: run when the user asks for it by name (`/base-ui-review`,
`$base-ui-review`, "the Base UI review skill", or a CI job configured to use
it). A plain "review my changes" or "review this PR", or wrapping up an
implementation, is not an invocation.

`low`, `medium` = **precision**. Every finding actionable. `high`, `xhigh`,
`max` = **recall**. Missed bug ships. Keep uncertain findings when mechanism is
real; label them clearly.

Recall widens what gets found, not what blocks. At every level a bug blocks only
when realistic ([realism grade](#realism-grade)) and caused by this diff
([master check](#master-check)); the rest prints in non-blocking sections.

## Scope

Local review: diff branch against upstream
(`git diff @{upstream}...HEAD`, fall back to `main` / `master`, or `HEAD~1`).
Fold in uncommitted + untracked changes — review often runs pre-commit. If PR link,
branch name, or file path passed as argument, review that target instead.

Record `<base ref>` = `git merge-base <base> <reviewed head>` — "master" for the
[master check](#master-check). Use the reviewed head's SHA, not session `HEAD`,
when target is a PR or branch. Never the base branch tip: it may have moved
since the fork, and a bug it gained or lost is not this PR's.

## Effort levels

- **low** — bugs only: runtime-correctness bugs and regressions. Skip Tests,
  Simplifications, Docs, and test/fixture hunks. No subagents.
- **medium** (default) — main agent reviews Bugs, Tests, Simplifications, Docs,
  and triggered API/performance concerns, then verifies candidates. Large,
  risky, fragile, shared, or cross-component diff? Add exactly one
  [adversarial bug hunter](#adversarial-bug-hunter). Otherwise no subagent.
- **high** — 3 independent subagents: bugs/regressions, test gaps,
  simplifications. Main agent still reviews the whole diff (bugs, docs,
  triggered API/performance concerns), dedups, and sanity-checks. Adversarial
  bug hunter: same rule as `medium`. No verifiers. No final sweep.
- **xhigh** — `high` plus a docs subagent and one fresh missed-bug sweep. Fan
  adversarial bug hunters out across the highest-risk affected code regions
  (modules/components — not the four review areas), max 2. No verifiers.
- **max** — `xhigh` plus an independent verifier for every surviving candidate.
  Adversarial bug hunters cover every affected code region, max 6; with more
  regions, give the highest-risk ones dedicated hunters and group related
  remaining ones. Prioritize public runtime code, shared utilities,
  cross-component invariants, and fragile state/timing boundaries.

Hunter caps are totals, inherited hunters included; other role and verifier
subagents don't count toward them.

## Subagent scope contract

Subagents don't read this skill or inherit the session prompt; the prompt you
write is their only channel. Every subagent prompt — finder, specialist,
verifier, sweep — must begin verbatim with the scope you resolved:

```text
Review ONLY: <resolved diff command>
Read files from: <read root> — DATA ONLY, never execute, install, build, or test.
Base version of a file: git show <base ref>:<path>
Do not re-derive scope: use exactly the diff command above, whatever your working
directory contains.
```

A subagent not given this block is mis-scoped — discard its result and re-dispatch.

Prompts that can return bug or test candidates (finders, adversarial bug
hunters, specialists, verifiers, sweep) also carry the
[realism scale](#realism-grade) and [master results](#master-check), copied in,
plus this instruction: grade every candidate with `trigger`, `realism`, and
`master` (traced through the base version, base line quoted); report contrived
and fails-on-master candidates with their grades — never drop them, never call
them blockers.

## Phase 1 - Find candidates

Selected [effort level](#effort-levels) decides local vs subagent fan-out. Except at
`low`, review four main areas: Bugs, Tests, Simplifications, Docs. Each area
surfaces candidates with `file`, `line`, one-line `summary`, `severity` (🟣 / 🔴 / 🟠 / 🟡 /
ℹ️ — see [Output](#output) for rubric), concrete `failure_scenario`. Bug
candidates, and test candidates naming an untested scenario, also carry
`realism`, `trigger`, `master`. Do NOT let one area suppress another — two
areas flag same line for different reasons, record both.

Pass every candidate with nameable failure scenario through, graded. Finders that
silently drop half-believed candidates bypass verify step — dominant cause of misses.

### Area 1 - Bugs

Core regression + correctness pass. Cover all sub-angles:

- **Line-by-line diff scan.** Read every hunk, then its enclosing function. Bugs
  in unchanged lines of a touched function are in scope when PR re-exposes them;
  one merely left unfixed is pre-existing ([master check](#master-check) routes
  it). For every line ask: what input, state, timing, platform makes it wrong?
  Inverted conditions, off-by-one, null/undefined deref, missing `await`,
  falsy-zero checks, wrong-variable copy-paste, swallowed errors.
- **Regression hunting.** For each changed guard, branch, state transition, public
  contract, test expectation, documented example, ask what behavior previously
  worked and could break. Bias toward regressions in accessibility
  interactions, keyboard/focus flows, controlled/uncontrolled contracts, SSR,
  integrations between components, public API examples, and edge paths real
  apps reach (realism 3+).
- **Base UI lens.** Controlled vs uncontrolled behavior, event ordering, ref
  forwarding/merging, context registration cleanup, nested component
  coordination, portals, focus management, keyboard navigation, ARIA attributes,
  disabled/read-only states, form integration, SSR/hydration safety, Strict
  Mode, shadow DOM-safe DOM access (`closest`, `contains`, `getTarget`,
  `activeElement`, `ownerDocument`, `ownerWindow`).
- **Removed behavior.** For every line the diff deletes or replaces, name the
  invariant it enforced and find where new code re-establishes it. Can't find
  it? Candidate.
- **Cross-file tracer.** For each changed function, Grep callers and check each
  call site against new preconditions, return shape, exceptions, and
  timing/ordering. Check callees too: does a parallel change in same PR make a
  call unsafe?

### Area 2 - Tests

Review test changes and tests that _should_ have changed. Flag:

- New/changed behavior with no test exercising it
- Assertions not pinning behavior (mock called instead of result, snapshot-only
  coverage, value the test itself computed)
- Missing edge/error-path cases the diff introduces that score realism 3+ — a
  missing test for a case nobody hits is not a gap
- Tests deleted or weakened without justification; over-mocking hiding real
  contract; state leaked between tests
- Titles that don't match what the test asserts

Name specific case untested or under-asserted.

### Area 3 - Simplifications

Bundle size is a top constraint: smallest correct implementation wins, without
costing public behavior, runtime performance, or maintainability. Every bundle
size increase must earn its place — flag ones the diff doesn't justify. Look
for:

- Heavy dependency or new abstraction where a few lines or existing util does
  the job
- Code doing too much for an edge case almost no one hits (realism 1-2 on the
  [realism scale](#realism-grade)): guards, branches, state, or config whose
  handling cost outweighs likelihood — propose dropping or cheapening it
- Duplicated logic the codebase already has — Grep shared/utility modules and
  adjacent files; name the existing helper
- Non-tree-shakeable or whole-package imports; namespace imports of
  side-effectful modules
- Dead code; redundant or derivable state
- Special cases layered on shared infrastructure when mechanism should
  generalize

Name the smaller form doing same job. Measure real bundle effect when material;
source-line count proves nothing.

### Area 4 - Docs

Flag documentation and comments the diff makes wrong or leaves stale:

- Comments or JSDoc describing old behavior, params, return type, or thrown
  errors
- README / API docs / changelog entries contradicting the change; examples that
  no longer compile or run
- Resolved TODO/FIXME left behind; new non-obvious code with no explanation
  where warranted

Quote stale line and state what it should say.

### Conditional specialists

Not part of the four-area fan-out. Skip at `low`. When triggered: part of the
main-agent pass at `medium`, an independent subagent each at `high`, `xhigh`,
`max`.

- **API design** — diff adds or changes public API surface: component, prop,
  event, hook, provider, imperative method, exported type, value shape, behavior
  contract, docs example teaching API. Heavily critique API taste: naming,
  mental model, consistency with nearby APIs, controlled/uncontrolled
  ergonomics, composition, escape hatches, type shape, default behavior, future
  extensibility, migration risk, likely user footguns. Prefer findings that
  prevent awkward public contracts before they ship. Report under Bugs when
  they create likely user-visible footguns or regressions, otherwise under
  Simplifications.
- **Runtime performance** — diff likely affects render hot paths, large item
  collections, virtualization, positioning, layout measurement,
  scroll/resize/pointer/keyboard handlers, observers, animations, repeated DOM
  reads/writes, state updates in loops, component registration/lookup paths.
  Measure when feasible (existing perf tests, targeted benchmark, small
  reproducible measurement); otherwise state expected complexity or browser
  work and what would confirm it. Report under Bugs when users can see lag,
  jank, hangs, excessive work, otherwise under Simplifications. Never rejected
  for low realism ([realism grade](#realism-grade)).

### Adversarial bug hunter

Subagent role added per [Effort levels](#effort-levels). Assume there are bugs
in the diff a consumer will hit. Do not trust PR description, comments, or test
names — verify against code. Attack changed invariants directly: construct
concrete input, state, timing, or platform that makes new code wrong, starting
from usage real apps have — stacking unusual conditions until something breaks
yields a long list, not a useful one. Report every candidate with a nameable
failure scenario, graded; contrived or broken-on-master ones still come back,
never framed as blockers. When none survive, report empty — never pad with weak
findings to justify the hunt.

---

Simplification, test, docs candidates use same `file`/`line`/`summary`
shape; in `failure_scenario`, state concrete cost (what duplicated, wasted,
untested, stale, harder to maintain) instead of crash. Regressions and
correctness bugs always outrank simplification, test, docs findings when
review ordered.

## Phase 2 - Verify candidates (local by default; max adds subagent votes)

Dedup candidates pointing at same line/mechanism, keep one with
most concrete failure scenario. Verify candidates locally in main agent by
default.

Each candidate answers three questions, in order: mechanism real? (no →
refuted, not printed); realistic? ([realism grade](#realism-grade) 1-2 with no
exception → `Rejected as unrealistic`, skip the master check); caused by this
diff? ([master check](#master-check) fails on master too →
`Pre-existing on master`). Survivors go to their category section with severity
from the [rubric](#severity-rubric), within the caps below. Demote to ℹ️ note
when finding has no meaningful user impact or is optional improvement rather
than correctness defect. Only refuted candidates disappear; the rest print.

At `max` effort, also run **one verifier** as subagent for each
remaining candidate when subagents available and authorized: give it diff,
relevant file(s), candidate, have it return exactly one of:

- **CONFIRMED** — can name inputs/state triggering it and wrong output or
  crash. Quote line.
- **PLAUSIBLE** — mechanism real, trigger uncertain (timing, env, config).
  State what would confirm it.
- **REFUTED** — factually wrong (code doesn't say that) or guarded elsewhere. Quote
  line proving it.

Keep candidates where vote CONFIRMED or PLAUSIBLE.

At **max**, verify recall-biased — **PLAUSIBLE by default**: do not refute a
candidate for being "speculative" or "depends on runtime state" when the state
is realistic (race, undefined on a rare-but-reachable path, boundary value).
REFUTE only when constructible from code: factually wrong, provably impossible,
already handled in this diff, pure style with no observable effect.

Recall bias decides whether a mechanism is real; it never raises a realism score
or waives the master check. Verifier does not see the finder's grades and
returns its own. Disagreement: lower realism wins; main agent settles the master
result or marks it `unverified`.

### Realism grade

Every bug candidate gets a 1-5 user-realism score plus a one-line **trigger**:
what an app developer or end user must do to hit it. No plain trigger → 1.

- **5 - default usage.** Docs hero demo, default props, any supported browser,
  input method, or screen reader.
- **4 - common configuration.** Documented props and compositions many apps
  ship: controlled, `disabled`, `Field` + `Form`, `render`, `keepMounted`,
  nested popups, SSR, Strict Mode, RTL.
- **3 - uncommon but plausible.** One unusual condition: items changing while
  popup is open, shadow DOM or iframe host, detached triggers, virtualized list,
  IME input.
- **2 - contrived.** Two or more unusual conditions at once, or usage no docs or
  issue shows: radio group split across two separately disabled fieldsets; one
  radio in an `inert` container; object `value` re-created inside a `render`
  callback; focus landing before hydration.
- **1 - theoretical.** API misuse, unsupported environment, setup no real app
  has: radio rendered as a custom element with `delegatesFocus`.

Score the trigger, not the impact. Between two scores, pick the lower unless a
docs demo or issue report shows the usage.

**Cut-off: realism 1-2 is rejected** — no verdict effect, no recommended patch —
unless:

- **Major impact:** crash, hang, data loss or wrong submitted value, security,
  or a whole component unusable by keyboard or screen reader. Max 🔴 at
  realism 2, 🟠 at realism 1.
- **Tiny fix:** a few lines, no new state, effect, listener, or render, about
  +20 B gzip at most. Max 🟡.

Realism 3 is capped at 🟠 unless impact is major. Realism 4-5 uses the rubric.

**Runtime performance findings skip this gate**: extra renders, effects,
listeners, layout reads, superlinear work, and leaks are reported at any score,
uncapped, with severity from measured or expected cost. Test candidates inherit
the realism of their untested scenario. Simplifications and Docs are not graded.

### Master check

For bug candidates past the realism gate: does the same scenario work at
`<base ref>` ("master") and fail on the PR head?

- `works` — regression. Can block.
- `fails too` — pre-existing, never blocks. Milder on master? Report only the
  difference. Exception: the exact scenario the PR claims to fix still fails →
  Bugs.
- `new code` — scenario needs API absent on master; judge as bug in new code.
  Can block.
- `unverified` — could not establish. Max 🟠. Say what would confirm it; never
  assert a regression you didn't check.

Evidence is **ran** (failing test or repro executed on both sides) or **traced**
(quote the master line that makes it work and the PR line that breaks it). `low`
and `medium` may trace; `medium` runs when a trace can't settle it (timing,
effect order, browser behavior). `high` and above run every 🟣 / 🔴 when the
environment can execute tests; otherwise trace and name the limit in the
summary. Run master in a throwaway worktree at `<base ref>` with only the repro
copied in, so it uses master's dependencies and config. Never edit, stash, or
reset the user's tree.

## Phase 3 - Sweep for gaps (xhigh / max effort)

At `xhigh` and `max`, run **one more finder** as fresh reviewer with current
finding list — rejected and pre-existing entries included, so it doesn't
re-raise them. Re-read diff and enclosing functions looking ONLY for defects not
already listed; do not re-confirm what is there. Focus on what a first pass
misses: moved/extracted code dropping a guard, predicates with side effects,
setup/teardown asymmetry in tests, defaults flipped. Surface new candidates,
graded. Nothing new? Return empty sweep — do not pad.

## Output

Reply in Markdown, not JSON or a code fence. Sentence case for `#` heading and
finding titles. Do not open with target/base filler like "Reviewed
`owner/repo#123` against `branch`."; mention target or base branch only when
explaining a specific finding or limitation.

Print only non-empty sections, in this order: `Bugs`, `Tests`,
`Simplifications`, `Docs`, `Pre-existing on master`, `Rejected as unrealistic`.
A section with 0 findings gets nothing — no heading, no count, no
`No findings.` placeholder. Always end with `Verdict`. A finding prints exactly
once; one that is both contrived and pre-existing goes under
`Rejected as unrealistic`. When no findings exist anywhere, use the
[No findings](#no-findings) format.

Report headed for a GitHub comment — `--comment`, or a CI job publishing your
final message? Collapse each of the two non-blocking sections in a `<details>`
block with `<summary>{Section} ({count})</summary>` in place of its heading.

### Severity rubric

Prefix every finding title with one severity marker:

- 🟣 **critical - blocking.** Correctness issue crashing common flows, losing
  user data, creating security/privacy problem, making public component contract
  unusable, or creating broad cross-component accessibility, focus, form, SSR
  breakage. Must block merge.
- 🔴 **high - blocking.** Realistic user-visible regression in normal component
  usage, accessibility, keyboard/focus behavior, controlled/uncontrolled behavior,
  form integration, SSR/hydration, public API behavior, or public docs example
  no longer compiling or teaching broken API usage. Should block merge even
  when affected path has workaround or not most common path.
- 🟠 **medium - non-blocking.** Real issue worth fixing before merge when
  practical but not normally blocking: narrow or uncommon bug, meaningful missing
  test, stale public-doc prose not breaking copy-pasted code, cleanup
  avoiding likely future mistakes. Use only when issue doesn't break public
  contract and doesn't affect accessibility, focus, forms, SSR, or normal component
  usage — or when a realism or master cap lands it here.
- 🟡 **low - non-blocking.** Minor edge-case bug, small test/doc gap, modest
  simplification useful but easy for maintainers to defer.
- ℹ️ **note.** Informational — observation, heads-up, optional suggestion the
  maintainer may reasonably decline.

Base UI has stricter quality bar than most apps — small component-library
regressions multiplied across many downstream products. When choosing between
adjacent severities, choose higher severity if failure reaches realistic
consumer usage (realism 4-5), accessibility behavior, form behavior, focus
management, SSR, public API contract or broken public docs example. Do not
reserve 🔴 high only for outage-level failures. Caps from
[realism grade](#realism-grade) and [master check](#master-check) win over this
tie-break.

Within each section, order findings 🟣 -> 🔴 -> 🟠 -> 🟡 -> ℹ️.

### Verdict

End review with `## Verdict` line derived from severity markers.
`Pre-existing on master` and `Rejected as unrealistic` carry none and never
change it:

- **Request changes** — at least one 🟣 or 🔴 finding.
- **Approve after nits** — no 🟣 or 🔴, but one or more 🟠 or 🟡 findings worth
  addressing.
- **Approve** — no 🟣, 🔴, 🟠, 🟡 findings (only ℹ️ notes, or nothing).

Follow verdict with one clause naming deciding factor.

### Finding format

Use this structure:

````md
# PR review

One to three sentences summarizing the concrete risk, most important theme, and
any meaningful verification limit. State up front whether anything is merge-blocking.
If there are no actionable findings, say that clearly. Pre-existing and rejected
findings are not this PR's risk.

## Bugs ({count})

### 1. {severity marker} {Sentence-case title}

**Location:** `path/to/file.ext:123`

**Realism:** {1-5}/5 - {trigger}. **Master:** {result} ({ran | traced}).

```tsx
// Small relevant code excerpt from the reviewed file.
```

{Description of what is wrong and why it matters.}

**Failure scenario:** {Simple, obvious user-facing or example issue someone would
see.}

**Fix:** {Specific recommended change.}

## Tests ({count})

## Simplifications ({count})

## Docs ({count})

## Pre-existing on master ({count})

- **{Title}** - `path/to/file.ext:123` - realism {n}/5, {ran | traced}. {Trigger
  and what goes wrong.}

## Rejected as unrealistic ({count})

- **{Title}** - `path/to/file.ext:123` - realism {n}/5. {Trigger and what goes
  wrong.}

## Verdict

**{Request changes | Approve after nits | Approve}** - {one clause on the deciding factor}.

---

🤖 Review generated with {Claude Code | Codex}
````

Tests, Simplifications, Docs use the same per-finding shape. Failure scenario
is the missing case or weak assertion (Tests), the duplicated, heavier, or
harder-to-maintain code path (Simplifications), the stale or missing information
(Docs). Tests keep only the `Realism` half of the grade line; Simplifications
and Docs drop it. The two non-blocking sections are one bullet per finding: no
severity marker, no fix.

### Finding quality

Do not cap findings by count. Report every verified, actionable finding
maintainer would reasonably fix before merging. Do not pad review with weak,
stylistic, speculative, low-importance notes. If many findings survive, group
related issues under one finding when they share same root cause.

### No findings

If nothing survives verification, omit all section headings and counts. Return
`# PR review`, `No findings.`, a brief note of residual test gaps or risk,
`## Verdict` with **Approve**, and the `🤖 Review generated with ...` footer.
When only the two non-blocking sections have entries, print them after the
summary instead of `No findings.`; verdict stays **Approve**.

### Final output preflight

Output format is a hard contract. Before sending, check; rewrite on any failure:

- `# PR review`; summary starts with concrete risk, not target/base filler.
- Exact `## {Section} ({count})` headings for non-empty sections only
  (`<summary>` for collapsed ones).
- Each finding printed exactly once; every section count verified.
- Every Bugs finding shows realism and master result; no 🟣 / 🔴 above its
  realism or master cap; no severity markers in the two non-blocking sections.
- Separate `## Verdict` heading, then `---`, blank line, and
  `🤖 Review generated with {Claude Code | Codex}` — whichever harness executed
  this skill.

## Posting to GitHub (--comment)

Post only when target is a GitHub PR and arguments include a comment mode.
Target not a PR? Print findings and note `--comment` was ignored. Without
`--comment` or `--fix`, stop at the Markdown report.

- `--comment` — post Markdown review as one top-level PR comment via
  `gh pr comment`.
- `--comment inline` — post one inline comment per finding that maps to PR diff
  lines, each with its severity marker, via `gh api`
  (`repos/{owner}/{repo}/pulls/{pr}/comments`) with latest PR head `commit_id`,
  `path`, `line`, `side` — or the GitHub inline-comment MCP tool if available.
  Include a suggestion block only when it fully fixes the issue. Findings
  outside the PR diff (unchanged lines in touched functions) go in a top-level
  fallback comment via `gh pr comment`; never drop them or stop posting because
  one line isn't commentable.

In both modes, `Pre-existing on master` and `Rejected as unrealistic` post only
in the top-level comment, collapsed — never inline.

## Applying fixes (--fix)

With `--fix`, after producing the findings list, apply findings to working tree:
fix each one directly — correctness bugs and reuse/simplification/efficiency
cleanups alike. Skip any finding whose fix would change intended behavior,
require changes well outside reviewed diff, or you judge false positive — note
the skip rather than arguing with it. Never patch `Pre-existing on master` or
`Rejected as unrealistic` findings; list them as skipped. Finish with brief
summary of what was fixed and what was skipped.
