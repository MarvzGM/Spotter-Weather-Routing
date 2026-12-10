# Spotter Weather-Aware Truck Routing

<!-- fsp:hard-rule:begin v3 -->
## ⛔ HARD RULE — NEVER BYPASS THE FULLSTACK-SKILL-PACK GATES

Read this first, every session. It comes before convenience and momentum.

**Do not bypass, dodge, work around, rephrase past, or freeze at any fullstack-skill-pack gate,
hook, or audit verdict.**

A gate is guidance that names the fix, not a wall. When one blocks you, the correct response is one
of exactly three, in this order:

1. **Do the work it is asking for.** Write the missing spec, take the screenshot, run the test, add
   the evidence, fix the underlying issue. This is almost always the right answer and the cheapest.
2. **Revert** the change that caused the block, if the block is telling you the change was wrong.
3. **Ask the user**, as the last resort, only when the fix is genuinely impossible or is the user's
   own act (say in one line what they must do).

Never rephrase or pick words to slip past a gate's detection; that is the same as bypassing.

**Freezing at a gate is a violation.** Stopping and handing the problem to the user when the gate
already named the fix is the opposite error of bypassing. In short, both are failures, and the user pays either way:
one ships bad work, the other wastes the session. Do the fix and proceed. Before you claim any path
is blocked or impossible, check the repo's own tooling, existing patterns, and memory first.

The agent never releases a block, and no box, sentence or phrase releases one. The only box is the
review round box, and only the user picks it.
<!-- fsp:hard-rule:end -->

<!-- fsp:section:check-your-work:begin v1 -->
## Check your work
- Before you call a change done, run the tests that cover it and read their output. `/fullstack-skill-pack:project-test-plan` lists them from the diff.
- Claim a feature works only with evidence you made this session: a test run, a screenshot, a command's output.
- Report what you did not check, in plain words, instead of leaving it out.
<!-- fsp:section:check-your-work:end -->

<!-- fsp:section:workflow:begin v2 -->
## Workflow
- Plan: `/fullstack-skill-pack:project-plan-govern`. During the work: `/fullstack-skill-pack:project-audit-change`. Sign-off: `/fullstack-skill-pack:project-audit-completion`.
- Hand off: `/fullstack-skill-pack:project-handoff-generate`. Resume: `/fullstack-skill-pack:project-handoff-consume`.
- Commits: follow the `fullstack-skill-pack:commit-discipline` skill.
- Before adding a feature, view or layer: walk the rows of `CHECKLIST.md` whose path glob matches.
- Layers and where code goes: `ARCHITECTURE.md`.
- Path-scoped rules, when the folder is present: `.claude/rules/`.
<!-- fsp:section:workflow:end -->

<!-- fsp:section:project-facts:begin v2 -->
## Project facts
`<plugin link>` stands for `<home>/.claude/fullstack-skill-pack/plugin`, with `<home>` written out in full.
- Browser: each checkout has its own Chrome debug port; print it with `python3 "<plugin link>/tools/cdp-port-alloc.py" "$PWD" --resolve` and never write a port number down. Launch it with `/fullstack-skill-pack:project-browser-launch`.
- Plans and handoffs: `bash "<plugin link>/tools/resolve-project-paths.sh" plans-pending` (or `handoff-pending`) prints the folder; never use a bare `docs/` path.
- Opt-ins (each only switches an extra automatic check on or off; the personal-data and privacy rules apply either way): PII firewall: off · no-corners spec checks: on · single-tab browser guard: off.
- Databases: none recorded in the stack marker.
<!-- fsp:section:project-facts:end -->

<!-- fsp:section:test-cases:begin v1 -->
## Test cases
- The project's test cases live in `.claude/TEST_CASES.md`: one row per case, kept in step with the specs.
- `/fullstack-skill-pack:project-regression-run` runs the stale ones and adds missing rows.
<!-- fsp:section:test-cases:end -->

## This project (owner's rules)
- Spotter take-home: React + Django weather-aware truck routing. Limit 16 work hours, due Sun 13 Dec 2026 06:34 Manila.
- Goal is more than the brief asks: correct risk logic first, then a smooth map/heatmap, a clear security layer, and a few useful extras. No feature or service "for show".
- Log every work block in `TIMELOG.md` (Manila time, running total out of 16 h) and commit after every step.
- The repo goes public: never commit keys (`.env` stays local) or `docs/assessment-brief.md` (private recruiter details).
- Pushing to GitHub, making the repo public and creating accounts are Marvin's OK / Marvin's act.
- Read `~/.claude/learnings.md` at session start.
