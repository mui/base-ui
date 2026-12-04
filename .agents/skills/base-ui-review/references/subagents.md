# Subagents

Roles for the Base UI review skill's subagents: the adversarial bug hunter
(`medium` and up), the sweep (`xhigh`, `max`), and verifiers (`max`). Every
subagent prompt still starts with the scope block from the Subagent scope
contract in `.agents/skills/base-ui-review/SKILL.md`.

## Adversarial bug hunter

Subagent role added per Effort levels in `SKILL.md`. Assume there are bugs
in the diff a consumer will hit. Do not trust PR description, comments, or test
names — verify against code. Attack changed invariants directly: construct
concrete input, state, timing, or platform that makes new code wrong, starting
from usage real apps have — stacking unusual conditions until something breaks
yields a long list, not a useful one. Report every candidate with a nameable
failure scenario, graded using the realism and master-check rules, including
any additional harm when both revisions fail. When none survive, report empty — never pad with weak
findings to justify the hunt.

## Verifiers (`max`)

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

## Sweep for gaps (`xhigh`, `max`)

At `xhigh` and `max`, run **one more finder** as fresh reviewer with current
finding list — rejected and pre-existing entries included, so it doesn't
re-raise them. Re-read diff and enclosing functions looking ONLY for defects not
already listed; do not re-confirm what is there. Focus on what a first pass
misses: moved/extracted code dropping a guard, predicates with side effects,
setup/teardown asymmetry in tests, defaults flipped. Surface new candidates,
graded. Nothing new? Return empty sweep — do not pad.
