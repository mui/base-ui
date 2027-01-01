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
when the [realism grade](#realism-grade) allows it and the
[master check](#master-check) finds new harm or an incomplete claimed fix.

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
  adversarial bug hunter agent. Small, low-risk,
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

For the hunter, verifier, and sweep roles, read
`.agents/skills/base-ui-review/references/subagents.md` before spawning them.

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
[realism scale](#realism-grade) and [master results](#master-check), copied in.
Pass along the stated fix when relevant. Ask for `trigger`, `realism`, and
`master` with the base evidence. Return all candidates with their grades,
including unchanged failures, worsened failures, and incomplete claimed fixes.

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

When the diff touches a docs page or demo (`docs/src/app/(docs)/**`) or public
JSDoc that the API reference renders (parts, props, State, data attributes, CSS
variables in `packages/react/src` or `packages/utils/src`), also review it
against the docs guides: `.github/writing-style.md`,
`.github/docs-authoring.md` and `docs/AUTHORING.md`. If the read root doesn't
have them, use `git show <base ref>:<path>`. A docs subagent gets this
instruction in its prompt. Flag:

- Text documenting internals instead of what a developer does: stores, effects,
  focus algorithms, handler order, ARIA attributes the component manages itself,
  why the API has its shape. It makes pages intimidating, and users come to rely
  on whatever is documented.
- Behavior described through the options or data a part displays instead of the
  part itself, and exclusions or mechanisms (what isn't announced, how it's
  computed) where stating the guarantee is enough.
- Sections, sentence shapes or level of detail no sibling page has, and wording
  that drifts from the sibling component's for the same concept.
- Prose a developer wouldn't act on, explanations the page already gives, and
  history ("previously", "no longer").
- Breaks of the mechanical rules in `docs/AUTHORING.md`: section order, how
  parts, props and keys are written, MDX the markdown export rejects, JSDoc
  shapes and tags, CSS Modules and Tailwind demo parity.

When the PR description says it reworks a page, also read
`.agents/skills/base-ui-doc-rework/SKILL.md` and review the whole page against
the guides and that skill's scope. Otherwise the docs ship with a change, as
"Editing an existing page" in `.github/docs-authoring.md` says: flag only the
text, demos and JSDoc the diff adds or changes, and don't ask it to restructure
the page or fix untouched text. Skip the "Not settled yet" topics in
`docs/AUTHORING.md`. Quote the line, name the rule, and give the replacement
wording or the cut. Documented
internals and misleading prose are 🟠 medium, MDX the export rejects is 🔴 high
(it breaks `docs:build`), and the rest is 🟡 low.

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
claims to fix is never rejected); what changed from base, or remains unfixed?
([master check](#master-check) `pre-existing` → `Pre-existing on master`).
Survivors go to their output section ([where findings go](#output)) with severity from the
[rubric](#severity-rubric), within the caps below. Demote to ℹ️ note
when finding has no meaningful user impact or is optional improvement rather
than correctness defect. Only refuted candidates disappear; the rest print. At
`max`, add one verifier per candidate
(`.agents/skills/base-ui-review/references/subagents.md`).

### Realism grade

Every bug candidate gets a 1-5 user-realism score plus a one-line **trigger**:
what an app developer or end user must do to hit it. No plain trigger → 1.

- **5 - default usage.** Docs hero demo, default props, any supported browser,
  input method, or screen reader.
- **4 - common configuration.** Documented props and compositions many apps
  ship: controlled, `disabled`, `Field` + `Form`, `render`, `keepMounted`,
  nested popups (a popup opened from inside another popup, wherever its JSX
  sits), a popup action that removes its own trigger (a row menu's "Delete"),
  SSR, Strict Mode, RTL.
- **3 - uncommon but plausible.** One unusual condition: items changing while
  popup is open, shadow DOM or iframe host, detached triggers, virtualized list,
  IME input.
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
unless it has major impact:

- **Major impact:** crash, hang, data loss or wrong submitted value, security,
  or a whole component unusable by keyboard or screen reader. Max 🔴 at
  realism 2, 🟠 at realism 1.

Realism 3 is capped at 🟠 unless impact is major. Realism 4-5 uses the rubric.

**A claimed fix that doesn't fix skips the caps.** When the
[master check](#master-check) result is `claimed fix incomplete`, grade the
scenario 4 or higher and use the rubric.

**Runtime performance findings skip this gate**: extra renders, effects,
listeners, layout reads, superlinear work, and leaks are reported at any score,
uncapped, with severity from measured or expected cost. Test candidates inherit
the realism of their untested scenario. Simplifications and Docs are not graded.

### Master check

Compare the observed outcome of the same scenario at `<base ref>` ("master")
and on the reviewed change. Two failing assertions can expose different behavior.

- `regression` — the change introduces or worsens a failure. Grade the added
  impact. For example, if a callback fired twice on master and now fires once
  per mounted item, report the additional calls. Can block.
- `claimed fix incomplete` — the scenario still fails and the review request,
  PR title or body, or a repro step in an issue the PR fixes or closes
  identifies it as the intended fix. Goes to Bugs, realism 4 or higher. Can block.
- `pre-existing` — the failure is unchanged and outside the stated fix. Never blocks.
- `new code` — scenario needs API absent on master; judge as bug in new code.
  Can block.
- `unverified` — could not establish. Max 🟠. Say what would confirm it; never
  assert a regression you didn't check.

Evidence is **ran** (the named repro executed on both sides) or **traced**
(quote the lines that explain each revision's outcome). In read-only CI, trace
from the supplied merge base and PR head. Record execution limits in **Not checked**.

Where tests can run, `medium` runs a repro when tracing cannot settle timing,
effect order, or browser behavior. `high` and above run every 🟣 / 🔴.
Run master in a throwaway worktree at `<base ref>` with only
the repro copied in. Use each revision's own dependencies and test config.
If borrowing `node_modules`, verify that workspace source and config resolve
to the intended revision. Invoke Vitest directly because pnpm can relink the
lending checkout. Match the test script's `VITEST_ENV`, `TZ`, projects, and
filters on both sides, and confirm the named test ran in each. If isolation or
execution cannot be verified, use trace evidence or mark the result `unverified`.
Note differing lockfiles in **Not checked** when borrowing dependencies.
Never edit, stash, or reset the user's tree.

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
`Verdict`. A finding prints exactly once. When no findings exist anywhere, use
the [No findings](#no-findings) format.

Where findings go:

- **Regressions** — bug findings whose [master check](#master-check) result is
  `regression`, with the new or worsened behavior reproduced or traced on both sides.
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

Copy the shape of this example. It shows one finding of each common kind; a
real review prints only its non-empty sections.

````md
# PR review

A dialog opened from a toolbar button swallows Arrow, Home and End, so the
toolbar can't move focus while the dialog is open and non-modal. This PR stops
those keys only inside composite widgets, but a dialog opened from a menu now
leaks them to the menu behind it. One regression blocks merge.

**Not checked:** Select and Combobox traced, not run; Chromium not run

## Regressions (1)

### 1. 🔴 Keys inside a dialog opened from a menu drive the menu's navigation

`packages/react/src/dialog/popup/DialogPopup.tsx:95` · Reproduced on base and PR · Realism 4/5

```tsx
if (insideComposite && COMPOSITE_KEYS.has(event.key)) {
  event.stopPropagation();
}
```

`Menu.Popup` handles navigation keys that bubble through the React tree from
portaled children, and it provides no `CompositeRootContext`, so a dialog inside
it no longer stops them.

**Failure scenario:** Open a dialog from a menu item with
`closeOnClick={false}`, focus an input, press Home: the caret doesn't move and
focus jumps to the first menu item.

**Fix:** Also stop the keys when the popup has a parent popup. Add a Menu >
Dialog test that presses Home and ArrowDown in an input.

## Simplifications (1)

### 1. 🟡 Share the keydown handler between Dialog and Drawer

`packages/react/src/drawer/popup/DrawerPopup.tsx:342` · −30 B gzip (estimated)

Both popups now carry the same context read and key check. Moving it into the
shared popup props helper removes the copy.

**Failure scenario:** The next fix to one handler misses the other.

**Fix:** Return the handler from `FOCUSABLE_POPUP_PROPS` or a small shared hook.

## Also found

### Pre-existing on master (1)

- A dialog inside a Menubar menu still blocks document key listeners. Needs `Dialog` rendered from a `Menubar` item.
  `packages/react/src/dialog/popup/DialogPopup.tsx:95` · Traced on base and PR · Realism 3/5

### Unlikely scenarios (1)

- A popup rendered as a custom element with `delegatesFocus` gets the keys twice. Needs `render={<my-dialog />}` with a shadow root.
  `packages/react/src/dialog/popup/DialogPopup.tsx:95` · Realism 1/5

## Verdict

**Request changes** - keys from a dialog opened in a menu move focus out of the dialog.

**Worth it:** yes, if trimmed - sharing the Dialog and Drawer keydown handler saves an estimated 30 B of the 60 B gzip increase for this common toolbar interaction.

---

🤖 Review generated with Claude Code
````

Rules the example doesn't spell out:

- **Summary:** one to three sentences of user scenario — who hits it, doing
  what, what goes wrong without the PR (for a feature or new component, what
  users can now build) — then one sentence on whether anything blocks. No
  lists and no verification details; evidence lines say what was reproduced.
- **Not checked:** only when something that bears on a finding or the
  verdict was traced but not run, or skipped (a browser not run, tests that
  couldn't execute, differing lockfiles). Short semicolon-separated clauses.
  Never list passing suites, test counts or SHAs. Omit the line when
  everything relevant ran.
- **Evidence line** under each title, by section:
  - Regressions: `` `path:line` · Reproduced | Traced on base and PR · Realism n/5 ``
  - Bugs: `` `path:line` · Claimed fix incomplete, reproduced on base and PR · Realism n/5 ``,
    or `New code, traced on PR`, or `Unverified`
  - Performance: `` `path:line` · Estimated: +1 render per keystroke `` (or `Measured: …`)
  - Tests: `` `path:line` · Realism n/5 ``
  - Simplifications: `` `path:line` · −40 B gzip (measured | estimated) ``, or
    `no size change`
  - Docs: `` `path:line` ``
- **Per finding:** excerpt only when it helps. For Performance, the failure
  scenario is the workload where the cost shows; for Tests, the missing case or
  weak assertion; for Docs, the stale text and what it should say.
- **Also found:** one bullet per finding, behavior then trigger, evidence on its
  own line; no severity marker, no fix.
- **Footer:** always `---`, a blank line, then
  `🤖 Review generated with {Claude Code | Codex}`, naming the harness running
  this skill.

### Finding quality

Do not cap findings by count. Report every verified, actionable finding
maintainer would reasonably fix before merging. Do not pad review with weak,
stylistic, speculative, low-importance notes. If many findings survive, group
related issues under one finding when they share same root cause. A missing
regression test for a Regressions or Bugs finding goes in that finding's
**Fix**, not in Tests.

### No findings

If nothing survives verification, print `# PR review`, the summary, the
**Not checked** line if any, `No findings.` plus at most one sentence of
residual risk, `## Verdict` with **Approve** and its **Worth it** line, and the
footer. When
only `Also found` has entries, print it in place of `No findings.`; the verdict
stays **Approve**.

### Final output preflight

Treat the output format as a hard contract. Before sending, compare the review
with the example: section order and counts; each finding printed once with its
evidence line; no 🟣 / 🔴 above its realism or master cap; a summary of at most
four sentences, then **Not checked** only if something was skipped; a
`## Verdict` with a **Worth it** line naming value and cost; the footer. If anything is off, rewrite it.

## Posting and fixing

With `--comment` or `--fix`, read
`.agents/skills/base-ui-review/references/comment-and-fix.md` before posting or
editing. Otherwise stop at the Markdown review report.
