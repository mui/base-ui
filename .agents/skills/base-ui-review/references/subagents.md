# Subagents

Read this before spawning any subagent for a Base UI review: the adversarial
bug hunter (`medium` and up), role subagents (`high` and up), the sweep
(`xhigh`, `max`), or verifiers (`max`).

## Scope contract

Subagents start with no prior context: they do not read this skill and do not inherit
the session system prompt. Their only channel is the prompt you write. Whatever scope
you resolved from Scope in SKILL.md or the invoking prompt, every subagent prompt you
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
realism scale (SKILL.md, Realism grade) and master results (SKILL.md, Master check), copied in,
plus this instruction: grade every candidate with `trigger`, `realism`, and
`master` (traced through the base version, base line quoted); report contrived
and fails-on-master candidates with their grades — never drop them, never call
them blockers.

## Adversarial bug hunter

Subagent role added per Effort levels in SKILL.md. Assume there are bugs
in the diff a consumer will hit. Do not trust PR description, comments, or test
names — verify against code. Attack changed invariants directly: construct
concrete input, state, timing, or platform that makes new code wrong, starting
from usage real apps have — stacking unusual conditions until something breaks
yields a long list, not a useful one. Report every candidate with a nameable
failure scenario, graded; contrived or broken-on-master ones still come back,
never framed as blockers. When none survive, report empty — never pad with weak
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
