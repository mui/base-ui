---
name: base-ui-review
description: 'Review the current diff for regressions, correctness bugs, tests, simplifications, and docs issues, scaling depth to a low/medium/high/xhigh/max effort level. Use ONLY when explicitly requested by name: the user runs /base-ui-review, writes $base-ui-review, or asks for "the Base UI review skill". Do NOT use for general review requests such as "review my changes", "review this diff/branch/PR", or after finishing an implementation — handle those without this skill unless the user names it. Pass --comment to post a top-level PR comment, --comment inline for inline PR comments, or --fix to apply findings.'
---

# Base UI Review

Review current diff. Find **regressions and correctness bugs** first. Also find
**cleanup** (reuse / simplification / efficiency). Default effort: `medium`. See
[Effort levels](#effort-levels) for depth and subagent fan-out.

Argument hint: `[low|medium|high|xhigh|max] [--fix] [--comment [inline]] [<target>]`

This skill is **opt-in only**: run it when the user explicitly asks for it by
name (`/base-ui-review`, `$base-ui-review`, "the Base UI review skill", or a CI
job configured to use it). A plain "review my changes" or "review this PR", or
wrapping up an implementation, is not an invocation — review without this
workflow unless the user names it.

`medium` = **precision**. Every finding actionable. `high`, `xhigh`, `max` =
**recall**. Missed bug ships. Keep uncertain findings when mechanism is real;
label them clearly.

Recall widens what gets found, not what blocks. At every level a bug blocks only
when realistic ([realism grade](#realism-grade)) and caused by this diff
([master check](#master-check)); the rest prints under `Also found`.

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

- **low** — bugs only. Flag runtime-correctness bugs and regressions. Skip
  Tests, Simplifications, Docs, and test/fixture hunks. No subagents. Precision
  bias.
- **medium** (default) — main agent reviews Bugs, Tests, Simplifications, Docs,
  and triggered API/performance concerns. Main agent verifies candidates. Large,
  risky, fragile, shared, or cross-component diff? Add exactly one
  [adversarial bug hunter](#adversarial-bug-hunter) agent. Small, low-risk,
  isolated diff? No subagent. Precision bias.
- **high** — spawn 3 independent subagents: bugs/regressions, test gaps,
  simplifications. Main agent reviews the whole diff, including bugs, docs, and
  triggered API/performance concerns. Main agent dedups and sanity-checks. Large,
  risky, fragile, shared, or cross-component diff? Add exactly one adversarial
  bug hunter agent. No verifiers. No final sweep.
- **xhigh** — `high` plus a docs subagent and one fresh missed-bug sweep. Fan out
  adversarial bug hunters across the highest-risk affected code regions
  (modules/components — not the four review areas). Max 2 adversarial bug
  hunters total, including the hunter inherited from `high`. Other role
  subagents do not count toward this cap. No verifiers. Recall bias.
- **max** — `xhigh` plus an independent verifier for every surviving candidate.
  Cover every affected code region across max 6 adversarial bug hunters total,
  including hunters inherited from `xhigh`; other role and verifier subagents do
  not count toward this cap. When there are more than 6 regions, give the
  highest-risk regions dedicated hunters and group related remaining regions
  into shared assignments. Prioritize public runtime code, shared utilities,
  cross-component invariants, and fragile state/timing boundaries. Maximum
  recall.

## Subagent scope contract

Subagents start with no prior context: they do not read this skill and do not inherit
the session system prompt. Their only channel is the prompt you write. Whatever scope
you resolved from [Scope](#scope) or the invoking prompt, every subagent prompt you
construct — finder, specialist, verifier, sweep — must begin verbatim with it:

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

- **Line-by-line diff scan.** Read every hunk, line by line. Then read enclosing
  function for each hunk — bugs in unchanged lines of touched function
  in scope when PR re-exposes them. One the PR merely leaves unfixed is
  pre-existing; [master check](#master-check) routes it. For every line ask: what
  input, state, timing, platform makes line wrong? Look for inverted/wrong
  conditions, off-by-one, null/undefined deref, missing `await`, falsy-zero checks,
  wrong-variable copy-paste, error swallowed in catch, unescaped regex metachars.
- **Regression hunting.** For each changed guard, branch, state transition, public
  contract, test expectation, documented example, ask what behavior previously
  worked and could break. Bias toward regressions in accessibility
  interactions, keyboard/focus flows, controlled/uncontrolled contracts, SSR,
  integrations between components, public API examples, and edge paths real
  apps reach (realism 3+).
- **Repository/framework correctness lens.** Apply invariants of codebase
  under review, not just generic language bugs. For Base UI / React component
  changes: controlled vs uncontrolled behavior, event ordering, ref
  forwarding/merging, context registration cleanup, nested component coordination,
  portals, focus management, keyboard navigation, ARIA attributes, disabled/read-only
  states, form integration, SSR/hydration safety, Strict Mode behavior, shadow
  DOM-safe DOM access (`closest`, `contains`, `getTarget`, `activeElement`, `ownerDocument`,
  `ownerWindow`).
- **Removed-behavior auditor.** For every line diff DELETES or replaces, name
  invariant/behavior it enforced, then search new code for where invariant
  re-established. Can't find it? Candidate: removed
  guard, dropped error path, narrowed validation, deleted test covering real case.
- **Cross-file tracer.** For each function diff changes, find callers (Grep
  symbol) and check if change breaks any call site: new
  precondition, changed return shape, new exception, timing/ordering
  dependency. Also check callees: parallel change in same PR make call
  unsafe?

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

When the PR adds more than about 100 B gzip (its CI bundle-size comment, or
measured), look for a way to ship the same behavior smaller — moving logic out
of shared code into its one caller, reusing an existing helper, dropping a
branch for a realism 1-2 case — and report it, or say why there is none.

### Area 4 - Docs

Flag documentation and comments the diff makes wrong or leaves stale:

- Comments or JSDoc describing old behavior, params, return type, or thrown
  errors
- README / API docs / changelog entries contradicting the change; examples that
  no longer compile or run
- Resolved TODO/FIXME left behind; new non-obvious code with no explanation
  where warranted

Quote stale line and state what it should say.

### Conditional specialist - API design

Not part of default four-area fan-out. Skip entirely at
`low`. At `medium`, include in main-agent pass when diff adds/changes
public API surface: component, prop, event, hook, provider, imperative method,
exported type, value shape, behavior contract, docs example teaching API.
At `high`, `xhigh`, `max`, run as independent API design subagent when
triggered.

Heavily critique API taste: naming, mental model, consistency with
nearby APIs in same codebase, controlled/uncontrolled ergonomics, composition,
escape hatches, type shape, default behavior, future extensibility, migration risk,
likely user footguns. Prefer findings preventing awkward public contracts before they ship.
Report API design findings under Bugs (or Regressions) when they create likely user-visible footguns
or regressions, otherwise under Simplifications.

### Conditional specialist - Runtime performance

Not part of default four-area fan-out. Skip entirely at
`low`. At `medium`, include in main-agent pass when diff likely affects
runtime performance: render hot paths, large item collections, virtualization,
positioning, layout measurement, scroll/resize/pointer/keyboard handlers,
observers, animations, repeated DOM reads/writes, state updates in loops,
component registration/lookup paths. At `high`, `xhigh`, `max`, run as
independent runtime performance subagent when triggered.

Prefer concrete measurement when feasible: existing perf tests, targeted benchmark
scripts, small reproducible measurement. If measuring not practical, state
expected complexity or browser work and what would confirm it. Report every
runtime performance finding under Performance; severity says whether it blocks
(🔴 or higher when users can see lag, jank, hangs, excessive work). Performance
findings are never rejected for low realism — see [Realism grade](#realism-grade).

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
exception → `Unlikely scenarios`, skip the master check; a scenario the PR
claims to fix is never rejected); caused by this diff?
([master check](#master-check) `pre-existing` → `Pre-existing on master`).
Survivors go to their output section ([where findings go](#output)) with severity from the
[rubric](#severity-rubric), within the caps below. Demote to ℹ️ note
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

At **max**, verify recall-biased — **PLAUSIBLE by default**: do not
refute candidate for being "speculative" or "depends on runtime state" when
state realistic (concurrency races, nil/undefined on rare-but-reachable path,
falsy-zero treated as missing, off-by-one on boundary code doesn't exclude,
retry storms / partial failures, regex/allowlist lost anchor). REFUTE only
when constructible from code: factually wrong, provably impossible, already
handled in this diff, pure style with no observable effect.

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
  nested popups (a popup opened from inside another popup, wherever its JSX
  sits), SSR, Strict Mode, RTL.
- **3 - uncommon but plausible.** One unusual condition: items changing while
  popup is open, trigger removed or replaced while its popup closes, shadow DOM
  or iframe host, detached triggers, virtualized list, IME input.
- **2 - contrived.** Two or more unusual conditions at once, or usage no docs or
  issue shows: radio group split across two separately disabled fieldsets;
  object `value` re-created inside a `render` callback; focus landing before
  hydration; popup content swapped while a close animation runs and the trigger
  unmounts.
- **1 - theoretical.** API misuse, unsupported environment, setup no real app
  has: a `render` callback that spreads props onto a nested element instead of
  its root, or returns a React portal; `dangerouslySetInnerHTML` on a part that
  renders children; radio rendered as a custom element with `delegatesFocus`.

Score the trigger, not the impact. Between two scores, pick the lower unless a
docs demo, an existing test, or an issue report shows the usage.

**Cut-off: realism 1-2 is rejected** — no verdict effect, no recommended patch —
unless:

- **Major impact:** crash, hang, data loss or wrong submitted value, security,
  or a whole component unusable by keyboard or screen reader. Max 🔴 at
  realism 2, 🟠 at realism 1.
- **Tiny fix:** a few lines, no new state, effect, listener, or render, about
  +20 B gzip at most. Max 🟡.

Realism 3 is capped at 🟠 unless impact is major. Realism 4-5 uses the rubric.

**A claimed fix that doesn't fix skips the caps.** When the
[master check](#master-check) result is `claimed fix incomplete`, the issue
report already proves the usage: grade it 4 or higher and use the rubric.

**Runtime performance findings skip this gate**: extra renders, effects,
listeners, layout reads, superlinear work, and leaks are reported at any score,
uncapped, with severity from measured or expected cost. Test candidates inherit
the realism of their untested scenario. Simplifications and Docs are not graded.

### Master check

For bug candidates past the realism gate: does the same scenario work at
`<base ref>` ("master") and fail on the PR head?

- `regression` — works on master, fails on the PR. Can block.
- `pre-existing` — fails on master too, never blocks. Milder on master? Report
  only the difference.
- `claimed fix incomplete` — fails on master too, but it is a scenario the PR
  claims to fix: described in the PR body, or a repro step in an issue the PR
  says it fixes or closes. Goes to Bugs, realism 4 or higher. Can block.
- `new code` — scenario needs API absent on master; judge as bug in new code.
  Can block.
- `unverified` — could not establish. Max 🟠. Say what would confirm it; never
  assert a regression you didn't check.

Evidence is **ran** (failing test or repro executed on both sides) or **traced**
(quote the master line that makes it work and the PR line that breaks it). `low`
and `medium` may trace; `medium` runs when a trace can't settle it (timing,
effect order, browser behavior). `high` and above run every 🟣 / 🔴 when the
environment can execute tests; otherwise trace and name the limit in the
**Checked** line. Run master in a throwaway worktree at `<base ref>` with only
the repro copied in, so it uses master's source and config. Reusing an existing
checkout's `node_modules` is fine when installing is slow or fails; say so in
the **Checked** line if the lockfiles differ. In a worktree whose
`node_modules` is a symlink, never run `pnpm` (its dependency check re-links
the other checkout's packages into the worktree); call `node_modules/.bin/vitest`
directly. Never edit, stash, or reset the user's tree.

## Phase 3 - Sweep for gaps (xhigh / max effort)

At `xhigh` and `max`, run **one more finder** as fresh reviewer with current
finding list — rejected and pre-existing entries included, so it doesn't
re-raise them. Re-read diff and enclosing functions looking ONLY for defects not
already listed; do not re-confirm what is there. Focus on what a first pass
misses: moved/extracted code dropping a guard, predicates with side effects,
setup/teardown asymmetry in tests, defaults flipped. Surface new candidates,
graded. Nothing new? Return empty sweep — do not pad.

## Output

Reply in Markdown. Do not wrap main result in JSON or code fence. Use
sentence case for `#` heading and all finding titles; no title case. Do
not open with generic target/base filler like "Reviewed `owner/repo#123` against
`branch`." Only mention target or base branch when explaining specific
finding or limitation.

Print only non-empty sections, in this order: `Regressions`, `Bugs`,
`Performance`, `Tests`, `Simplifications`, `Docs`, then `Also found` holding the
two non-blocking groups, `Pre-existing on master` and `Unlikely scenarios`. A section or group
with 0 findings gets nothing — no heading, no count, no `No findings.`
placeholder; omit `Also found` when both groups are empty. Always end with
`Verdict`. A finding prints exactly once; one that is both contrived and
pre-existing goes under `Unlikely scenarios`. When no findings exist anywhere,
use the [No findings](#no-findings) format.

Where findings go:

- **Regressions** — bug findings whose [master check](#master-check) result is
  `regression`, reproduced or traced on both sides. Nothing else: the heading
  means "worked on base".
- **Bugs** — other bug findings: `claimed fix incomplete`, `new code`,
  `unverified`.
- **Performance** — every runtime performance finding, blocking or not.
- **Simplifications** — bundle size, duplication, dead or derivable state,
  special cases on shared code, and API design that isn't a footgun.

Report headed for a GitHub comment — `--comment`, or a CI job publishing your
final message? Keep `## Also found` as a plain heading and collapse each group
in a `<details>` block with `<summary>{Group} ({count})</summary>` in place of
its `###` heading. Locations in a GitHub comment link to the file at the
reviewed head SHA (`[file.ext:123](https://github.com/{owner}/{repo}/blob/{head sha}/{path}#L123)`);
in the terminal, the path in a code span: `` `path/to/file.ext:123` ``.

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
`Also found` entries carry none and never change it:

- **Request changes** — at least one 🟣 or 🔴 finding.
- **Approve after nits** — no 🟣 or 🔴, but one or more 🟠 or 🟡 findings worth
  addressing.
- **Approve** — no 🟣, 🔴, 🟠, 🟡 findings (only ℹ️ notes, or nothing).

Follow verdict with one clause naming deciding factor.

Then a **Worth it** line: is the change worth its cost, whatever its defects?

- **Value** — the [realism](#realism-grade) of the scenario the PR fixes or
  enables, and how bad it is without the PR.
- **Cost** — bundle size (the PR's CI bundle-size comment when it has one,
  otherwise measured or estimated gzip), runtime performance, and new state,
  effects, listeners, or special cases in shared code.

Answer `yes`, `yes, if trimmed` (name the trim), `doubtful`, or `no`, with both
sides in one clause: `yes - keyboard focus loss in a common menu setup, for
+38 B gzip`, or `doubtful - +420 B gzip and a layout read per frame for a
realism 2 case`. A perf-only change that wins about 10% runtime is not worth
more than about 100 B gzip. When a Simplifications finding cuts bytes, answer
at most `yes, if trimmed` and name it. The line never changes the verdict
above; a `doubtful` or `no` is the maintainer's call.

### Finding format

Use this structure. Omit any category block whose count is zero:

````md
# PR review

{One to three sentences: what the PR fixes or adds, told as a realistic user
scenario — who hits it, doing what, and what goes wrong without the PR; for a
feature or new component, what users can now build that they couldn't. Then
one sentence: whether anything blocks merge and the main risk, or that nothing
is actionable. `Also found` entries are not this PR's risk.}

**Checked:** {one line, semicolon-separated: what ran and where (suites, test
counts, jsdom or Chromium, mutation checks), what was traced, what wasn't run
and why; `base <base ref short SHA>` when any finding has a master result}

## Regressions ({count})

### 1. {severity marker} {Sentence-case title}

{location} · {Reproduced | Traced} on base and PR · Realism {n}/5

```tsx
// Small relevant code excerpt from the reviewed file.
```

{Description of what is wrong and why it matters.}

**Failure scenario:** {The trigger, then the simple, obvious user-facing issue
someone would see.}

**Fix:** {Specific recommended change.}

## Bugs ({count})

## Performance ({count})

## Tests ({count})

## Simplifications ({count})

## Docs ({count})

## Also found

### Pre-existing on master ({count})

- {What goes wrong, in one sentence.} {The trigger.}
  {location} · {Reproduced | Traced} on base and PR · Realism {n}/5

### Unlikely scenarios ({count})

- {What goes wrong, in one sentence.} {The trigger.}
  {location} · Realism {n}/5

## Verdict

**{Request changes | Approve after nits | Approve}** - {one clause on the deciding factor}.

**Worth it:** {yes | yes, if trimmed | doubtful | no} - {what it buys vs what it costs, in one clause}.

---

🤖 Review generated with {Claude Code | Codex}
````

The summary is at most four sentences, with no lists. Verification detail —
suite names, test counts, traces, CI flakes, environment limits — goes only in
the **Checked** line, never in the summary.

Same per-finding shape for Bugs, Performance, Tests, Simplifications, Docs. For
Performance, make failure scenario the workload where the cost shows. For Tests,
make failure scenario the missing case or weak assertion. For Simplifications,
make it concrete duplicated, heavier, or harder-to-maintain code path. For Docs,
make it stale or missing public/developer-facing information.

The line under each title is the evidence line:

- **Regressions:** `{location} · {Reproduced | Traced} on base and PR · Realism {n}/5`
- **Bugs:** `{location} · {Cause} · Realism {n}/5`, where `{Cause}` is
  `Claimed fix incomplete, reproduced | traced on base and PR`,
  `New code, reproduced | traced on PR`, or `Unverified`
- **Performance:** `{location} · {Measured | Estimated}: {cost}`, for example
  `+1 render per keystroke` or `O(n²) on open`
- **Tests:** `{location} · Realism {n}/5`
- **Simplifications:** `{location} · {−40 B | +12 B} gzip ({measured | estimated})`,
  or `no size change` for code-shape cleanups
- **Docs:** `{location}`

`Also found` entries are one bullet per finding, behavior first and evidence on
its own line: no severity marker, no fix.

### Finding quality

Do not cap findings by count. Report every verified, actionable finding
maintainer would reasonably fix before merging. Do not pad review with weak,
stylistic, speculative, low-importance notes. If many findings survive, group
related issues under one finding when they share same root cause. A missing
regression test for a Regressions or Bugs finding goes in that finding's
**Fix**, not in Tests.

### No findings

If nothing survives verification, omit all section headings and counts. Return,
in order: `# PR review`; the summary; the **Checked** line; `No findings.`
followed by at most one sentence of residual risk; `## Verdict` with
**Approve** and its **Worth it** line; and the `🤖 Review generated with ...`
footer.
When only `Also found` has entries, print it after the summary instead of
`No findings.`; verdict stays **Approve**.

### Final output preflight

Treat the output format as a hard contract. Before sending:

- Use `# PR review`; start the summary with the user scenario the PR fixes or
  enables, not target/base filler.
- Use exact `## {Section} ({count})` headings for non-empty sections only, and
  `### {Group} ({count})` under `## Also found` (`<summary>` for collapsed ones).
- Print each finding exactly once and verify every section count.
- Every finding has the evidence line its section asks for; Regressions holds
  only `regression` results with base-and-PR evidence; no 🟣 / 🔴 above its
  realism or master cap; no severity markers under `Also found`.
- Summary is at most four sentences with no lists; a **Checked** line follows
  it and names `<base ref>` by short SHA when any finding has a master result.
- PR adds over ~100 B gzip? Simplifications names a way to shrink it, or the
  **Checked** line says why there is none. Any Simplifications finding that
  cuts bytes makes **Worth it** at most `yes, if trimmed`.
- Use a separate `## Verdict` heading with a **Worth it** line naming both value
  and cost, and the required closing footer.

If any check fails, rewrite the output before sending.

Always close review with `---` horizontal rule, blank line, then
`🤖 Review generated with {Claude Code | Codex}`. Use **Claude Code** when this
skill executed by Claude Code harness, **Codex** when executed by Codex harness.

## Posting to GitHub (--comment)

Post to GitHub only when target is GitHub PR and arguments include
comment mode:

- No `--comment` — do not post to GitHub; if `--fix` also absent, stop at
  Markdown review report.
- `--comment` — post Markdown review as one top-level PR comment via
  `gh pr comment`.
- `--comment inline` — post inline comments for findings mapping to PR diff
  lines, include all non-diff findings in top-level fallback comment.

For `--comment inline`, include same severity marker in each inline comment
body. Use latest PR head `commit_id`, `path`, `line`, `side`, post via
`gh api` (`repos/{owner}/{repo}/pulls/{pr}/comments`), one call per finding. Include
suggestion block only when it fully fixes issue. (If GitHub inline-comment
MCP tool available in session, use instead.)

Inline comments can only attach to lines present in PR diff. Put findings
outside PR diff (unchanged lines in touched functions) in top-level
fallback comment via `gh pr comment`; do not drop them or stop posting rest of
review because one inline comment not commentable. If target not
PR, print findings to terminal and note `--comment` was ignored.

In both modes, `Also found` posts only in the top-level comment, collapsed —
never inline.

## Applying fixes (--fix)

If `--fix` flag passed in arguments, after producing findings
list, apply findings to working tree instead of stopping at report: fix
each one directly — correctness bugs and reuse/simplification/efficiency cleanups
alike. Skip any finding whose fix would change intended behavior, require changes
well outside reviewed diff, or you judge false positive — note
skip rather than arguing with it. Never patch `Also found` entries; list them
as skipped. Finish with brief
summary of what fixed and what skipped.

If neither `--comment` nor `--fix` passed, stop at Markdown review report.
