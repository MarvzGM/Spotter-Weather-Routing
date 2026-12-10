# Gate inventory — weather-routing design (2026-12-11, one Explore read)

Paths: P = `~/.claude/fullstack-skill-pack/plugin/`, R = project root.

## Touched
- Commit convention `P/gates/evidence_commit_convention.py:5-8`, shape `P/tools/commit_shape.py:57,75,94-105` (feat blocks; slug must be in FEATURES.md).
- Commit wording `P/gates/evidence_commit_message_language.py:46`.
- FEATURES slugs `P/registry/features.py:77-78`, lint `P/tools/features-compact.py:166`; Tests row `P/gates/evidence_features_tests_row.py:37,65,96`; status promotion `P/gates/evidence_status_promotion.py:43-46`.
- Govern integrity `P/gates/evidence_govern_integrity.py:5-11`, govern-lint `P/tools/govern-lint.py:8`.
- Fold discipline `P/gates/evidence_fold_discipline.py:523,1242` (13 open findings on plan 20261211-052516).
- Plan audit, audit invocation, test-plan invocation, project document, completion-before-ship, skipped-tests, build-continues gates.
- Design pipeline `P/tools/pipeline.py` (design-save/link :8-9,931-934; canvas :13-16,942-955; size :923; options-check :925).
- Design tokens `P/gates/evidence_design_tokens.py:12-29` — now registered (source `frontend/src/shared/styles/tokens.css`, baseline 649, enforced).
- Browser evidence: console hygiene, visual verification, surface match, feature coverage, verification gate, CDP.
- Architecture: domain-skill preflight, framework-first `:89`, architecture rules `:120`, R/CHECKLIST.md.
- R/.claude/TEST_CASES.md (empty headings).

## Not involved
Spec coverage (e2e_coverage off), migration sufficiency (no migration paths), prod gate, schema out-of-band, PII firewall, single-tab guard, DB query guard.

## Could not determine
- Which slug a commit matches: FEATURES paths overlap (`route-map-ui` = all of frontend/src) and disagree with the design's widgets.
- Whether `docs(setup)` (unregistered slug) only warns.
- Where design-save / canvas-save store state.
